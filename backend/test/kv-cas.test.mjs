import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { KvStore } from "../src/store.mjs";

const key = randomBytes(32).toString("base64");

/**
 * KV falso com atraso no GET para forçar o entrelaçamento entre duas
 * instâncias: sem CAS, a segunda gravação apagaria a primeira.
 * Implementa GET/SET/DEL e o EVAL de compare-and-swap do store.
 */
function fakeKv() {
  const data = new Map();
  const fetchImpl = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const [cmd] = body;
    let result = null;
    if (cmd === "GET") {
      const [, k] = body;
      result = data.get(k) ?? null;
      await new Promise((r) => setTimeout(r, 5));
    } else if (cmd === "SET") {
      data.set(body[1], body[2]);
      result = "OK";
    } else if (cmd === "DEL") {
      result = data.delete(body[1]) ? 1 : 0;
    } else if (cmd === "EVAL") {
      const [, , , k, isNil, expected, next] = body;
      const cur = data.get(k) ?? null;
      if ((isNil === "1" && cur === null) || (isNil !== "1" && cur === expected)) {
        data.set(k, next);
        result = 1;
      } else result = 0;
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ result }) };
  };
  const make = () => new KvStore({ url: "https://kv.example", token: "t", encryptionKeyB64: key, fetchImpl });
  return { data, make };
}

test("CAS no KV: contas criadas ao mesmo tempo em duas instâncias sobrevivem", async () => {
  const { make } = fakeKv();
  const a = make();
  const b = make();
  await Promise.all([
    a.mutateAccounts((list) => [...list, { id: "u1", email: "um@example.com" }]),
    b.mutateAccounts((list) => [...list, { id: "u2", email: "dois@example.com" }]),
  ]);
  const ids = (await a.loadAccounts()).map((u) => u.id).sort();
  assert.deepEqual(ids, ["u1", "u2"]);
});

test("CAS no KV: conexões de empresas diferentes ao mesmo tempo sobrevivem", async () => {
  const { make } = fakeKv();
  const a = make();
  const b = make();
  await Promise.all([
    a.saveProviderConnection("google", "sinal", { accessToken: "token-a" }),
    b.saveProviderConnection("meta", "consullex", { accessToken: "token-b" }),
  ]);
  assert.equal((await a.loadProviderConnection("google", "sinal")).accessToken, "token-a");
  assert.equal((await a.loadProviderConnection("meta", "consullex")).accessToken, "token-b");
});

test("CAS no KV: snapshots e auditoria simultâneos não se apagam", async () => {
  const { make } = fakeKv();
  const a = make();
  const b = make();
  await Promise.all([
    a.appendSnapshot("sinal", { at: "2026-12-30T19:00:00Z", followers: 1 }),
    b.appendSnapshot("sinal", { at: "2026-12-30T19:01:00Z", followers: 2 }),
    a.appendWhatsappAudit({ event: "inbound", decision: "a" }),
    b.appendWhatsappAudit({ event: "inbound", decision: "b" }),
  ]);
  assert.equal((await a.snapshotHistory("sinal")).length, 2);
  const audit = await a.exportCollections();
  assert.equal(audit["whatsapp-audit"].length, 2);
});

test("CAS no KV: opt-ins simultâneos sobrevivem e conta corrompida fecha, não zera", async () => {
  const { data, make } = fakeKv();
  const a = make();
  const b = make();
  const optIn = (phone) => ({ phone, brands: ["sinal"], channels: ["*"], status: "opted-in", source: "manual", consentEvidence: "teste" });
  await Promise.all([
    a.mutateWhatsappOptIns((list) => [...list, optIn("+5511999990001")]),
    b.mutateWhatsappOptIns((list) => [...list, optIn("+5511999990002")]),
  ]);
  assert.equal((await a.loadWhatsappOptIns()).length, 2);

  data.set("sinal:accounts", "{corrompido");
  await assert.rejects(() => a.mutateAccounts((list) => list), /store_corrupt/);
  assert.equal(data.get("sinal:accounts"), "{corrompido");
});
