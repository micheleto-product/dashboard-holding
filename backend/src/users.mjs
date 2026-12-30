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
  const value = String(password || "");
  // Teto de entrada e de shape do hash: hash adulterado com salt/hash
  // gigantes não vira negação de serviço via scrypt.
  if (value.length > 1024) return false;
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  try {
    const salt = Buffer.from(parts[1], "base64url");
    const expected = Buffer.from(parts[2], "base64url");
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = scryptSync(value, salt, expected.length);
    return timingSafeEqual(actual, expected);
  } catch { return false; }
}

const COMMON_PASSWORDS = new Set([
  "123456789012","123456789123","senha123456","password1234","qwerty123456",
  "123123123123","111111111111","000000000000","abc123456789","mudar123456",
  "sinal1234567","micheleto123","empresa12345","admin1234567","letmein12345",
]);
/** Política de senha: 12+ caracteres, fora da lista comum, sem repetir o
 * e-mail/nome da conta e sem sequência de um caractere só. Retorna código
 * de erro ou null. Não exige símbolo: frase longa continua bem-vinda. */
export function validatePassword(password, { email = "", name = "" } = {}) {
  const value = String(password || "");
  if (value.length < 12) return "password_too_short";
  if (value.length > 256) return "password_too_long";
  const lower = value.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return "password_too_common";
  if (/^(.)\1+$/.test(value)) return "password_too_common";
  const local = String(email).split("@")[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return "password_contains_email";
  const firstName = String(name).trim().toLowerCase().split(/\s+/)[0];
  if (firstName && firstName.length >= 5 && lower.includes(firstName)) return "password_contains_name";
  return null;
}

export const ACCESS_LEVELS = {
  admin: "Administrador", "co-admin": "Coadministrador", exporter: "Exportação",
  viewer: "Visualizador", production: "Produção · só ver números",
};
/** Conta única do Guilherme/Dono. E-mails antigos são só alias de entrada. */
export const PRIMARY_OWNER_EMAIL = "micheleto.ux@outlook.com";
export const OWNER_EMAIL_ALIASES = [PRIMARY_OWNER_EMAIL, "micheleto.mkt@outlook.com", "guilherme@micheleto.company"];
export const isOwnerEmail = (email) => OWNER_EMAIL_ALIASES.includes(String(email || "").trim().toLowerCase());
export const canonicalAccountEmail = (email) => isOwnerEmail(email) ? PRIMARY_OWNER_EMAIL : String(email || "").trim().toLowerCase();
export const KNOWN_CHANNELS = ["*","midias","revops","site-seo","meta-ads","facebook","instagram","linkedin","tiktok","eventos","pr","endomarketing","parcerias","email"];
export function defaultAccessLevel(role) {
  if (role === "owner") return "admin";
  if (["ceo","vp-marketing","marketing-director"].includes(role)) return "co-admin";
  return "viewer";
}
export function normalizeCorporateUser(u) {
  const owner = isOwnerEmail(u.email);
  const role = owner ? "owner" : u.role;
  return {
    ...u,
    ...(owner ? {
      id: "guilherme-owner", name: "Guilherme Micheleto", email: PRIMARY_OWNER_EMAIL,
      role, roleLabel: CORPORATE_ROLES.owner,
      holdingId: "micheleto-company", holdingName: "Micheleto Company",
      brands: ["*"], channels: ["*"],
    } : { email: String(u.email || "").trim().toLowerCase() }),
    holdingId: owner ? "micheleto-company" : String(u.holdingId || "micheleto-company"),
    holdingName: owner ? "Micheleto Company" : String(u.holdingName || "Micheleto Company"),
    accessLevel: owner ? "admin" : Object.hasOwn(ACCESS_LEVELS, u.accessLevel) ? u.accessLevel : defaultAccessLevel(role),
    active: u.active !== false,
    sessionVersion: Number.isSafeInteger(u.sessionVersion) && u.sessionVersion > 0 ? u.sessionVersion : 1,
    // Fail-closed: sem escopo explícito, só visão total (dono/CEO/diretor/C-Level)
    // recebe "*"; gestor de canal sem canais não enxerga nada.
    brands: owner ? ["*"] : Array.isArray(u.brands) && u.brands.length ? u.brands.map(String) : FULL_ACCESS_ROLES.includes(role) ? ["*"] : [],
    channels: owner ? ["*"] : Array.isArray(u.channels) && u.channels.length ? u.channels.map(String) : FULL_ACCESS_ROLES.includes(role) ? ["*"] : [],
  };
}
/** Uma conta por pessoa/holding; alias antigo do Dono nunca vira segunda conta. */
export function dedupeCorporateUsers(users) {
  const byKey = new Map();
  users.forEach((raw, index) => {
    const user = normalizeCorporateUser(raw);
    const key = `${user.holdingId}:${user.email}`;
    // Sem bônus por ativo: cópia desativada posterior precisa vencer a ativa
    // anterior, senão desativar não funciona. Ordem de entrada decide empate:
    // quem chama coloca a fonte mais nova por último (store depois do ambiente).
    const score = (String(raw.email || "").trim().toLowerCase() === PRIMARY_OWNER_EMAIL ? 100 : 0)
      + index / 1000;
    const current = byKey.get(key);
    if (!current || score > current.score) byKey.set(key, { user, score });
  });
  return [...byKey.values()].map(({ user }) => user);
}
export const canManageAccounts = (u) => Boolean(u) && u.active !== false && ["admin","co-admin"].includes(normalizeCorporateUser(u).accessLevel);
export const canExport = (u) => Boolean(u) && u.active !== false && ["admin","co-admin","exporter"].includes(normalizeCorporateUser(u).accessLevel);
export const canEditData = (u) => canManageAccounts(u);
export function canCreateAccessLevel(actor, level) {
  if (!canManageAccounts(actor)) return false;
  if (normalizeCorporateUser(actor).accessLevel === "admin") return Object.hasOwn(ACCESS_LEVELS, level);
  return ["exporter","viewer","production"].includes(level);
}

/** Usuários só via ambiente: CORPORATE_USERS_JSON, nunca senha no código. */
export function parseCorporateUsers(raw) {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return dedupeCorporateUsers(list.filter((u) => u?.id && u?.name && u?.email && u?.passwordHash && Object.hasOwn(CORPORATE_ROLES, u.role))
      .map((u) => normalizeCorporateUser({
        id: String(u.id), name: String(u.name), email: String(u.email).toLowerCase(),
        role: u.role, roleLabel: CORPORATE_ROLES[u.role],
        holdingId: u.holdingId, holdingName: u.holdingName, accessLevel: u.accessLevel, active: u.active,
        brands: u.brands, channels: u.channels, sessionVersion: u.sessionVersion,
        passwordHash: String(u.passwordHash),
      })));
  } catch { return []; }
}

