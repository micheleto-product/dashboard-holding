import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { validateOptIns } from "./whatsapp.mjs";
import { validateExperiments } from "./experiments.mjs";
import { SECURITY_AUDIT_LIMIT, validateSecurityAudit } from "./audit.mjs";

/**
 * Armazenamento simples em arquivo JSON (MVP de um único servidor).
 * Tokens do LinkedIn nunca ficam em texto puro: AES-256-GCM com
 * TOKEN_ENCRYPTION_KEY (32 bytes base64) vinda só do ambiente.
 * Em produção com mais de um servidor, trocar por banco (Postgres) mantendo
 * a mesma criptografia em repouso.
 */
/** Contas em shape errado são corrupção (503), nunca lista vazia que reabre bootstrap. */
export function validateAccountsList(list, name = "accounts") {
  const valid =
    Array.isArray(list) &&
    list.every(
      (u) => u && typeof u === "object" && typeof u.id === "string" && typeof u.email === "string",
    );
  if (!valid) {
    const err = new Error(`store_corrupt:${name}`);
    err.code = "store_corrupt";
    throw err;
  }
  return list;
}


/** Coleções que entram no backup. login-guard fica fora: é transitório. */
export const BACKUP_COLLECTIONS = ["accounts","connection","provider-connections","snapshots","whatsapp-opt-ins","whatsapp-audit","experiments","security-audit"];
const BACKUP_FILES = { accounts:"accounts.json", connection:"connection.json", "provider-connections":"provider-connections.json", snapshots:"snapshots.json", "whatsapp-opt-ins":"whatsapp-opt-ins.json", "whatsapp-audit":"whatsapp-audit.json", experiments:"experiments.json", "security-audit":"security-audit.json" };
const BACKUP_DEFAULTS = { accounts:[], connection:null, "provider-connections":{}, snapshots:{}, "whatsapp-opt-ins":[], "whatsapp-audit":[], experiments:[], "security-audit":[] };

