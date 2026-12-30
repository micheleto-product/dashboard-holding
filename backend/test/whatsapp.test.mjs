import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { Store } from "../src/store.mjs";
import {
  buildOptIn,
  buildTemplatePayload,
  buildTextPayload,
  canReceive,
  decideWhatsAppReply,
  maskPhone,
  normalizePhone,
  parseInboundMessages,
  serviceWindowOpen,
  verifyWebhookSignature,
  verifyWebhookSubscription,
  whatsappStatus,
} from "../src/whatsapp.mjs";

const encryptionKey = randomBytes(32).toString("base64");
const adminKey = "admin-key-com-mais-de-32-caracteres-ok";

function makeConfig(overrides = {}) {
  return loadConfig({
    ADMIN_API_KEY: adminKey,
    TOKEN_ENCRYPTION_KEY: encryptionKey,
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-whatsapp-")),
    ...overrides,
  });
}

async function withServer(config, fetchImpl, run) {
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base, store);
  } finally {
    server.close();
  }
}

test("telefone normaliza BR, mascara e recusa inválido", () => {
  assert.equal(normalizePhone("(11) 98765-4321"), "5511987654321");
  assert.equal(normalizePhone("+55 11 98765-4321"), "5511987654321");
  assert.equal(normalizePhone("123"), null);
  assert.equal(maskPhone("5511987654321"), "+55 11 *****-4321");
});

test("opt-in sem escopo não recebe; com escopo só a empresa/canal certos", () => {
  const semEscopo = buildOptIn({ phone: "11987654321", brands: [], channels: [] });
  assert.equal(canReceive(semEscopo, { brand: "sinal" }), false);
  const comEscopo = buildOptIn({ phone: "11987654321", brands: ["sinal"], channels: ["linkedin"] });
  assert.equal(canReceive(comEscopo, { brand: "sinal", channel: "linkedin" }), true);
  assert.equal(canReceive(comEscopo, { brand: "binah", channel: "linkedin" }), false);
  assert.equal(canReceive(comEscopo, { brand: "sinal", channel: "tiktok" }), false);
  assert.equal(canReceive({ ...comEscopo, status: "opted-out" }, { brand: "sinal" }), false);
});

test("janela de 24h: texto livre dentro, template fora", () => {
  const now = Date.now();
  const dentro = { ...buildOptIn({ phone: "11987654321", brands: ["sinal"] }), lastInboundAt: new Date(now - 60_000).toISOString() };
  assert.equal(serviceWindowOpen(dentro, now), true);
  assert.equal(buildTextPayload({ phone: dentro.phone, text: "Resumo", optIn: dentro, brand: "sinal", now }).ok, true);
  const fora = { ...dentro, lastInboundAt: new Date(now - 25 * 60 * 60 * 1000).toISOString() };
  assert.equal(serviceWindowOpen(fora, now), false);
  assert.equal(buildTextPayload({ phone: fora.phone, text: "Resumo", optIn: fora, brand: "sinal", now }).error, "outside_24h_window_use_template");
  const template = buildTemplatePayload({ phone: fora.phone, templateName: "resumo_sinal", parameters: ["Sinal"], optIn: fora, brand: "sinal" });
  assert.equal(template.ok, true);
  assert.equal(template.payload.template.language.code, "pt_BR");
});

test("IA no WhatsApp: sem dado real é fallback humano, com dado real responde no escopo", () => {
  const optIn = buildOptIn({ phone: "11987654321", brands: ["sinal"] });
  const semDado = decideWhatsAppReply({ text: "qual o ROAS?", optIn, brand: "sinal", summaryLines: null });
  assert.equal(semDado.action, "human-fallback");
  assert.ok(!/\d+[.,]\d+/.test(semDado.reply), "fallback não inventa número");
  const comDado = decideWhatsAppReply({ text: "resumo", optIn, brand: "sinal", summaryLines: ["Receita confirmada: Sem dado no recorte"] });
  assert.equal(comDado.action, "answer");
  assert.ok(comDado.reply.includes("Sem dado"));
  const sair = decideWhatsAppReply({ text: "SAIR", optIn, brand: "sinal" });
  assert.equal(sair.action, "opt-out");
  const semOptIn = decideWhatsAppReply({ text: "resumo", optIn: null, brand: "sinal", summaryLines: ["x"] });
  assert.equal(semOptIn.action, "human-fallback");
});

test("webhook: verificação por token e assinatura HMAC do corpo cru", () => {
  const query = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "verify-token-longo-ok", "hub.challenge": "12345" });
  assert.equal(verifyWebhookSubscription(query, "verify-token-longo-ok"), "12345");
  assert.equal(verifyWebhookSubscription(query, "outro-token-longo-ok"), null);
  const body = Buffer.from(JSON.stringify({ entry: [] }));
  const sig = `sha256=${createHmac("sha256", "app-secret").update(body).digest("hex")}`;
  assert.equal(verifyWebhookSignature(body, sig, "app-secret"), true);
  assert.equal(verifyWebhookSignature(body, sig, "errado"), false);
});