export const publicUser = (u) => { const n = normalizeCorporateUser(u); return { id: n.id, name: n.name, email: n.email, role: n.role, roleLabel: n.roleLabel || CORPORATE_ROLES[n.role], holdingId: n.holdingId, holdingName: n.holdingName, accessLevel: n.accessLevel, active: n.active, mfaEnabled: n.mfaEnabled === true, brands: n.brands, channels: n.channels }; };

export function authenticateCorporateUser(users, email, password) {
  const user = dedupeCorporateUsers(users).find((u) => safeEqual(u.email, canonicalAccountEmail(email)));
  // Verifica mesmo sem usuário para não vazar quem existe pelo tempo de resposta.
  const ok = verifyPassword(password || "", user?.passwordHash || DUMMY_HASH);
  return user && ok && user.active !== false ? normalizeCorporateUser(user) : null;
}
const DUMMY_HASH = hashPassword(randomBytes(24).toString("base64url"));

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
export function createSessionToken(user, secret, ttlMs = 8 * 60 * 60 * 1000, now = Date.now()) {
  const payload = b64({ sub: user.id, role: user.role, sv: normalizeCorporateUser(user).sessionVersion, iat: now, exp: now + ttlMs });
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
export function verifySessionToken(token, secret, users, now = Date.now()) {
  if (!token || !secret) return null;
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.sub !== "string" || !Number.isFinite(data.exp) || data.exp <= now) return null;
    if (Number.isFinite(data.iat) && data.iat > now + 60_000) return null;
    const user = dedupeCorporateUsers(users).find((u) => u.id === data.sub);
    // Revogação: subir sessionVersion da conta invalida toda sessão antiga
    // na hora, mesmo com assinatura e validade corretas. Token sem sv
    // (formato anterior) só vale para conta ainda na versão 1.
    const tokenVersion = Number.isSafeInteger(data.sv) ? data.sv : 1;
    return user && user.active !== false && tokenVersion === user.sessionVersion ? user : null;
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
  if (!user || user.active === false) return false;
  if (FULL_ACCESS_ROLES.includes(user.role) || user.channels?.includes("*")) return true;
  if (user.channels?.includes("midias") && ["facebook","instagram","linkedin","tiktok"].includes(sectionId)) return true;
  return user.channels?.includes(sectionId) ?? false;
}

