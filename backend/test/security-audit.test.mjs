import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { Store } from "../src/store.mjs";
import { hashPassword } from "../src/users.mjs";
import { maskIp, securityAuditEntry, validateSecurityAudit } from "../src/audit.mjs";
import { createBackup, parseBackup } from "../src/backup.mjs";

test("trilha de auditoria: sanitiza, mascara IP e nunca guarda segredo", () => {
  assert.equal(maskIp("189.40.10.77"), "189.40.10.•••");
  assert.equal(maskIp("::ffff:189.40.10.77"), "189.40.10.•••");
  assert.equal(maskIp("lixo"), null);
  assert.equal(securityAuditEntry({ action: "DROP TABLE" }), null);
  const entry = securityAuditEntry({ action: "login", actor: "dono@empresa.com", ip: "189.40.10.77" });
  assert.equal(entry.ip, "189.40.10.•••");
  assert.deepEqual(Object.keys(entry).sort(), ["action", "actor", "at", "detail", "ip", "target"]);
  // Linha adulterada com IP inteiro volta mascarada; linha inválida sai.
  const cleaned = validateSecurityAudit([
    { at: new Date().toISOString(), action: "login", actor: "a@b.com", ip: "10.0.0.9" },
    { at: "não é data", action: "login" },
    "lixo",
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].ip, "10.0.0.•••");
});

test("trilha de auditoria: registra ações sensíveis e só admin lê", async () => {
  const users = [
    { id: "dono-audit", name: "Dono Audit", email: "dono@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-forte-de-teste-1") },
    { id: "gestor-audit", name: "Gestor Audit", email: "gestor@empresa.com", role: "channel-manager", accessLevel: "viewer", brands: ["micheleto-growth"], channels: ["linkedin"], passwordHash: hashPassword("senha-forte-de-teste-2") },
  ];
  const config = loadConfig({
    ADMIN_API_KEY: "chave-admin-de-teste-audit",
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    SESSION_SECRET: "segredo-de-sessao-de-teste-audit",
    CORPORATE_USERS_JSON: JSON.stringify(users),
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-audit-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl: fetch });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  try {
    // Sem sessão, ninguém lê a trilha.
    assert.equal((await fetch(`${base}/api/audit`)).status, 401);

    const login = await post("/auth/login", { email: "dono@empresa.com", password: "senha-forte-de-teste-1" });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];

    // Ação sensível de verdade: baixar o backup pela tela.
    assert.equal((await post("/api/backup/export", { password: "senha-forte-de-teste-1" }, cookie)).status, 200);

    const audit = await fetch(`${base}/api/audit`, { headers: { cookie } });
    assert.equal(audit.status, 200);
    const { entries } = await audit.json();
    const actions = entries.map((e) => e.action);
    assert.ok(actions.includes("login"), `login na trilha: ${actions}`);
    assert.ok(actions.includes("backup-exported"), `backup na trilha: ${actions}`);
    // Mais recente primeiro, ator identificado, nenhum segredo na linha.
    assert.equal(entries[0].action, "backup-exported");
    assert.equal(entries[0].actor, "dono@empresa.com");
    assert.ok(!JSON.stringify(entries).includes("senha-forte"));

    // Quem não é admin/co-admin não lê a trilha da holding.
    const gestorLogin = await post("/auth/login", { email: "gestor@empresa.com", password: "senha-forte-de-teste-2" });
    assert.equal(gestorLogin.status, 200);
    const gestorCookie = gestorLogin.headers.get("set-cookie").split(";")[0];
    assert.equal((await fetch(`${base}/api/audit`, { headers: { cookie: gestorCookie } })).status, 403);

    // A trilha entra no backup criptografado e volta na leitura dele.
    const backup = await createBackup(store);
    const parsed = parseBackup(store, backup);
    assert.ok(parsed.collections["security-audit"].some((e) => e.action === "backup-exported"));
  } finally {
    server.close();
  }
});

test("backup antigo sem a coleção nova continua restaurável", async () => {
  const config = loadConfig({
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-audit-old-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const backup = await createBackup(store);
  // Simula arquivo gerado antes da trilha existir: remove a coleção do
  // payload e refaz checksum/criptografia do mesmo jeito que o app faz.
  const { createHash } = await import("node:crypto");
  const payload = JSON.parse(store.decrypt(backup.encrypted));
  delete payload.collections["security-audit"];
  delete payload.collections.experiments;
  const text = JSON.stringify(payload);
  const old = { ...backup, checksum: createHash("sha256").update(text, "utf8").digest("hex"), encrypted: store.encrypt(text) };
  const parsed = parseBackup(store, old);
  assert.deepEqual(parsed.collections["security-audit"], []);
  assert.deepEqual(parsed.collections.experiments, []);
});
