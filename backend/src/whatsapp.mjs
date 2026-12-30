import { createHmac } from "node:crypto";
import { safeEqual } from "./security.mjs";

/**
 * Base oficial do WhatsApp Business Platform (Meta Cloud API) do Sinal.
 *
 * Honestidade primeiro: sem conta WhatsApp Business, número aprovado e
 * variáveis de ambiente configuradas por Guilherme, nada aqui está
 * conectado e nenhum envio acontece (fail-closed). Nunca usa o WhatsApp
 * pessoal, nunca automatiza número pessoal e nunca inventa número de
 * marketing: resposta só sai com dado real do escopo autorizado ou como
 * fallback humano explícito.
 *
 * Regras da plataforma aplicadas no código:
 * - opt-in explícito por telefone, com escopo de empresas e canais;
 * - SAIR/PARAR/CANCELAR revoga o opt-in na hora;
 * - texto livre só dentro da janela de atendimento de 24h da última
 *   mensagem recebida; fora dela, só template aprovado pela Meta;
 * - webhook verificado por token (GET) e assinatura HMAC (POST);
 * - auditoria com telefone mascarado, sem corpo da mensagem.
 */

export const WHATSAPP_WEBHOOK_PATH = "/api/whatsapp/webhook";
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const OPT_OUT_KEYWORDS = ["SAIR", "PARAR", "CANCELAR", "STOP"];
export const OPT_IN_KEYWORDS = ["RECEBER", "QUERO RECEBER", "OPTIN", "OPT-IN"];

/** Telefone só em dígitos internacionais (E.164 sem "+"). BR sem DDI ganha 55. */
export function normalizePhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12 || digits.length > 15) return null;
  return digits;
}

/** Máscara para log/auditoria/tela: país + DDD + últimos 4, nunca o número inteiro. */
export function maskPhone(phone) {
  const digits = normalizePhone(phone);
  if (!digits) return "telefone inválido";
  return `+${digits.slice(0, 2)} ${digits.slice(2, 4)} *****-${digits.slice(-4)}`;
}

const cleanList = (value) =>
  Array.isArray(value)
    ? [...new Set(value.map((v) => String(v).trim()).filter(Boolean))]
    : [];

/**
 * Registro de consentimento. Sem brands/channels o opt-in existe mas não
 * recebe nada: escopo vazio é fechado, nunca "todas as empresas".
 */
export function buildOptIn({ phone, brands, channels, source, consentEvidence }, now = new Date()) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  return {
    phone: normalized,
    brands: cleanList(brands),
    channels: cleanList(channels),
    source: String(source || "manual-admin").slice(0, 80),
    consentEvidence: String(consentEvidence || "").slice(0, 280),
    status: "opted-in",
    optedInAt: now.toISOString(),
    optedOutAt: null,
    lastInboundAt: null,
  };
}

export function validateOptIns(list) {
  const valid =
    Array.isArray(list) &&
    list.every(
      (o) =>
        o &&
        typeof o === "object" &&
        typeof o.phone === "string" &&
        Array.isArray(o.brands) &&
        Array.isArray(o.channels),
    );
  if (!valid) {
    const err = new Error("store_corrupt:whatsapp-opt-ins");
    err.code = "store_corrupt";
    throw err;
  }
  return list;
}

/** Pode receber sobre esta empresa/canal? Opt-in ativo + escopo cobre. "*" só se admin registrou assim. */
export function canReceive(optIn, { brand, channel } = {}) {
  if (!optIn || optIn.status !== "opted-in") return false;
  if (!optIn.brands.length) return false;
  const brandOk = !brand || optIn.brands.includes("*") || optIn.brands.includes(brand);
  const channelOk =
    !channel || !optIn.channels.length || optIn.channels.includes("*") || optIn.channels.includes(channel);
  return brandOk && channelOk;
}

/** Janela de atendimento de 24h aberta a partir da última mensagem recebida. */
export function serviceWindowOpen(optIn, now = Date.now()) {
  const last = optIn?.lastInboundAt ? new Date(optIn.lastInboundAt).getTime() : NaN;
  return Number.isFinite(last) && now - last < SERVICE_WINDOW_MS && now >= last;
}

/** Verificação do webhook (GET da Meta): mode + token em tempo constante. */
export function verifyWebhookSubscription(query, verifyToken) {
  if (!verifyToken || verifyToken.length < 16) return null;
  if (query.get("hub.mode") !== "subscribe") return null;
  if (!safeEqual(query.get("hub.verify_token") || "", verifyToken)) return null;
  const challenge = query.get("hub.challenge") || "";
  return challenge ? challenge : null;
}

/** Assinatura do webhook (POST da Meta): x-hub-signature-256 = sha256=<hmac do corpo cru>. */
export function verifyWebhookSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader) return false;
  const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  return safeEqual(String(signatureHeader), expected);
}

/** Extrai mensagens de texto recebidas do payload da Meta; status/entrega não vira mensagem. */
export function parseInboundMessages(payload) {
  const messages = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value || {};
      for (const msg of value.messages || []) {
        const phone = normalizePhone(msg.from);
        if (!phone || !msg.id) continue;
        messages.push({
          phone,
          messageId: String(msg.id),
          type: String(msg.type || "unknown"),
          text: msg.type === "text" ? String(msg.text?.body || "") : "",
          timestamp: /^\d+$/.test(String(msg.timestamp || ""))
            ? new Date(Number(msg.timestamp) * 1000).toISOString()
            : null,
        });
      }
    }
  }
  return messages;
}

