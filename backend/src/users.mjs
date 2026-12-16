import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { safeEqual } from "./security.mjs";

export const CORPORATE_ROLES = {
  owner: "Dono", ceo: "CEO", "vp-marketing": "Vice-presidente de Marketing",
  "marketing-director": "Diretor de Marketing", cfo: "CFO", coo: "COO",
  cto: "CTO", cmo: "CMO", cro: "CRO",
  "channel-manager": "Gestor de Canal", "channel-coordinator": "Coordenador de Canal",
};

/** Hash de senha com scrypt + salt. Formato: scrypt$salt$hash (base64url). */
export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(String(password), salt, 64);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  try {
    const expected = Buffer.from(parts[2], "base64url");
    const actual = scryptSync(String(password), Buffer.from(parts[1], "base64url"), expected.length);
    return timingSafeEqual(actual, expected);
  } catch { return false; }
}

/** Usuários só via ambiente: CORPORATE_USERS_JSON, nunca senha no código. */
export function parseCorporateUsers(raw) {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((u) => u?.id && u?.name && u?.email && u?.passwordHash && CORPORATE_ROLES[u.role])
      .map((u) => ({
        id: String(u.id), name: String(u.name), email: String(u.email).toLowerCase(),
        role: u.role, roleLabel: CORPORATE_ROLES[u.role],
        brands: Array.isArray(u.brands) && u.brands.length ? u.brands.map(String) : ["*"],
        channels: Array.isArray(u.channels) && u.channels.length ? u.channels.map(String) : ["*"],
        passwordHash: String(u.passwordHash),
      }));
  } catch { return []; }
}

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, roleLabel: u.roleLabel, brands: u.brands, channels: u.channels });

export function authenticateCorporateUser(users, email, password) {
  const user = users.find((u) => safeEqual(u.email, String(email || "").toLowerCase().trim()));
  // Verifica mesmo sem usuário para não vazar quem existe pelo tempo de resposta.
  const ok = verifyPassword(password || "", user?.passwordHash || DUMMY_HASH);
  return user && ok ? user : null;
}
const DUMMY_HASH = hashPassword(randomBytes(24).toString("base64url"));

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
export function createSessionToken(user, secret, ttlMs = 8 * 60 * 60 * 1000, now = Date.now()) {
  const payload = b64({ sub: user.id, role: user.role, exp: now + ttlMs });
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
export function verifySessionToken(token, secret, users, now = Date.now()) {
  if (!token || !secret) return null;
  const [payload, sig] = String(token).split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (data.exp <= now) return null;
    return users.find((u) => u.id === data.sub) || null;
  } catch { return null; }
}
export function sessionCookie(token, maxAgeSeconds = 8 * 60 * 60) {
  return `sinal_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}
export const clearSessionCookie = "sinal_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
export function cookieValue(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

/** Diretor de Marketing, CEO, dono e C-Levels veem tudo; gestor de canal só o canal dele. */
export const FULL_ACCESS_ROLES = ["owner","ceo","vp-marketing","marketing-director","cfo","coo","cto","cmo","cro"];
export function canViewChannel(user, sectionId) {
  if (!user) return false;
  if (FULL_ACCESS_ROLES.includes(user.role) || user.channels?.includes("*")) return true;
  return user.channels?.includes(sectionId) ?? false;
}
