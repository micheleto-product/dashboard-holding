import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { parseCrmEvent } from "../src/crm.mjs";
import { Store } from "../src/store.mjs";

const encryptionKey = randomBytes(32).toString("base64");
const ADMIN = "admin-key-com-mais-de-32-caracteres-ok";
const adminHeaders = { "x-api-key": ADMIN, "content-type": "application/json" };

function makeConfig() {
  return loadConfig({
    ADMIN_API_KEY: ADMIN,
    TOKEN_ENCRYPTION_KEY: encryptionKey,
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-crm-")),
  });
}

async function withServer(run) {
  const config = makeConfig();
  const store = new Store(config.dataDir, encryptionKey);
  const server = createApp({ config, store });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base, store);
  } finally {
    server.close();
  }
}

const post = (base, path, body, headers = adminHeaders) =>
  fetch(`${base}${path}`, { method: "POST", headers, body: JSON.stringify(body) });

test("parseCrmEvent aceita só eventos conhecidos e valor válido", () => {
  assert.equal(parseCrmEvent({ event: "lead_created", id: "1" }).counter, "leads");
  assert.equal(parseCrmEvent({ event: "deal_won", amount: "1500,50" }).amount, 1500.5);
  assert.equal(parseCrmEvent({ event: "desconhecido" }), null);
  assert.equal(parseCrmEvent({ event: "deal_won", amount: -5 }), null);
  assert.equal(parseCrmEvent(null), null);
});

test("CRM por empresa: chave uma vez, evento autenticado conta, repetido não, sem evento sem número", async () => {
  await withServer(async (base) => {
    // Antes de conectar: webhook recusa e métrica é sem dado.
    const early = await post(base, "/api/crm/webhook?brand=sinal", { event: "lead_created" }, { "content-type": "application/json" });
    assert.equal(early.status, 503);

    const connect = await (await post(base, "/api/crm/connect", { brand: "sinal" })).json();
    assert.equal(connect.ok, true);
    assert.match(connect.secret, /^sinal_crm_/);
    assert.equal(connect.webhookPath, "/crm/webhook?brand=sinal");

    // Status nunca devolve a chave; conectado sem evento = sem número.
    const status = await (await fetch(`${base}/api/crm/status?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(status.crm.connected, true);
    assert.equal(status.crm.lastEventAt, null);
    assert.equal(JSON.stringify(status).includes(connect.secret), false);
    const empty = await (await fetch(`${base}/api/metrics/crm?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(empty.snapshot, null);

    // Chave errada não entra.
    const wrong = await post(base, "/api/crm/webhook?brand=sinal", { event: "lead_created", id: "l1" }, { "content-type": "application/json", "x-sinal-crm-token": "errada" });
    assert.equal(wrong.status, 401);

    // Eventos reais: lead, negócio ganho com receita e reenvio do mesmo id.
    const headers = { "content-type": "application/json", "x-sinal-crm-token": connect.secret };
    assert.equal((await post(base, "/api/crm/webhook?brand=sinal", { event: "lead_created", id: "l1", source: "CRM Teste" }, headers)).status, 200);
    assert.equal((await post(base, "/api/crm/webhook?brand=sinal", { event: "deal_won", id: "d1", amount: 2000 }, headers)).status, 200);
    const dup = await (await post(base, "/api/crm/webhook?brand=sinal", { event: "deal_won", id: "d1", amount: 2000 }, headers)).json();
    assert.equal(dup.duplicate, true);

    // Assinatura HMAC também autentica.
    const raw = JSON.stringify({ event: "deal_lost", id: "d2" });
    const signature = createHmac("sha256", connect.secret).update(raw).digest("hex");
    const signed = await fetch(`${base}/api/crm/webhook?brand=sinal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-sinal-signature": `sha256=${signature}` },
      body: raw,
    });
    assert.equal(signed.status, 200);

    const metrics = await (await fetch(`${base}/api/metrics/crm?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(metrics.snapshot.sourceName, "CRM Teste");
    assert.deepEqual(metrics.snapshot.metrics.crm, {
      leads: 1,
      dealsCreated: null, // nunca recebido: Sem dado, não zero
      dealsWon: 1,
      dealsLost: 1,
      revenueWon: 2000,
      events: 3,
    });

    // Isolamento: outra empresa segue não conectada.
    const other = await (await fetch(`${base}/api/crm/status?brand=binah`, { headers: adminHeaders })).json();
    assert.equal(other.crm.connected, false);

    // Desconectar zera só a empresa e a chave antiga para de valer.
    const disconnect = await (await post(base, "/api/disconnect/crm", { brand: "sinal" })).json();
    assert.equal(disconnect.connected, false);
    assert.equal((await post(base, "/api/crm/webhook?brand=sinal", { event: "lead_created", id: "l2" }, headers)).status, 503);
    const after = await (await fetch(`${base}/api/metrics/crm?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(after.snapshot, null);
  });
});
