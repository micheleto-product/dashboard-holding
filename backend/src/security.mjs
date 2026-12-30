import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Comparação em tempo constante (via hash, aceita tamanhos diferentes). */
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export const randomState = () => randomBytes(32).toString("base64url");

/**
 * Autenticação por chave de API (header x-api-key ou Authorization: Bearer).
 * Papéis: admin (todas as empresas) e viewer (só as empresas da chave).
 * Sem ADMIN_API_KEY configurada, nada autentica: fail-closed.
 */
export function authenticate(req, config) {
  const header =
    req.headers["x-api-key"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const key = Array.isArray(header) ? header[0] : header;
  if (!key) return null;
  if (config.adminApiKey && safeEqual(key, config.adminApiKey)) {
    return { role: "admin", brands: ["*"] };
  }
  for (const viewer of config.viewerKeys) {
    if (safeEqual(key, viewer.key)) {
      return { role: "viewer", brands: viewer.brands };
    }
  }
  return null;
}

export function canAccessBrand(auth, brand) {
  return Boolean(auth) && (auth.brands.includes("*") || auth.brands.includes(brand));
}

/** Rate limit em memória por IP+rota (janela fixa), mapa limitado.
 * Nunca limpa tudo: atacante não zera o próprio bloqueio criando chaves.
 * Cheio, expulsa a entrada mais antiga; chave existente mantém o contador. */
export class RateLimiter {
  constructor({ limit = 60, windowMs = 60_000, maxKeys = 10_000 } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.hits = new Map();
  }
  check(key, now = Date.now()) {
    const entry = this.hits.get(key);
    if (!entry || now - entry.start >= this.windowMs) {
      if (!entry && this.hits.size >= this.maxKeys) {
        // Expulsa expiradas primeiro; se nada expirou, a mais antiga sai,
        // mas quem já está bloqueado continua no mapa até expirar a janela
        // dele ser a mais antiga de todas.
        for (const [k, v] of this.hits) if (now - v.start >= this.windowMs) this.hits.delete(k);
        if (this.hits.size >= this.maxKeys) this.hits.delete(this.hits.keys().next().value);
      }
      this.hits.set(key, { start: now, count: 1 });
      return { ok: true, remaining: this.limit - 1 };
    }
    entry.count += 1;
    return { ok: entry.count <= this.limit, remaining: Math.max(0, this.limit - entry.count) };
  }
}

const IP_RE = /^[0-9a-fA-F:.]{3,45}$/;
export function clientIp(req, trustProxy) {
  if (trustProxy) {
    // Atrás de um proxy confiável, x-real-ip é o cliente observado pelo
    // proxy. Em x-forwarded-for o primeiro item pode ser forjado pelo
    // cliente quando o proxy anexa o IP real ao fim da cadeia: usa o
    // último item válido, nunca o primeiro.
    const real = String(req.headers["x-real-ip"] || "").trim();
    if (IP_RE.test(real)) return real;
    const fwd = req.headers["x-forwarded-for"];
    if (typeof fwd === "string" && fwd) {
      const parts = fwd.split(",").map((p) => p.trim()).filter((p) => IP_RE.test(p));
      if (parts.length) return parts[parts.length - 1];
    }
  }
  return req.socket?.remoteAddress || "unknown";
}

export const SECURITY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

/** Remove segredos de qualquer texto antes de logar. */
export function redact(text) {
  return String(text)
    .replace(/(access_token|refresh_token|client_secret|code|api[_-]?key|authorization)["'=:\s]+[^\s"',}]+/gi, "$1=[redigido]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [redigido]");
}

export function log(level, message, meta = {}) {
  const safeMeta = Object.fromEntries(
    Object.entries(meta).map(([k, v]) => [k, redact(v)]),
  );
  console.log(JSON.stringify({ ts: new Date().toISOString(), level, message: redact(message), ...safeMeta }));
}

/**
 * State OAuth assinado (stateless): funciona em serverless, onde o callback
 * pode cair em outra instância sem memória compartilhada. Formato
 * expiracao.nonce.assinatura, validade curta, segredo só do ambiente.
 * O código do LinkedIn é de uso único, o que limita replay dentro da janela.
 */
export function signedState(secret, ttlMs = 10 * 60_000, now = Date.now(), claims = {}) {
  // Claims vinculam o retorno a quem clicou em Conectar (usuário, holding e
  // empresa): outra sessão não consegue concluir a conexão no lugar dela.
  const bound = Buffer.from(JSON.stringify(claims || {})).toString("base64url");
  const payload = `${now + ttlMs}.${randomBytes(24).toString("base64url")}.${bound}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
export function parseSignedState(state, secret, now = Date.now()) {
  if (!state || !secret) return null;
  const parts = String(state).split(".");
  if (parts.length !== 3 && parts.length !== 4) return null;
  const sig = parts[parts.length - 1];
  const payload = parts.slice(0, -1).join(".");
  const [exp, nonce] = parts;
  if (!/^\d+$/.test(exp) || Number(exp) <= now || nonce.length < 16) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  if (parts.length === 3) return {};
  try {
    const claims = JSON.parse(Buffer.from(parts[2], "base64url").toString("utf8"));
    return claims && typeof claims === "object" && !Array.isArray(claims) ? claims : null;
  } catch { return null; }
}
export function verifySignedState(state, secret, now = Date.now()) {
  return parseSignedState(state, secret, now) !== null;
}

/**
 * Bloqueio progressivo de login por conta+IP (e teto por conta contra
 * ataque distribuído). Falha não revela se a conta existe: a chave usa o
 * e-mail normalizado informado, exista ou não. Sucesso limpa o par conta+IP.
 * Memória limitada; entre instâncias serverless o rate limit por IP e o
 * hash scrypt seguem como camadas, e o fechamento completo pede contador
 * no KV (registrado no roadmap, sem fingir que já existe).
 */
export class LoginGuard {
  constructor({ pairLimit = 5, accountLimit = 20, lockMs = 15 * 60_000, windowMs = 15 * 60_000, maxKeys = 10_000 } = {}) {
    this.pairLimit = pairLimit; this.accountLimit = accountLimit;
    this.lockMs = lockMs; this.windowMs = windowMs; this.maxKeys = maxKeys;
    this.entries = new Map();
  }
  #entry(key, now) {
    let e = this.entries.get(key);
    if (!e || (now - e.start >= this.windowMs && e.lockedUntil <= now)) {
      if (!e && this.entries.size >= this.maxKeys) {
        for (const [k, v] of this.entries) if (v.lockedUntil <= now && now - v.start >= this.windowMs) this.entries.delete(k);
        if (this.entries.size >= this.maxKeys) this.entries.delete(this.entries.keys().next().value);
      }
      e = { start: now, failures: 0, lockedUntil: 0 };
      this.entries.set(key, e);
    }
    return e;
  }
  check(email, ip, now = Date.now()) {
    const key = String(email || "").trim().toLowerCase();
    const pair = this.entries.get(`pair:${key}:${ip}`);
    const account = this.entries.get(`account:${key}`);
    const lockedUntil = Math.max(pair?.lockedUntil || 0, account?.lockedUntil || 0);
    return lockedUntil > now
      ? { ok: false, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) }
      : { ok: true, retryAfterSeconds: 0 };
  }
  recordFailure(email, ip, now = Date.now()) {
    const key = String(email || "").trim().toLowerCase();
    const pair = this.#entry(`pair:${key}:${ip}`, now);
    const account = this.#entry(`account:${key}`, now);
    pair.failures += 1; account.failures += 1;
    if (pair.failures >= this.pairLimit) pair.lockedUntil = now + this.lockMs;
    if (account.failures >= this.accountLimit) account.lockedUntil = now + this.lockMs;
    return this.check(email, ip, now);
  }
  recordSuccess(email, ip) {
    const key = String(email || "").trim().toLowerCase();
    this.entries.delete(`pair:${key}:${ip}`);
  }
}

/** MFA por aplicativo autenticador (TOTP RFC 6238, sem custo). Segredo
 * base32 de 160 bits; código de 6 dígitos a cada 30s, janela ±1 passo.
 * Comparação em tempo constante; código fora da janela nunca entra. */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(buf) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) { value = (value << 8) | byte; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(text) {
  const clean = String(text || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0; const out = [];
  for (const ch of clean) { value = (value << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
export const generateTotpSecret = () => base32Encode(randomBytes(20));
export function totpCode(secret, now = Date.now(), stepSeconds = 30) {
  const counter = Math.floor(now / 1000 / stepSeconds);
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const offset = digest[digest.length - 1] & 15;
  const binary = ((digest[offset] & 127) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(binary % 1_000_000).padStart(6, "0");
}
/** Passo TOTP que casa com o código, ou null. Guardar o último passo usado
 * impede replay do mesmo código dentro da janela de ±30s. */
export function totpStep(secret, code, now = Date.now()) {
  const given = String(code || "").replace(/\s/g, "");
  if (!secret || !/^\d{6}$/.test(given)) return null;
  for (const delta of [-30_000, 0, 30_000]) {
    if (safeEqual(given, totpCode(secret, now + delta))) {
      return Math.floor((now + delta) / 1000 / 30);
    }
  }
  return null;
}
export function verifyTotp(secret, code, now = Date.now()) {
  return totpStep(secret, code, now) !== null;
}
export const hashRecoveryCode = (code) => createHash("sha256").update(String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
export function generateRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () => {
    const raw = randomBytes(5).toString("hex").toUpperCase();
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}
