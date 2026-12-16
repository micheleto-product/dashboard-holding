import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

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

/** Rate limit em memória por IP+rota (janela fixa). */
export class RateLimiter {
  constructor({ limit = 60, windowMs = 60_000 } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.hits = new Map();
  }
  check(key, now = Date.now()) {
    const entry = this.hits.get(key);
    if (!entry || now - entry.start >= this.windowMs) {
      this.hits.set(key, { start: now, count: 1 });
      return { ok: true, remaining: this.limit - 1 };
    }
    entry.count += 1;
    if (this.hits.size > 10_000) this.hits.clear();
    return { ok: entry.count <= this.limit, remaining: Math.max(0, this.limit - entry.count) };
  }
}

export function clientIp(req, trustProxy) {
  if (trustProxy) {
    const fwd = req.headers["x-forwarded-for"];
    if (typeof fwd === "string" && fwd) return fwd.split(",")[0].trim();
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
