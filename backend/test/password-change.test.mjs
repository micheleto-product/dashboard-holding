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

test("troca da própria senha: exige atual, política, revoga outras sessões", async () => {
  const users = [{ id: "dono-senha", name: "Dono Senha", email: "dono@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-antiga-forte-1") }];
  const config = loadConfig({
    ADMIN_API_KEY: "admin-key-com-mais-de-32-caracteres!!",
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    SESSION_SECRET: "session-secret-com-mais-de-32-caracteres",
    CORPORATE_USERS_JSON: JSON.stringify(users),
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-senha-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl: fetch });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  try {
    const login = await post("/auth/login", { email: "dono@empresa.com", password: "senha-antiga-forte-1" });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];

    // Sem sessão não troca.
    assert.equal((await post("/auth/password", { currentPassword: "senha-antiga-forte-1", newPassword: "frase-nova-bem-longa-2" })).status, 401);
    // Senha atual errada não troca.
    assert.equal((await post("/auth/password", { currentPassword: "errada-errada-errada", newPassword: "frase-nova-bem-longa-2" }, cookie)).status, 401);
    // Nova fraca ou igual à atual não troca.
    assert.equal((await post("/auth/password", { currentPassword: "senha-antiga-forte-1", newPassword: "curta" }, cookie)).status, 400);
    const same = await post("/auth/password", { currentPassword: "senha-antiga-forte-1", newPassword: "senha-antiga-forte-1" }, cookie);
    assert.equal(same.status, 400);
    assert.equal((await same.json()).error, "password_same_as_current");

    const changed = await post("/auth/password", { currentPassword: "senha-antiga-forte-1", newPassword: "frase-nova-bem-longa-2" }, cookie);
    assert.equal(changed.status, 200);
    const newCookie = changed.headers.get("set-cookie").split(";")[0];
    assert.notEqual(newCookie, cookie);
    // Sessão antiga morre; a nova continua.
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie } })).status, 401);
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie: newCookie } })).status, 200);
    // Login só com a nova senha.
    assert.equal((await post("/auth/login", { email: "dono@empresa.com", password: "senha-antiga-forte-1" })).status, 401);
    assert.equal((await post("/auth/login", { email: "dono@empresa.com", password: "frase-nova-bem-longa-2" })).status, 200);
    // Hash guardado não contém a senha em texto.
    const stored = await store.loadAccounts();
    assert.ok(!JSON.stringify(stored).includes("frase-nova-bem-longa-2"));
  } finally {
    server.close();
  }
});
