/**
 * CRM gratuito via webhook, por empresa: qualquer CRM ou automação que
 * consiga enviar um POST JSON (HubSpot, Pipedrive, RD Station, n8n, Make
 * etc.) manda os eventos para o endereço do Sinal com a chave secreta da
 * empresa no cabeçalho. Sem senha do CRM, sem custo e sem depender de
 * aprovação de plataforma.
 *
 * Só entra evento autenticado (chave no cabeçalho ou assinatura HMAC do
 * corpo). A chave é gerada no servidor, aparece uma única vez para o
 * admin colar no CRM e fica criptografada no servidor. Número só existe
 * depois de evento real: contador de tipo nunca recebido é Sem dado,
 * nunca zero inventado; receita só soma valor enviado em negócio ganho.
 * Evento repetido com o mesmo id não conta duas vezes.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const CRM_EVENT_TYPES = {
  lead_created: "leads",
  lead: "leads",
  novo_lead: "leads",
  deal_created: "dealsCreated",
  negocio_criado: "dealsCreated",
  deal_won: "dealsWon",
  negocio_ganho: "dealsWon",
  venda: "dealsWon",
  deal_lost: "dealsLost",
  negocio_perdido: "dealsLost",
};

export function generateCrmSecret() {
  return `sinal_crm_${randomBytes(32).toString("base64url")}`;
}

function safeEqualText(a, b) {
  const ba = Buffer.from(String(a || ""));
  const bb = Buffer.from(String(b || ""));
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

/**
 * Autentica o webhook: chave secreta em `x-sinal-crm-token` (ou Bearer)
 * ou assinatura `x-sinal-signature: sha256=<hmac do corpo bruto>`.
 */
export function verifyCrmWebhook({ rawBody, headers, secret }) {
  if (!secret) return false;
  const token =
    headers["x-sinal-crm-token"] ||
    (String(headers.authorization || "").startsWith("Bearer ")
      ? String(headers.authorization).slice(7)
      : "");
  if (token && safeEqualText(token, secret)) return true;
  const signature = String(headers["x-sinal-signature"] || "").replace(/^sha256=/, "");
  if (signature && rawBody) {
    const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
    if (safeEqualText(signature.toLowerCase(), expected)) return true;
  }
  return false;
}

const num = (v) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/**
 * Valida um evento do CRM. Formato aceito, simples de montar em qualquer
 * automação: { "event": "lead_created" | "deal_created" | "deal_won" |
 * "deal_lost", "id": "id único no CRM", "amount": 1234.56 (só negócio
 * ganho, em reais), "source": "nome do CRM" }.
 */
export function parseCrmEvent(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const rawType = String(payload.event || payload.type || "").trim().toLowerCase();
  const counter = Object.hasOwn(CRM_EVENT_TYPES, rawType) ? CRM_EVENT_TYPES[rawType] : null;
  if (!counter) return null;
  const amount = payload.amount ?? payload.value ?? payload.valor;
  const parsedAmount = amount === undefined || amount === null ? null : num(amount);
  if (amount !== undefined && amount !== null && (parsedAmount === null || parsedAmount < 0 || parsedAmount > 1_000_000_000_000)) {
    return null;
  }
  const id =
    typeof payload.id === "string" && payload.id.trim()
      ? payload.id.trim().slice(0, 200)
      : typeof payload.id === "number" && Number.isFinite(payload.id)
        ? String(payload.id)
        : null;
  const source =
    typeof payload.source === "string" && payload.source.trim()
      ? payload.source.trim().slice(0, 80)
      : null;
  return { type: rawType, counter, amount: parsedAmount, id, source };
}

export function emptyCrmTotals() {
  return {
    leads: null,
    dealsCreated: null,
    dealsWon: null,
    dealsLost: null,
    revenueWon: null,
    events: 0,
  };
}

/**
 * Aplica um evento aos totais da empresa. Retorna null quando o id já foi
 * processado (reenvio do CRM não conta de novo). Mantém só os últimos
 * 500 ids, em hash, sem guardar dado pessoal do lead.
 */
export function applyCrmEvent(connection, event, now = new Date()) {
  const seen = Array.isArray(connection.seenEventIds) ? connection.seenEventIds : [];
  const idHash = event.id
    ? createHmac("sha256", "sinal-crm-event").update(event.id).digest("hex")
    : null;
  if (idHash && seen.includes(idHash)) return null;
  const totals = { ...emptyCrmTotals(), ...(connection.totals || {}) };
  totals[event.counter] = (totals[event.counter] ?? 0) + 1;
  if (event.counter === "dealsWon" && event.amount !== null) {
    totals.revenueWon = Math.round(((totals.revenueWon ?? 0) + event.amount) * 100) / 100;
  }
  totals.events = (totals.events || 0) + 1;
  return {
    ...connection,
    totals,
    sourceName: event.source || connection.sourceName || null,
    lastEventAt: now.toISOString(),
    seenEventIds: idHash ? [...seen, idHash].slice(-500) : seen,
  };
}

/** Snapshot com fonte e hora; sem evento real, métricas ficam Sem dado. */
export function crmSnapshot(connection, brand, now = new Date()) {
  const totals = { ...emptyCrmTotals(), ...(connection?.totals || {}) };
  return {
    brand,
    source: "crm-webhook",
    sourceName: connection?.sourceName || null,
    fetchedAt: connection?.lastEventAt || now.toISOString(),
    period: "Desde a conexão do CRM",
    metrics: {
      crm: {
        leads: totals.leads,
        dealsCreated: totals.dealsCreated,
        dealsWon: totals.dealsWon,
        dealsLost: totals.dealsLost,
        revenueWon: totals.revenueWon,
        events: totals.events > 0 ? totals.events : null,
      },
    },
  };
}
