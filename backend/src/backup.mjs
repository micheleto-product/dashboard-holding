import { createHash } from "node:crypto";
import { BACKUP_COLLECTIONS, validateAccountsList } from "./store.mjs";
import { validateOptIns } from "./whatsapp.mjs";
import { validateSecurityAudit } from "./audit.mjs";

/**
 * Backup criptografado do Sinal, sem custo e sem serviço externo.
 * O envelope inteiro é criptografado com a mesma chave do servidor
 * (AES-256-GCM via store.encrypt): contas, hashes de senha, segredos de
 * MFA já criptografados e tokens já criptografados nunca saem em texto
 * puro. Checksum SHA-256 do conteúdo detecta arquivo adulterado ou
 * truncado antes de qualquer restauração. Sem a chave do servidor, o
 * arquivo não abre: guardar a chave separada do backup é obrigatório.
 * Nenhuma promessa de segurança absoluta: quem tem a chave e o arquivo
 * tem os dados. Por isso exportar é só para admin e restaurar é só por
 * comando do dono, com confirmação escrita.
 */
export const BACKUP_VERSION = 1;

const checksum = (text) => createHash("sha256").update(text, "utf8").digest("hex");

function validateCollections(collections) {
  if (!collections || typeof collections !== "object" || Array.isArray(collections)) {
    throw new Error("backup_invalid");
  }
  for (const name of BACKUP_COLLECTIONS) {
    // Coleções criadas depois do backup antigo entram vazias, sem recusar
    // a restauração de um arquivo válido de versão anterior do Sinal.
    if (!(name in collections)) {
      if (name === "experiments" || name === "security-audit") collections[name] = [];
      else throw new Error(`backup_missing:${name}`);
    }
  }
  validateAccountsList(collections.accounts, "backup.accounts");
  validateOptIns(collections["whatsapp-opt-ins"]);
  for (const name of ["provider-connections", "snapshots"]) {
    const v = collections[name];
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`backup_invalid:${name}`);
  }
  if (!Array.isArray(collections["whatsapp-audit"])) throw new Error("backup_invalid:whatsapp-audit");
  collections["security-audit"] = validateSecurityAudit(collections["security-audit"]);
  const conn = collections.connection;
  if (conn !== null && (typeof conn !== "object" || Array.isArray(conn))) {
    throw new Error("backup_invalid:connection");
  }
  return collections;
}

export async function createBackup(store, { now = new Date() } = {}) {
  const collections = validateCollections(await store.exportCollections());
  const payload = JSON.stringify({ version: BACKUP_VERSION, collections });
  return {
    app: "sinal",
    kind: "backup",
    version: BACKUP_VERSION,
    createdAt: now.toISOString(),
    collections: BACKUP_COLLECTIONS,
    checksum: checksum(payload),
    encrypted: store.encrypt(payload),
  };
}

export function parseBackup(store, envelope) {
  if (!envelope || envelope.app !== "sinal" || envelope.kind !== "backup") {
    throw new Error("backup_invalid");
  }
  if (envelope.version !== BACKUP_VERSION) throw new Error("backup_version_unsupported");
  let payload;
  try {
    payload = store.decrypt(envelope.encrypted);
  } catch {
    throw new Error("backup_undecryptable");
  }
  if (checksum(payload) !== envelope.checksum) throw new Error("backup_checksum_mismatch");
  const parsed = JSON.parse(payload);
  if (parsed.version !== BACKUP_VERSION) throw new Error("backup_version_unsupported");
  return { createdAt: envelope.createdAt || null, collections: validateCollections(parsed.collections) };
}

/** Restaurar substitui as coleções atuais. Exige confirmação escrita. */
export async function restoreBackup(store, envelope, { confirm } = {}) {
  if (confirm !== "RESTAURAR") throw new Error("backup_confirm_required");
  const { createdAt, collections } = parseBackup(store, envelope);
  const restored = await store.importCollections(collections);
  return { ok: true, createdAt, collectionsRestored: restored };
}
