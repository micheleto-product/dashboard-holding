import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Armazenamento simples em arquivo JSON (MVP de um único servidor).
 * Tokens do LinkedIn nunca ficam em texto puro: AES-256-GCM com
 * TOKEN_ENCRYPTION_KEY (32 bytes base64) vinda só do ambiente.
 * Em produção com mais de um servidor, trocar por banco (Postgres) mantendo
 * a mesma criptografia em repouso.
 */
export class Store {
  constructor(dataDir, encryptionKeyB64) {
    this.dir = dataDir;
    mkdirSync(dataDir, { recursive: true });
    this.key = encryptionKeyB64 ? Buffer.from(encryptionKeyB64, "base64") : null;
    if (this.key && this.key.length !== 32) {
      throw new Error("TOKEN_ENCRYPTION_KEY precisa ter 32 bytes em base64");
    }
  }

  #path(name) {
    return join(this.dir, name);
  }

  #readJson(name, fallback) {
    const path = this.#path(name);
    if (!existsSync(path)) return fallback;
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return fallback;
    }
  }

  #writeJson(name, value) {
    const path = this.#path(name);
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
    renameSync(tmp, path);
  }

  encrypt(plain) {
    if (!this.key) throw new Error("TOKEN_ENCRYPTION_KEY não configurada");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return {
      iv: iv.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
      data: data.toString("base64"),
    };
  }

  decrypt(box) {
    if (!this.key) throw new Error("TOKEN_ENCRYPTION_KEY não configurada");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      Buffer.from(box.iv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(box.tag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(box.data, "base64")),
      decipher.final(),
    ]).toString("utf8");
  }

  saveConnection(connection) {
    const { accessToken, refreshToken, ...rest } = connection;
    this.#writeJson("connection.json", {
      ...rest,
      accessTokenEnc: accessToken ? this.encrypt(accessToken) : null,
      refreshTokenEnc: refreshToken ? this.encrypt(refreshToken) : null,
    });
  }

  loadConnection() {
    const raw = this.#readJson("connection.json", null);
    if (!raw) return null;
    const { accessTokenEnc, refreshTokenEnc, ...rest } = raw;
    return {
      ...rest,
      accessToken: accessTokenEnc ? this.decrypt(accessTokenEnc) : null,
      refreshToken: refreshTokenEnc ? this.decrypt(refreshTokenEnc) : null,
    };
  }

  loadAccounts() {
    const list = this.#readJson("accounts.json", []);
    return Array.isArray(list) ? list : [];
  }
  saveAccounts(accounts) {
    this.#writeJson("accounts.json", accounts);
    return accounts;
  }

  clearConnection() {
    this.#writeJson("connection.json", null);
  }

  appendSnapshot(brand, snapshot) {
    const all = this.#readJson("snapshots.json", {});
    const list = all[brand] || [];
    list.push(snapshot);
    all[brand] = list.slice(-500);
    this.#writeJson("snapshots.json", all);
    return snapshot;
  }

  latestSnapshot(brand) {
    const list = this.#readJson("snapshots.json", {})[brand] || [];
    return list.length ? list[list.length - 1] : null;
  }

  snapshotHistory(brand, limit = 50) {
    const list = this.#readJson("snapshots.json", {})[brand] || [];
    return list.slice(-Math.min(limit, 500));
  }
}