export function consentKeyword(text) {
  const normalized = String(text || "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (OPT_OUT_KEYWORDS.includes(normalized)) return "opt-out";
  if (OPT_IN_KEYWORDS.includes(normalized)) return "opt-in";
  return null;
}

/**
 * Decisão de resposta da IA do Sinal no WhatsApp.
 * summaryLines só pode vir de dado real já filtrado pelo escopo do opt-in
 * (empresa/canal/período). Sem dado real no escopo, a resposta é fallback
 * humano: nunca número inventado, nunca zero fingido.
 */
export function decideWhatsAppReply({ text, optIn, brand, channel, summaryLines } = {}) {
  const keyword = consentKeyword(text);
  if (keyword === "opt-out")
    return { action: "opt-out", reply: "Pronto: você não recebe mais mensagens do Sinal neste número. Para voltar, responda RECEBER." };
  if (!canReceive(optIn, { brand, channel }))
    return {
      action: "human-fallback",
      reason: "sem_opt_in_no_escopo",
      reply:
        "Olá! Este número ainda não tem autorização registrada no Sinal para receber dados desta empresa/canal. Um humano da equipe confirma seu acesso antes de qualquer envio.",
    };
  const lines = Array.isArray(summaryLines) ? summaryLines.map((l) => String(l).trim()).filter(Boolean) : [];
  if (!lines.length)
    return {
      action: "human-fallback",
      reason: "sem_dado_real_no_escopo",
      reply:
        "Recebi sua mensagem. Ainda não há dado real conectado neste escopo para responder com número confiável, então encaminhei para um humano em vez de estimar. Ausência de dado aqui nunca vira zero.",
    };
  return { action: "answer", reply: ["Sinal · resumo do seu escopo", ...lines, "Responda SAIR para parar de receber."].join("\n") };
}

/** Payload de texto livre da Cloud API. Recusa fora da janela de 24h. */
export function buildTextPayload({ phone, text, optIn, brand, channel, now = Date.now() }) {
  const to = normalizePhone(phone);
  if (!to) return { ok: false, error: "invalid_phone" };
  if (!canReceive(optIn, { brand, channel })) return { ok: false, error: "no_opt_in_scope" };
  if (!serviceWindowOpen(optIn, now)) return { ok: false, error: "outside_24h_window_use_template" };
  const body = String(text || "").trim().slice(0, 4096);
  if (!body) return { ok: false, error: "empty_text" };
  return {
    ok: true,
    payload: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body },
    },
  };
}

/** Payload de template aprovado (único caminho fora da janela de 24h). */
export function buildTemplatePayload({ phone, templateName, languageCode = "pt_BR", parameters = [], optIn, brand, channel }) {
  const to = normalizePhone(phone);
  if (!to) return { ok: false, error: "invalid_phone" };
  if (!canReceive(optIn, { brand, channel })) return { ok: false, error: "no_opt_in_scope" };
  const name = String(templateName || "").trim();
  if (!/^[a-z0-9_]+$/.test(name)) return { ok: false, error: "invalid_template_name" };
  const params = (Array.isArray(parameters) ? parameters : []).map((p) => ({
    type: "text",
    text: String(p).slice(0, 1024),
  }));
  return {
    ok: true,
    payload: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "template",
      template: {
        name,
        language: { code: languageCode },
        ...(params.length ? { components: [{ type: "body", parameters: params }] } : {}),
      },
    },
  };
}

/** Estado honesto da conexão: nomes das variáveis faltantes, nunca valores. */
export function whatsappStatus(config) {
  const missing = config.missingForWhatsApp || [];
  return {
    configured: missing.length === 0,
    connected: false,
    statusLabel: missing.length
      ? "Preparado · não conectado"
      : "Configurado no servidor · aguardando primeira mensagem real",
    missingConfig: missing,
    webhookPath: WHATSAPP_WEBHOOK_PATH,
    autoReply: Boolean(config.whatsapp?.autoReply),
    safeguards: [
      "Só WhatsApp Business Platform oficial (Meta Cloud API), nunca o WhatsApp pessoal",
      "Opt-in explícito por telefone, com escopo de empresa e canal",
      "SAIR/PARAR/CANCELAR revoga na hora",
      "Texto livre só na janela de 24h; fora dela, só template aprovado",
      "Resposta só com dado real do escopo ou fallback humano, sem número inventado",
    ],
    nextSteps: [
      "Guilherme aprova conta WhatsApp Business, número (não o pessoal) e custo por conversa na Meta",
      "Criar app na Meta, cadastrar o webhook e aprovar template em pt-BR",
      "Salvar as variáveis no servidor (nunca no chat nem no repositório)",
      "Registrar os primeiros opt-ins com escopo e testar com número real autorizado",
    ],
  };
}

/** Envio real pela Cloud API. Só roda com config completa; erro da Meta volta sem fingir sucesso. */
export async function sendWhatsAppMessage({ config, payload, fetchImpl = fetch }) {
  if ((config.missingForWhatsApp || []).length)
    return { ok: false, error: "whatsapp_not_configured", missingConfig: config.missingForWhatsApp };
  const version = config.whatsapp.apiVersion || "v21.0";
  const url = `https://graph.facebook.com/${version}/${config.whatsapp.phoneNumberId}/messages`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.whatsapp.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: "meta_api_error", status: res.status, detail: data?.error?.message || null };
  return { ok: true, messageId: data?.messages?.[0]?.id || null };
}

/** Linha de auditoria: decisão e escopo, telefone mascarado, sem corpo da mensagem. */
export function auditEntry({ event, phone, brand, channel, decision }, now = new Date()) {
  return {
    ts: now.toISOString(),
    event: String(event || "unknown").slice(0, 60),
    phone: maskPhone(phone),
    brand: brand || null,
    channel: channel || null,
    decision: String(decision || "").slice(0, 120),
  };
}