const slugify = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export function validateAccountInput(input, { actor = null, existing = [], knownBrands = [], allowOwnerEmail = false } = {}) {
  const email = String(input?.email || "").trim().toLowerCase();
  if (String(input?.name || "").trim().length < 2) return "name_required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "email_invalid";
  if (!Object.hasOwn(CORPORATE_ROLES, input?.role)) return "role_invalid";
  if (!Object.hasOwn(ACCESS_LEVELS, input?.accessLevel)) return "access_level_invalid";
  if (actor && !canCreateAccessLevel(actor, input.accessLevel)) return "forbidden_access_level";
  if (actor) {
    const a = normalizeCorporateUser(actor);
    // Dono só nasce no bootstrap/ambiente: conta comum nunca usa alias do Dono,
    // senão a normalização a promoveria a Dono/admin com visão total.
    if (!allowOwnerEmail && isOwnerEmail(email)) return "owner_email_reserved";
    // Quem não é admin não concede cargo de visão total nem escopo além do seu.
    if (a.accessLevel !== "admin") {
      if (FULL_ACCESS_ROLES.includes(input.role)) return "forbidden_role";
      const brandsIn = Array.isArray(input.brands) ? input.brands.map(String) : [];
      const channelsIn = Array.isArray(input.channels) ? input.channels.map(String) : [];
      if (!a.brands.includes("*") && brandsIn.some((b) => b === "*" || !a.brands.includes(b))) return "forbidden_scope";
      if (!a.channels.includes("*") && channelsIn.some((c) => c === "*" || !(a.channels.includes(c) || (a.channels.includes("midias") && ["facebook","instagram","linkedin","tiktok"].includes(c))))) return "forbidden_scope";
    }
  }
  const brands = Array.isArray(input.brands) ? input.brands.map(String) : [];
  const channels = Array.isArray(input.channels) ? input.channels.map(String) : [];
  if (!brands.length || brands.some((b) => b !== "*" && knownBrands.length && !knownBrands.includes(b))) return "brands_invalid";
  if (!channels.length || channels.some((c) => !KNOWN_CHANNELS.includes(c))) return "channels_invalid";
  const holdingId = actor ? normalizeCorporateUser(actor).holdingId : slugify(input.holdingName);
  if (existing.some((u) => normalizeCorporateUser(u).holdingId === holdingId && canonicalAccountEmail(u.email) === canonicalAccountEmail(email))) return "email_already_exists";
  return null;
}
export function buildCorporateAccount(input, { actor = null, holdingName = null } = {}) {
  const holding = actor ? normalizeCorporateUser(actor) : null;
  const name = String(holdingName || input.holdingName || holding?.holdingName || "Micheleto Company").trim();
  return normalizeCorporateUser({
    id: `conta-${randomBytes(9).toString("base64url")}`,
    name: String(input.name).trim(),
    email: canonicalAccountEmail(input.email),
    role: input.role, roleLabel: CORPORATE_ROLES[input.role],
    holdingId: holding?.holdingId || slugify(name) || "holding",
    holdingName: holding?.holdingName || name,
    accessLevel: input.accessLevel, active: true,
    brands: input.brands, channels: input.channels,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
    createdBy: actor?.id || "bootstrap",
  });
}
