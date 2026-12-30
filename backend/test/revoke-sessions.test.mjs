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

test("encerrar sessões em outros aparelhos: exige senha, mantém a atual", async () => {
  const users = [{ id: "dono-sessoes", name: "Dono Sessoes", email: "dono@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-forte-de-teste-1") }];
  const config = loadConfig({
    ADMIN_API_KEY: randomBytes(24).toString("hex"),
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    SESSION_SECRET: randomBytes(32).toString("hex"),
    CORPORATE_USERS_JSON: JSON.stringify(users),
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-sessoes-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl: fetch });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  try {
    const loginA = await post("/auth/login", { email: "dono@empresa.com", password: "senha-forte-de-teste-1" });
    const loginB = await post("/auth/login", { email: "dono@empresa.com", password: "senha-forte-de-teste-1" });
    assert.equal(loginA.status, 200);
    assert.equal(loginB.status, 200);
    const cookieA = loginA.headers.get("set-cookie").split(";")[0];
    const cookieB = loginB.headers.get("set-cookie").split(";")[0];

    // Sem sessão ou com senha errada não encerra nada.
    assert.equal((await post("/auth/revoke-sessions", { password: "senha-forte-de-teste-1" })).status, 401);
    assert.equal((await post("/auth/revoke-sessions", { password: "errada-errada-errada" }, cookieA)).status, 401);
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie: cookieB } })).status, 200);

    const revoked = await post("/auth/revoke-sessions", { password: "senha-forte-de-teste-1" }, cookieA);
    assert.equal(revoked.status, 200);
    const cookieAtual = revoked.headers.get("set-cookie").split(";")[0];
    // Outro aparelho e o cookie antigo morrem; a sessão atual continua.
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie: cookieB } })).status, 401);
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie: cookieA } })).status, 401);
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie: cookieAtual } })).status, 200);
    // Senha não muda: entrar de novo continua funcionando.
    assert.equal((await post("/auth/login", { email: "dono@empresa.com", password: "senha-forte-de-teste-1" })).status, 200);
  } finally {
    server.close();
  }
});
