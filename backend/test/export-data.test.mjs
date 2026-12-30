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

test("exportação dos próprios dados: exige senha, nunca vaza segredo", async () => {
  const users = [
    { id: "dona-export", name: "Dona Export", email: "dona@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-forte-export-1") },
    { id: "outra-pessoa", name: "Outra Pessoa", email: "outra@empresa.com", role: "channel-manager", brands: ["sinal"], channels: ["midias"], passwordHash: hashPassword("senha-forte-outra-22") },
  ];
  const config = loadConfig({
    ADMIN_API_KEY: "chave-admin-teste-export",
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    SESSION_SECRET: "segredo-sessao-teste-export-bem-longo-1234567890",
    CORPORATE_USERS_JSON: JSON.stringify(users),
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-export-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl: fetch });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  try {
    const login = await post("/auth/login", { email: "dona@empresa.com", password: "senha-forte-export-1" });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];

    // Sem sessão e com senha errada não exporta.
    assert.equal((await post("/auth/export-data", { password: "senha-forte-export-1" })).status, 401);
    assert.equal((await post("/auth/export-data", { password: "errada-errada-errada" }, cookie)).status, 401);

    const res = await post("/auth/export-data", { password: "senha-forte-export-1" }, cookie);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.export.conta.email, "dona@empresa.com");
    assert.equal(data.export.conta.name, "Dona Export");
    assert.ok(data.export.exportadoEm);
    const text = JSON.stringify(data);
    // Nenhum segredo e nenhuma outra conta no arquivo.
    assert.ok(!text.includes("passwordHash"));
    assert.ok(!text.includes("senha-forte-export-1"));
    assert.ok(!text.includes("outra@empresa.com"));
    assert.ok(!/mfaSecret|recovery|token/i.test(text.replace(data.export.observacao, "")));
  } finally {
    server.close();
  }
});