/** Chave de conexão por provedor e empresa: isolamento entre empresas. */
export function providerKey(provider, brand) {
  const key = `${provider}:${brand}`;
  if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(key)) throw new Error("invalid_provider_key");
  return key;
}
const encryptConnection = (store, connection) => {
  const { accessToken, refreshToken, ...rest } = connection;
  return { ...rest, accessTokenEnc: accessToken ? store.encrypt(accessToken) : null, refreshTokenEnc: refreshToken ? store.encrypt(refreshToken) : null };
};
const decryptConnection = (store, raw) => {
  if (!raw) return null;
  const { accessTokenEnc, refreshTokenEnc, ...rest } = raw;
  try {
    return { ...rest, accessToken: accessTokenEnc ? store.decrypt(accessTokenEnc) : null, refreshToken: refreshTokenEnc ? store.decrypt(refreshTokenEnc) : null };
  } catch { return null; } // chave rotacionada/ciphertext inválido = desconectado
};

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
      // Corrompido não é vazio: contas corrompidas fecham o bootstrap (503),
      // nunca reabrem a criação do Dono para quem chegar primeiro.
      const err = new Error(`store_corrupt:${name}`);
      err.code = "store_corrupt";
      throw err;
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

  async saveConnection(connection) {
    const { accessToken, refreshToken, ...rest } = connection;
    this.#writeJson("connection.json", {
      ...rest,
      accessTokenEnc: accessToken ? this.encrypt(accessToken) : null,
      refreshTokenEnc: refreshToken ? this.encrypt(refreshToken) : null,
    });
  }

  async loadConnection() {
    let raw;
    try { raw = this.#readJson("connection.json", null); } catch { return null; }
    if (!raw) return null;
    const { accessTokenEnc, refreshTokenEnc, ...rest } = raw;
    try {
      return {
        ...rest,
        accessToken: accessTokenEnc ? this.decrypt(accessTokenEnc) : null,
        refreshToken: refreshTokenEnc ? this.decrypt(refreshTokenEnc) : null,
      };
    } catch { return null; } // chave rotacionada/ciphertext inválido = desconectado
  }

  async loadAccounts() {
    return validateAccountsList(this.#readJson("accounts.json", []), "accounts.json");
  }
  async saveAccounts(accounts) {
    this.#writeJson("accounts.json", accounts);
    return accounts;
  }
  /** Lê, transforma e grava na mesma operação; no KV vira CAS entre instâncias. */
  async mutateAccounts(fn) {
    const next = fn(await this.loadAccounts());
    this.#writeJson("accounts.json", validateAccountsList(next));
    return next;
  }
  async mutateWhatsappOptIns(fn) {
    const next = validateOptIns(fn(await this.loadWhatsappOptIns()));
    this.#writeJson("whatsapp-opt-ins.json", next);
    return next;
  }

  async clearConnection() {
    this.#writeJson("connection.json", null);
  }

  async loadWhatsappOptIns() {
    return validateOptIns(this.#readJson("whatsapp-opt-ins.json", []));
  }
  async saveWhatsappOptIns(optIns) {
    this.#writeJson("whatsapp-opt-ins.json", validateOptIns(optIns));
    return optIns;
  }
  async appendWhatsappAudit(entry) {
    let all = [];
    try { all = this.#readJson("whatsapp-audit.json", []); } catch { all = []; }
    if (!Array.isArray(all)) all = [];
    all.push(entry);
    this.#writeJson("whatsapp-audit.json", all.slice(-500));
    return entry;
  }

  /** Trilha de auditoria de segurança: últimas 500 ações sensíveis. */
  async appendSecurityAudit(entry) {
    let all = [];
    try { all = this.#readJson("security-audit.json", []); } catch { all = []; }
    const next = [...validateSecurityAudit(all), entry].slice(-SECURITY_AUDIT_LIMIT);
    this.#writeJson("security-audit.json", next);
    return entry;
  }
  async loadSecurityAudit(limit = 100) {
    let all = [];
    try { all = this.#readJson("security-audit.json", []); } catch { return []; }
    return validateSecurityAudit(all).slice(-Math.min(Math.max(limit, 1), SECURITY_AUDIT_LIMIT));
  }

  async appendSnapshot(brand, snapshot) {
    let all = {};
    try { all = this.#readJson("snapshots.json", {}); } catch { all = {}; }
    const list = all[brand] || [];
    list.push(snapshot);
    all[brand] = list.slice(-500);
    this.#writeJson("snapshots.json", all);
    return snapshot;
  }

  async latestSnapshot(brand) {
    let all = {};
    try { all = this.#readJson("snapshots.json", {}); } catch { return null; }
    const list = all[brand] || [];
    return list.length ? list[list.length - 1] : null;
  }

  async snapshotHistory(brand, limit = 50) {
    let all = {};
    try { all = this.#readJson("snapshots.json", {}); } catch { return []; }
    const list = all[brand] || [];
    return list.slice(-Math.min(limit, 500));
  }


  /** Conexão OAuth por provedor e empresa (Google etc.), token criptografado. */
  async saveProviderConnection(provider, brand, connection) {
    let all = {};
    try { all = this.#readJson("provider-connections.json", {}); } catch { all = {}; }
    if (!all || typeof all !== "object" || Array.isArray(all)) all = {};
    all[providerKey(provider, brand)] = encryptConnection(this, connection);
    this.#writeJson("provider-connections.json", all);
  }
  async loadProviderConnection(provider, brand) {
    let all = {};
    try { all = this.#readJson("provider-connections.json", {}); } catch { return null; }
    return decryptConnection(this, all?.[providerKey(provider, brand)] || null);
  }
  async clearProviderConnection(provider, brand) {
    let all = {};
    try { all = this.#readJson("provider-connections.json", {}); } catch { all = {}; }
    if (all && typeof all === "object" && !Array.isArray(all)) {
      delete all[providerKey(provider, brand)];
      this.#writeJson("provider-connections.json", all);
    }
  }

  /** Bloqueio de login compartilhado: estado por chave já anonimizada (HMAC). */
  async loginGuardState(id) {
    let all = {};
    try { all = this.#readJson("login-guard.json", {}); } catch { all = {}; }
    return all && typeof all === "object" && !Array.isArray(all) ? all[id] || null : null;
  }
  async loginGuardFailure(id, { limit, windowMs, lockMs }, now = Date.now()) {
    let all = {};
    try { all = this.#readJson("login-guard.json", {}); } catch { all = {}; }
    if (!all || typeof all !== "object" || Array.isArray(all)) all = {};
    for (const [k, v] of Object.entries(all)) if (!v || (v.lockedUntil <= now && now - v.start >= windowMs)) delete all[k];
    let e = all[id];
    if (!e || (now - e.start >= windowMs && e.lockedUntil <= now)) e = { start: now, failures: 0, lockedUntil: 0 };
    e.failures += 1;
    if (e.failures >= limit) e.lockedUntil = now + lockMs;
    all[id] = e;
    this.#writeJson("login-guard.json", all);
    return e;
  }
  async loginGuardClear(id) {
    let all = {};
    try { all = this.#readJson("login-guard.json", {}); } catch { all = {}; }
    if (all && typeof all === "object" && !Array.isArray(all)) { delete all[id]; this.#writeJson("login-guard.json", all); }
  }

  /** Zera só os snapshots da empresa pedida; outras empresas ficam intactas. */
  async clearSnapshots(brand) {
    let all = {};
    try { all = this.#readJson("snapshots.json", {}); } catch { all = {}; }
    if (!all || typeof all !== "object" || Array.isArray(all)) all = {};
    const removed = Array.isArray(all[brand]) ? all[brand].length : 0;
    delete all[brand];
    this.#writeJson("snapshots.json", all);
    return removed;
  }


  async loadExperiments() {
    const list = validateExperiments(this.#readJson("experiments.json", []));
    if (!list) { const e=new Error("store_corrupt:experiments"); e.code="store_corrupt"; throw e; }
    return list;
  }
  async saveExperiments(list) {
    const valid = validateExperiments(list);
    if (!valid) throw new Error("experiments_invalid");
    this.#writeJson("experiments.json", valid);
    return valid;
  }

  async loadBackupMeta() {
    const meta = this.#readJson("backup-meta.json", null);
    return meta && typeof meta === "object" ? meta : null;
  }
  async saveBackupMeta(meta) { this.#writeJson("backup-meta.json", meta); return meta; }

  /** Backup: lê as coleções cruas (tokens já criptografados dentro). */
  async exportCollections() {
    const out = {};
    for (const name of BACKUP_COLLECTIONS) out[name] = this.#readJson(BACKUP_FILES[name], BACKUP_DEFAULTS[name]);
    return out;
  }
  async importCollections(collections) {
    for (const name of BACKUP_COLLECTIONS) {
      if (!(name in collections)) { if (name === "experiments" || name === "security-audit") { collections[name] = []; } else throw new Error(`backup_missing:${name}`); }
      this.#writeJson(BACKUP_FILES[name], collections[name]);
    }
    return BACKUP_COLLECTIONS.length;
  }
}


/**
 * Persistência permanente opcional via Redis REST (Vercel KV/Upstash).
 * Só ativa com URL+token no ambiente; sem isso o Store em arquivo continua.
 * Tokens LinkedIn seguem criptografados AES-256-GCM antes de sair do servidor.
 */
export class KvStore extends Store {
  constructor({ url, token, encryptionKeyB64, fetchImpl = fetch }) {
    super("/tmp/sinal-kv-unused", encryptionKeyB64);
    this.url = String(url || "").replace(/\/$/, "");
    this.token = token || "";
    this.fetchImpl = fetchImpl;
    if (!this.url || !this.token) throw new Error("KV_REST_API_URL/TOKEN não configurados");
  }
  async #command(command) {
    // KV pendurado não pode travar login/contas para sempre nesta instância.
    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`kv_http_${res.status}`);
    const text = await res.text();
    if (text.length > 5_000_000) throw new Error("kv_response_too_large");
    const data = JSON.parse(text);
    if (data.error) throw new Error("kv_error");
    return data.result;
  }
  async #get(key, fallback) {
    const raw = await this.#command(["GET", `sinal:${key}`]);
    if (raw == null) return fallback;
    try { return JSON.parse(raw); } catch {
      const err = new Error(`store_corrupt:${key}`);
      err.code = "store_corrupt";
      throw err;
    }
  }
  async #set(key, value) {
    await this.#command(["SET", `sinal:${key}`, JSON.stringify(value)]);
    return value;
  }
  /**
   * Read-modify-write com CAS (compare-and-swap) via Lua: grava só se o
   * valor no KV ainda for exatamente o que foi lido; se outra instância
   * gravou no meio, relê e reaplica a transformação. Sem isso, duas
   * instâncias serverless apagavam a escrita uma da outra (conta criada,
   * conexão de outra empresa, snapshot). fn precisa ser reaplicável.
   */
  async #mutate(key, fallback, fn, { corruptAsFallback = false } = {}) {
    const script = "local cur=redis.call('GET',KEYS[1]); if ARGV[1]=='1' then if cur then return 0 end elseif cur~=ARGV[2] then return 0 end; redis.call('SET',KEYS[1],ARGV[3]); return 1";
    for (let attempt = 0; attempt < 12; attempt++) {
      const raw = await this.#command(["GET", `sinal:${key}`]);
      let value;
      if (raw == null) value = structuredClone(fallback);
      else {
        try { value = JSON.parse(raw); } catch {
          if (!corruptAsFallback) { const err = new Error(`store_corrupt:${key}`); err.code = "store_corrupt"; throw err; }
          value = structuredClone(fallback);
        }
      }
      const next = fn(value);
      const nextRaw = JSON.stringify(next);
      if (nextRaw === raw) return next;
      const ok = await this.#command(["EVAL", script, 1, `sinal:${key}`, raw == null ? "1" : "0", raw ?? "", nextRaw]);
      if (Number(ok) === 1) return next;
      await new Promise((r) => setTimeout(r, Math.min(5 * (attempt + 1), 50) + Math.random() * 10));
    }
    const err = new Error(`kv_conflict:${key}`); err.code = "kv_conflict"; throw err;
  }
  async mutateAccounts(fn) {
    return this.#mutate("accounts", [], (list) => validateAccountsList(fn(validateAccountsList(list))));
  }
  async mutateWhatsappOptIns(fn) {
    return this.#mutate("whatsapp-opt-ins", [], (list) => validateOptIns(fn(validateOptIns(list))));
  }
  async saveConnection(connection) {
    const { accessToken, refreshToken, ...rest } = connection;
    return this.#set("connection", { ...rest, accessTokenEnc: accessToken ? this.encrypt(accessToken) : null, refreshTokenEnc: refreshToken ? this.encrypt(refreshToken) : null });
  }
  async loadConnection() {
    let raw;
    try { raw = await this.#get("connection", null); } catch { return null; }
    if (!raw) return null;
    const { accessTokenEnc, refreshTokenEnc, ...rest } = raw;
    try {
      return { ...rest, accessToken: accessTokenEnc ? this.decrypt(accessTokenEnc) : null, refreshToken: refreshTokenEnc ? this.decrypt(refreshTokenEnc) : null };
    } catch { return null; }
  }
  async loadAccounts() { return validateAccountsList(await this.#get("accounts", [])); }
  async saveAccounts(accounts) { return this.#set("accounts", accounts); }
  async clearConnection() { return this.#set("connection", null); }
  async loadWhatsappOptIns() { return validateOptIns(await this.#get("whatsapp-opt-ins", [])); }
  async saveWhatsappOptIns(optIns) { return this.#set("whatsapp-opt-ins", validateOptIns(optIns)); }
  async appendWhatsappAudit(entry) {
    await this.#mutate("whatsapp-audit", [], (all) => [...(Array.isArray(all) ? all : []), entry].slice(-500), { corruptAsFallback: true });
    return entry;
  }
  async appendSecurityAudit(entry) {
    await this.#mutate("security-audit", [], (all) => [...validateSecurityAudit(all), entry].slice(-SECURITY_AUDIT_LIMIT), { corruptAsFallback: true });
    return entry;
  }
  async loadSecurityAudit(limit = 100) {
    let all = [];
    try { all = await this.#get("security-audit", []); } catch { return []; }
    return validateSecurityAudit(all).slice(-Math.min(Math.max(limit, 1), SECURITY_AUDIT_LIMIT));
  }
  async appendSnapshot(brand, snapshot) {
    await this.#mutate("snapshots", {}, (all) => {
      const base = all && typeof all === "object" && !Array.isArray(all) ? all : {};
      return { ...base, [brand]: [...(Array.isArray(base[brand]) ? base[brand] : []), snapshot].slice(-500) };
    }, { corruptAsFallback: true });
    return snapshot;
  }
  async latestSnapshot(brand) { let all={}; try { all = await this.#get("snapshots", {}); } catch { return null; } const list = all[brand] || []; return list.length ? list[list.length - 1] : null; }
  async snapshotHistory(brand, limit = 50) { let all={}; try { all = await this.#get("snapshots", {}); } catch { return []; } const list = all[brand] || []; return list.slice(-Math.min(limit, 500)); }

  async saveProviderConnection(provider, brand, connection) {
    const key = providerKey(provider, brand);
    const encrypted = encryptConnection(this, connection);
    await this.#mutate("provider-connections", {}, (all) => ({
      ...(all && typeof all === "object" && !Array.isArray(all) ? all : {}),
      [key]: encrypted,
    }), { corruptAsFallback: true });
  }
  async loadProviderConnection(provider, brand) {
    let all = {};
    try { all = await this.#get("provider-connections", {}); } catch { return null; }
    return decryptConnection(this, all?.[providerKey(provider, brand)] || null);
  }
  async clearProviderConnection(provider, brand) {
    const key = providerKey(provider, brand);
    await this.#mutate("provider-connections", {}, (all) => {
      const base = all && typeof all === "object" && !Array.isArray(all) ? { ...all } : {};
      delete base[key];
      return base;
    }, { corruptAsFallback: true });
  }

  /** Bloqueio de login no KV: atômico via Lua, com expiração; vale entre instâncias. */
  async loginGuardState(id) {
    const raw = await this.#command(["GET", `sinal:login-guard:${id}`]);
    if (raw == null) return null;
    const [start, failures, lockedUntil] = String(raw).split(":").map(Number);
    return Number.isFinite(lockedUntil) ? { start, failures, lockedUntil } : null;
  }
  async loginGuardFailure(id, { limit, windowMs, lockMs }, now = Date.now()) {
    const script = `local raw=redis.call('GET',KEYS[1]); local now=tonumber(ARGV[1]); local limit=tonumber(ARGV[2]); local window=tonumber(ARGV[3]); local lock=tonumber(ARGV[4]); local start=now; local failures=0; local locked=0; if raw then local s,f,l=string.match(raw,'(%d+):(%d+):(%d+)'); if s then start=tonumber(s); failures=tonumber(f); locked=tonumber(l); if now-start>=window and locked<=now then start=now; failures=0; locked=0 end end end; failures=failures+1; if failures>=limit then locked=now+lock end; local ttl=math.max(window, locked-now); redis.call('SET',KEYS[1],start..':'..failures..':'..locked,'PX',ttl); return start..':'..failures..':'..locked`;
    const raw = await this.#command(["EVAL", script, 1, `sinal:login-guard:${id}`, now, limit, windowMs, lockMs]);
    const [start, failures, lockedUntil] = String(raw).split(":").map(Number);
    return { start, failures, lockedUntil };
  }
  async loginGuardClear(id) { await this.#command(["DEL", `sinal:login-guard:${id}`]); }

  async loadExperiments() {
    const list = validateExperiments(await this.#get("experiments", []));
    if (!list) { const e=new Error("store_corrupt:experiments"); e.code="store_corrupt"; throw e; }
    return list;
  }
  async saveExperiments(list) {
    const valid = validateExperiments(list);
    if (!valid) throw new Error("experiments_invalid");
    await this.#set("experiments", valid);
    return valid;
  }
  async loadBackupMeta() {
    const meta = await this.#get("backup-meta", null);
    return meta && typeof meta === "object" ? meta : null;
  }
  async saveBackupMeta(meta) { await this.#set("backup-meta", meta); return meta; }
  async exportCollections() {
    const out = {};
    for (const name of BACKUP_COLLECTIONS) out[name] = await this.#get(name, BACKUP_DEFAULTS[name]);
    return out;
  }
  async importCollections(collections) {
    for (const name of BACKUP_COLLECTIONS) {
      if (!(name in collections)) { if (name === "experiments" || name === "security-audit") { collections[name] = []; } else throw new Error(`backup_missing:${name}`); }
      await this.#set(name, collections[name]);
    }
    return BACKUP_COLLECTIONS.length;
  }

  /** Zera só os snapshots da empresa pedida; outras empresas ficam intactas. */
  async clearSnapshots(brand) {
    let removed = 0;
    await this.#mutate("snapshots", {}, (all) => {
      const base = all && typeof all === "object" && !Array.isArray(all) ? { ...all } : {};
      removed = Array.isArray(base[brand]) ? base[brand].length : 0;
      delete base[brand];
      return base;
    }, { corruptAsFallback: true });
    return removed;
  }
}

export function createStore(config, fetchImpl = fetch) {
  if (config.kv?.url && config.kv?.token) {
    return new KvStore({ url: config.kv.url, token: config.kv.token, encryptionKeyB64: config.tokenEncryptionKey, fetchImpl });
  }
  return new Store(config.dataDir, config.tokenEncryptionKey);
}
