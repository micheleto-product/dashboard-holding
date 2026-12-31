import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { KvStore, Store } from "../src/store.mjs";
import { createBackup, parseBackup, restoreBackup } from "../src/backup.mjs";
import { hashPassword } from "../src/users.mjs";

const key = randomBytes(32).toString("base64");
const newStore = () => new Store(mkdtempSync(join(tmpdir(), "sinal-backup-")), key);

async function seed(store) {
  await store.saveAccounts([{ id: "u1", email: "dono@example.com", passwordHash: "hash-secreto" }]);
  await store.saveProviderConnection("google", "sinal", { accessToken: "token-google-secreto", scope: "readonly" });
  await store.appendSnapshot("sinal", { at: "2026-12-30T00:00:00Z", followers: 10 });
}

test("backup sai criptografado, sem segredo em texto puro, e restaura igual", async () => {
  const origin = newStore();
  await seed(origin);
  const backup = await createBackup(origin, { now: new Date("2026-12-30T06:00:00Z") });
  const text = JSON.stringify(backup);
  assert.ok(!text.includes("token-google-secreto"));
  assert.ok(!text.includes("hash-secreto"));
  assert.ok(!text.includes("dono@example.com"));
  assert.equal(backup.createdAt, "2026-12-30T06:00:00.000Z");

  const target = newStore();
  await assert.rejects(() => restoreBackup(target, backup, {}), /backup_confirm_required/);
  const result = await restoreBackup(target, backup, { confirm: "RESTAURAR" });
  assert.equal(result.ok, true);
  assert.equal((await target.loadAccounts())[0].email, "dono@example.com");
  assert.equal((await target.loadProviderConnection("google", "sinal")).accessToken, "token-google-secreto");
  assert.equal((await target.latestSnapshot("sinal")).followers, 10);
});

test("backup adulterado, de outro app ou com chave errada não restaura", async () => {
  const origin = newStore();
  await seed(origin);
  const backup = await createBackup(origin);

  const tampered = { ...backup, checksum: "0".repeat(64) };
  assert.throws(() => parseBackup(origin, tampered), /backup_checksum_mismatch/);
  assert.throws(() => parseBackup(origin, { ...backup, app: "outro" }), /backup_invalid/);
  assert.throws(() => parseBackup(origin, { ...backup, version: 99 }), /backup_version_unsupported/);

  const wrongKey = new Store(mkdtempSync(join(tmpdir(), "sinal-backup-")), randomBytes(32).toString("base64"));
  assert.throws(() => parseBackup(wrongKey, backup), /backup_undecryptable/);
});

test("backup funciona no KV e volta para arquivo", async () => {
  const data = new Map();
  const fetchImpl = async (url, opts) => {
    const [cmd, k, v] = JSON.parse(opts.body);
    let result = null;
    if (cmd === "GET") result = data.get(k) ?? null;
    if (cmd === "SET") { data.set(k, v); result = "OK"; }
    if (cmd === "EVAL") { // CAS: [EVAL, script, 1, key, isNil, expected, next]
      const [, , , key, isNil, expected, next] = JSON.parse(opts.body);
      const cur = data.get(key) ?? null;
      if ((isNil === "1" && cur === null) || (isNil !== "1" && cur === expected)) { data.set(key, next); result = 1; } else result = 0;
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ result }) };
  };
  const kv = new KvStore({ url: "https://kv.example", token: "t", encryptionKeyB64: key, fetchImpl });
  await seed(kv);
  const backup = await createBackup(kv);
  const target = newStore();
  await restoreBackup(target, backup, { confirm: "RESTAURAR" });
  assert.equal((await target.loadAccounts()).length, 1);
});

test("exportar backup pela API é só para admin", async () => {
  const config = loadConfig({
    ADMIN_API_KEY: "admin-key-com-mais-de-32-caracteres-ok",
    VIEWER_API_KEYS: "viewer-key-com-mais-de-32-caracteres:sinal",
    TOKEN_ENCRYPTION_KEY: key,
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-backup-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  await seed(store);
  const server = createApp({ config, store });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const anon = await fetch(`${base}/api/backup/export`);
    assert.equal(anon.status, 401);
    const viewer = await fetch(`${base}/api/backup/export`, {
      headers: { "x-api-key": "viewer-key-com-mais-de-32-caracteres" },
    });
    assert.equal(viewer.status, 403);
    const admin = await fetch(`${base}/api/backup/export`, {
      headers: { "x-api-key": "admin-key-com-mais-de-32-caracteres-ok" },
    });
    assert.equal(admin.status, 200);
    assert.match(admin.headers.get("content-disposition") || "", /sinal-backup-\d{4}-\d{2}-\d{2}\.json/);
    const body = await admin.json();
    assert.equal(body.app, "sinal");
    assert.ok(!JSON.stringify(body).includes("token-google-secreto"));
  } finally {
    server.close();
  }
});

test("backup pela tela: admin com senha baixa e registra; sem senha ou sem nível, não", async () => {
  const users = [
    { id: "dona-backup", name: "Dona Backup", email: "dona@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-forte-backup-1") },
    { id: "gestor-backup", name: "Gestor Backup", email: "gestor@empresa.com", role: "channel-manager", accessLevel: "production", brands: ["sinal"], channels: ["midias"], passwordHash: hashPassword("senha-forte-gestor-22") },
  ];
  const config = loadConfig({
    ADMIN_API_KEY: "admin-key-com-mais-de-32-caracteres-ok",
    TOKEN_ENCRYPTION_KEY: key,
    SESSION_SECRET: "session-secret-com-mais-de-32-caracteres",
    CORPORATE_USERS_JSON: JSON.stringify(users),
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-backup-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl: fetch });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const login = async (email, password) => {
    const r = await post("/auth/login", { email, password });
    assert.equal(r.status, 200);
    return r.headers.get("set-cookie").split(";")[0];
  };
  try {
    const cookie = await login("dona@empresa.com", "senha-forte-backup-1");
    // Status inicial: nunca baixado.
    const status0 = await (await fetch(`${base}/api/backup/status`, { headers: { cookie } })).json();
    assert.equal(status0.lastExportAt, null);
    // Sessão sozinha (GET) e senha errada não levam o backup.
    assert.equal((await fetch(`${base}/api/backup/export`, { headers: { cookie } })).status, 403);
    assert.equal((await post("/api/backup/export", { password: "errada-errada-errada" }, cookie)).status, 401);
    // Quem não é admin/co-admin não baixa nem com a própria senha.
    const gestor = await login("gestor@empresa.com", "senha-forte-gestor-22");
    assert.equal((await post("/api/backup/export", { password: "senha-forte-gestor-22" }, gestor)).status, 403);
    assert.equal((await fetch(`${base}/api/backup/status`, { headers: { cookie: gestor } })).status, 403);
    // Admin com senha baixa, e a data fica registrada para o aviso de 7 dias.
    const res = await post("/api/backup/export", { password: "senha-forte-backup-1" }, cookie);
    assert.equal(res.status, 200);
    const backup = await res.json();
    assert.equal(backup.app, "sinal");
    const status1 = await (await fetch(`${base}/api/backup/status`, { headers: { cookie } })).json();
    assert.equal(status1.lastExportAt, backup.createdAt);
  } finally {
    server.close();
  }
});