test("parse de mensagens recebidas ignora status de entrega", () => {
  const payload = {
    entry: [{ changes: [{ value: {
      messages: [{ from: "5511987654321", id: "wamid.1", type: "text", text: { body: "SAIR" }, timestamp: "1767225600" }],
      statuses: [{ id: "wamid.0", status: "delivered" }],
    } }] }],
  };
  const msgs = parseInboundMessages(payload);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].text, "SAIR");
});

test("status honesto sem config: preparado, não conectado, faltantes por nome", () => {
  const status = whatsappStatus(makeConfig());
  assert.equal(status.configured, false);
  assert.equal(status.connected, false);
  assert.ok(status.missingConfig.includes("WHATSAPP_ACCESS_TOKEN"));
  assert.ok(status.safeguards.join(" ").includes("nunca o WhatsApp pessoal"));
});

test("rotas fail-closed sem config e fluxo completo com config de teste", async () => {
  await withServer(makeConfig(), fetch, async (base) => {
    const status = await fetch(`${base}/api/whatsapp/status`, { headers: { "x-api-key": adminKey } });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).whatsapp.configured, false);
    const send = await fetch(`${base}/api/whatsapp/send`, {
      method: "POST",
      headers: { "x-api-key": adminKey, "content-type": "application/json" },
      body: JSON.stringify({ phone: "11987654321", brand: "sinal", text: "oi" }),
    });
    assert.equal(send.status, 503);
    const webhook = await fetch(`${base}/api/whatsapp/webhook`, { method: "POST", body: "{}" });
    assert.equal(webhook.status, 503);
  });

  const sentPayloads = [];
  const fakeMeta = async (url, init) => {
    sentPayloads.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: "wamid.out" }] }) };
  };
  const config = makeConfig({
    WHATSAPP_PHONE_NUMBER_ID: "123456",
    WHATSAPP_ACCESS_TOKEN: "token-de-teste",
    WHATSAPP_VERIFY_TOKEN: "verify-token-longo-ok",
    WHATSAPP_APP_SECRET: "app-secret-de-teste",
  });
  await withServer(config, fakeMeta, async (base, store) => {
    const verify = await fetch(`${base}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-token-longo-ok&hub.challenge=abc123`);
    assert.equal(verify.status, 200);
    assert.equal(await verify.text(), "abc123");

    const optIn = await fetch(`${base}/api/whatsapp/opt-ins`, {
      method: "POST",
      headers: { "x-api-key": adminKey, "content-type": "application/json" },
      body: JSON.stringify({ phone: "11987654321", brands: ["sinal"], channels: ["linkedin"], consentEvidence: "formulário assinado" }),
    });
    assert.equal(optIn.status, 201);
    assert.ok(!(await optIn.text()).includes("98765"), "resposta mascara o telefone");

    // Sem janela aberta, texto livre é recusado; template aprovado passa.
    const text = await fetch(`${base}/api/whatsapp/send`, {
      method: "POST",
      headers: { "x-api-key": adminKey, "content-type": "application/json" },
      body: JSON.stringify({ phone: "11987654321", brand: "sinal", channel: "linkedin", text: "Resumo" }),
    });
    assert.equal(text.status, 409);
    const template = await fetch(`${base}/api/whatsapp/send`, {
      method: "POST",
      headers: { "x-api-key": adminKey, "content-type": "application/json" },
      body: JSON.stringify({ phone: "11987654321", brand: "sinal", channel: "linkedin", kind: "template", templateName: "resumo_sinal", parameters: ["Sinal"] }),
    });
    assert.equal(template.status, 200);
    assert.equal(sentPayloads.length, 1);
    assert.ok(sentPayloads[0].url.includes("graph.facebook.com"));

    // SAIR pelo webhook revoga e registra auditoria mascarada.
    const payload = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: "5511987654321", id: "wamid.sair", type: "text", text: { body: "SAIR" }, timestamp: String(Math.floor(Date.now() / 1000)) }] } }] }] });
    const sig = `sha256=${createHmac("sha256", "app-secret-de-teste").update(payload).digest("hex")}`;
    const hook = await fetch(`${base}/api/whatsapp/webhook`, { method: "POST", headers: { "x-hub-signature-256": sig }, body: payload });
    assert.equal(hook.status, 200);
    const stored = await store.loadWhatsappOptIns();
    assert.equal(stored[0].status, "opted-out");
    const afterOut = await fetch(`${base}/api/whatsapp/send`, {
      method: "POST",
      headers: { "x-api-key": adminKey, "content-type": "application/json" },
      body: JSON.stringify({ phone: "11987654321", brand: "sinal", kind: "template", templateName: "resumo_sinal" }),
    });
    assert.equal(afterOut.status, 409);
  });
});
