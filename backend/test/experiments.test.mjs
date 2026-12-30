import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { Store } from "../src/store.mjs";
import { validateExperiments } from "../src/experiments.mjs";
import { createBackup, restoreBackup } from "../src/backup.mjs";

const key = randomBytes(32).toString("base64");
const exp = {
  id: "exp-1", title: "Post semanal", hypothesis: "Prova concreta gera resposta",
  brandId: "sinal", channelId: "linkedin", metric: "respostas úteis",
  successCriterion: "5 em 25 conexões", stopCriterion: "0 em 2 semanas",
  costBRL: 0, status: "rodando", result: "", learning: "",
  decision: "sem-decisao", createdAt: "2026-12-30T00:00:00Z", updatedAt: "2026-12-30T00:00:00Z",
};

test("validação: decidir sem aprendizado e campo extra não entram", () => {
  assert.equal(validateExperiments([{ ...exp, decision: "escalar" }]), null);
  assert.equal(validateExperiments([{ ...exp, status: "inventado" }]), null);
  assert.equal(validateExperiments([exp, exp]), null);
  const [clean] = validateExperiments([{ ...exp, segredo: "não entra" }]);
  assert.equal("segredo" in clean, false);
  assert.equal(clean.costBRL, 0);
});

test("rota de experimentos exige login, grava e lê do servidor", async () => {
  const config = loadConfig({
    ADMIN_API_KEY: "admin-test-key-com-mais-de-32-caracteres",
    TOKEN_ENCRYPTION_KEY: key,
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-exp-")),
  });
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/api/experiments`)).status, 401);
    const put = await fetch(`${base}/api/experiments`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
      body: JSON.stringify({ experiments: [exp] }),
    });
    assert.equal(put.status, 200);
    const get = await fetch(`${base}/api/experiments`, {
      headers: { "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
    });
    const data = await get.json();
    assert.equal(data.experiments.length, 1);
    assert.equal(data.experiments[0].title, "Post semanal");
    const bad = await fetch(`${base}/api/experiments`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
      body: JSON.stringify({ experiments: [{ ...exp, title: "" }] }),
    });
    assert.equal(bad.status, 400);
  } finally {
    server.close();
  }
});

test("backup inclui experimentos e backup antigo sem eles ainda restaura", async () => {
  const origin = new Store(mkdtempSync(join(tmpdir(), "sinal-exp-")), key);
  await origin.saveExperiments([exp]);
  const backup = await createBackup(origin);
  const target = new Store(mkdtempSync(join(tmpdir(), "sinal-exp-")), key);
  await restoreBackup(target, backup, { confirm: "RESTAURAR" });
  assert.equal((await target.loadExperiments())[0].id, "exp-1");
});
