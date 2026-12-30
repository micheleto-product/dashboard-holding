import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { loadConfig, loadDotEnv } from "./config.mjs";
import { createStore } from "./store.mjs";
import { createBackup, parseBackup, restoreBackup } from "./backup.mjs";

/**
 * Uso (só o dono, com as variáveis do servidor no ambiente):
 *   node src/backup-cli.mjs export <arquivo.json>          gera backup criptografado (não sobrescreve)
 *   node src/backup-cli.mjs verify <arquivo.json>          confere se o arquivo abre e bate o checksum
 *   node src/backup-cli.mjs restore <arquivo.json> --confirm RESTAURAR
 * Restaurar substitui contas, conexões, snapshots e opt-ins atuais.
 * Faça um export antes de restaurar. A chave TOKEN_ENCRYPTION_KEY fica
 * separada do arquivo: sem ela o backup não abre, com ela qualquer um
 * abre. Guarde os dois em lugares diferentes.
 */
loadDotEnv(new URL("..", import.meta.url).pathname);
const [command, file, ...rest] = process.argv.slice(2);
if (!["export", "verify", "restore"].includes(command) || !file) {
  console.error("Uso: node src/backup-cli.mjs export|verify|restore <arquivo.json> [--confirm RESTAURAR]");
  process.exit(2);
}
const store = createStore(loadConfig());

try {
  if (command === "export") {
    if (existsSync(file)) throw new Error("arquivo já existe; escolha outro nome para não apagar backup antigo");
    const backup = await createBackup(store);
    writeFileSync(file, JSON.stringify(backup, null, 2), { mode: 0o600, flag: "wx" });
    console.log(JSON.stringify({ ok: true, file, createdAt: backup.createdAt, collections: backup.collections }));
  } else if (command === "verify") {
    const envelope = JSON.parse(readFileSync(file, "utf8"));
    const { createdAt, collections } = parseBackup(store, envelope);
    console.log(JSON.stringify({
      ok: true, createdAt,
      accounts: collections.accounts.length,
      snapshotsBrands: Object.keys(collections.snapshots).length,
      providerConnections: Object.keys(collections["provider-connections"]).length,
    }));
  } else {
    const confirm = rest.includes("--confirm") ? rest[rest.indexOf("--confirm") + 1] : "";
    const envelope = JSON.parse(readFileSync(file, "utf8"));
    const result = await restoreBackup(store, envelope, { confirm });
    console.log(JSON.stringify(result));
  }
} catch (err) {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  process.exit(1);
}
