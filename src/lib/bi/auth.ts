export type CorporateRole =
  | "owner"
  | "ceo"
  | "vp-marketing"
  | "marketing-director"
  | "cfo"
  | "coo"
  | "cto"
  | "cmo"
  | "cro"
  | "channel-manager"
  | "channel-coordinator";

export type AccessLevel = "admin" | "co-admin" | "exporter" | "viewer" | "production";
export const ACCESS_LEVEL_LABELS: Record<AccessLevel, string> = {
  admin: "Administrador",
  "co-admin": "Coadministrador",
  exporter: "Exportação",
  viewer: "Visualizador",
  production: "Produção · só ver números",
};
export const ACCESS_LEVEL_DESCRIPTIONS: Record<AccessLevel, string> = {
  admin: "Administra a holding, cria contas e vê o escopo liberado.",
  "co-admin": "Administra junto, cria contas comuns e não altera o administrador.",
  exporter: "Vê os números do escopo e exporta relatórios. Não mexe nos dados.",
  viewer: "Só visualiza os números do escopo. Não exporta nem mexe.",
  production: "Só vê números do canal/empresa liberados. Não exporta nem mexe em nada.",
};
export const DEFAULT_HOLDING = { id: "micheleto-company", name: "Micheleto Company" };
/** Conta única do Guilherme/Dono. E-mails antigos são só alias de entrada. */
export const PRIMARY_OWNER_EMAIL = "micheleto.ux@outlook.com";
export const OWNER_EMAIL_ALIASES = [
  PRIMARY_OWNER_EMAIL,
  "micheleto.mkt@outlook.com",
  "guilherme@micheleto.company",
] as const;
export const isOwnerEmail = (email: string) =>
  OWNER_EMAIL_ALIASES.includes(email.trim().toLowerCase() as (typeof OWNER_EMAIL_ALIASES)[number]);
export const canonicalAccountEmail = (email: string) =>
  isOwnerEmail(email) ? PRIMARY_OWNER_EMAIL : email.trim().toLowerCase();

export interface CorporateUser {
  id: string;
  name: string;
  email: string;
  role: CorporateRole;
  roleLabel: string;
  /** Holding dona da conta. Toda conta nasce ligada a uma holding. */
  holdingId: string;
  holdingName: string;
  /** Nível de acesso, separado do cargo. */
  accessLevel: AccessLevel;
  active?: boolean;
  /** Empresas visíveis. ["*"] = todas as empresas da holding. */
  brands: string[];
  /** Canais/seções visíveis. ["*"] = tudo. Gestor de canal: só o canal dele. */
  channels: string[];
  mode: "api" | "presentation";
  mfaEnabled?: boolean;
}

export const ROLE_LABELS: Record<CorporateRole, string> = {
  owner: "Dono",
  ceo: "CEO",
  "vp-marketing": "Vice-presidente de Marketing",
  "marketing-director": "Diretor de Marketing",
  cfo: "CFO",
  coo: "COO",
  cto: "CTO",
  cmo: "CMO",
  cro: "CRO",
  "channel-manager": "Gestor de Canal",
  "channel-coordinator": "Coordenador de Canal",
};

export const MEDIA_CHANNELS = ["facebook", "instagram", "linkedin", "tiktok"];
/** Cargos com visão total: dono, CEO, VP e Diretor de Marketing e demais C-Levels. */
export const FULL_ACCESS_ROLES: CorporateRole[] = [
  "owner",
  "ceo",
  "vp-marketing",
  "marketing-director",
  "cfo",
  "coo",
  "cto",
  "cmo",
  "cro",
];

/** Contas individuais de apresentação. Sem senha real: produção usa API. */
export const PRESENTATION_USERS: CorporateUser[] = [
  {
    id: "guilherme-owner",
    name: "Guilherme Micheleto",
    email: PRIMARY_OWNER_EMAIL,
    role: "owner",
    roleLabel: ROLE_LABELS.owner,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "admin",
    mode: "presentation",
  },
  {
    id: "vp-marketing",
    name: "Vice-presidente de Marketing",
    email: "vp.marketing@micheleto.company",
    role: "vp-marketing",
    roleLabel: ROLE_LABELS["vp-marketing"],
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "co-admin",
    mode: "presentation",
  },
  {
    id: "diretor-marketing",
    name: "Diretor de Marketing",
    email: "diretor.marketing@micheleto.company",
    role: "marketing-director",
    roleLabel: ROLE_LABELS["marketing-director"],
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "co-admin",
    mode: "presentation",
  },
  {
    id: "ceo",
    name: "CEO",
    email: "ceo@micheleto.company",
    role: "ceo",
    roleLabel: ROLE_LABELS.ceo,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "co-admin",
    mode: "presentation",
  },
  {
    id: "cfo",
    name: "CFO",
    email: "cfo@micheleto.company",
    role: "cfo",
    roleLabel: ROLE_LABELS.cfo,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "coo",
    name: "COO",
    email: "coo@micheleto.company",
    role: "coo",
    roleLabel: ROLE_LABELS.coo,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "cto",
    name: "CTO",
    email: "cto@micheleto.company",
    role: "cto",
    roleLabel: ROLE_LABELS.cto,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "cmo",
    name: "CMO",
    email: "cmo@micheleto.company",
    role: "cmo",
    roleLabel: ROLE_LABELS.cmo,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "cro",
    name: "CRO",
    email: "cro@micheleto.company",
    role: "cro",
    roleLabel: ROLE_LABELS.cro,
    brands: ["*"],
    channels: ["*"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "gestor-midias",
    name: "Gestor de Mídias",
    email: "gestor.midias@micheleto.company",
    role: "channel-manager",
    roleLabel: "Gestor de Mídias",
    brands: ["*"],
    channels: MEDIA_CHANNELS,
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "coordenador-seo",
    name: "Coordenador de Site & SEO",
    email: "coordenador.seo@micheleto.company",
    role: "channel-coordinator",
    roleLabel: "Coordenador de Site & SEO",
    brands: ["*"],
    channels: ["site-seo"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "gestor-trafego",
    name: "Gestor de Tráfego Pago",
    email: "gestor.trafego@micheleto.company",
    role: "channel-manager",
    roleLabel: "Gestor de Tráfego Pago",
    brands: ["*"],
    channels: ["meta-ads"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "gestor-revops",
    name: "Gestor de RevOps",
    email: "gestor.revops@micheleto.company",
    role: "channel-manager",
    roleLabel: "Gestor de RevOps",
    brands: ["*"],
    channels: ["revops"],
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "viewer",
    mode: "presentation",
  },
  {
    id: "producao-midias",
    name: "Produção de Mídias",
    email: "producao.midias@micheleto.company",
    role: "channel-coordinator",
    roleLabel: "Produção de Mídias",
    brands: ["*"],
    channels: MEDIA_CHANNELS,
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "production",
    mode: "presentation",
  },
  {
    id: "exportacao-midias",
    name: "Exportação de Mídias",
    email: "exportacao.midias@micheleto.company",
    role: "channel-manager",
    roleLabel: "Gestor de Mídias",
    brands: ["*"],
    channels: MEDIA_CHANNELS,
    holdingId: DEFAULT_HOLDING.id,
    holdingName: DEFAULT_HOLDING.name,
    accessLevel: "exporter",
    mode: "presentation",
  },
];

export function normalizeUser(user: CorporateUser): CorporateUser {
  const owner = isOwnerEmail(user.email);
  const role = owner ? "owner" : user.role;
  const accessLevel: AccessLevel = owner
    ? "admin"
    : (user.accessLevel ??
      (role === "owner"
        ? "admin"
        : ["ceo", "vp-marketing", "marketing-director"].includes(role)
          ? "co-admin"
          : "viewer"));
  return {
    ...user,
    ...(owner
      ? {
          id: "guilherme-owner",
          name: "Guilherme Micheleto",
          email: PRIMARY_OWNER_EMAIL,
          role,
          roleLabel: ROLE_LABELS.owner,
          holdingId: DEFAULT_HOLDING.id,
          holdingName: DEFAULT_HOLDING.name,
          brands: ["*"],
          channels: ["*"],
        }
      : { email: user.email.trim().toLowerCase() }),
    holdingId: owner ? DEFAULT_HOLDING.id : user.holdingId || DEFAULT_HOLDING.id,
    holdingName: owner ? DEFAULT_HOLDING.name : user.holdingName || DEFAULT_HOLDING.name,
    accessLevel,
    active: user.active !== false,
    // Fail-closed: sem escopo explícito, só cargo de visão total enxerga tudo.
    // Gestor de canal sem canais liberados não vê nada, nunca tudo por padrão.
    brands: owner ? ["*"] : user.brands?.length ? user.brands : FULL_ACCESS_ROLES.includes(role) ? ["*"] : [],
    channels: owner
      ? ["*"]
      : user.channels?.length
        ? user.channels
        : FULL_ACCESS_ROLES.includes(role)
          ? ["*"]
          : [],
  };
}
/** Uma conta por pessoa/holding; alias antigo do Dono nunca vira segunda conta. */
export function dedupeAccounts(users: CorporateUser[]): CorporateUser[] {
  const byKey = new Map<string, { user: CorporateUser; score: number }>();
  users.forEach((raw, index) => {
    const user = normalizeUser(raw);
    const key = `${user.holdingId}:${user.email}`;
    const score =
      (raw.email.trim().toLowerCase() === PRIMARY_OWNER_EMAIL ? 100 : 0) +
      (raw.mode === "api" ? 20 : 0) +
      (user.active !== false ? 10 : 0) +
      index / 1000;
    const current = byKey.get(key);
    if (!current || score > current.score) byKey.set(key, { user, score });
  });
  return [...byKey.values()].map(({ user }) => user);
}
export function hasFullAccess(user: CorporateUser | null): boolean {
  return (
    Boolean(user) &&
    user!.active !== false &&
    (FULL_ACCESS_ROLES.includes(user!.role) || user!.channels?.includes("*"))
  );
}
/** Resumo da holding soma todos os canais: só visão total. Gestor de canal
 * vê o escopo dele, nunca o consolidado por URL direta. */
export const canViewHoldingSummary = (user: CorporateUser | null) => hasFullAccess(user);
export const canManageAccounts = (user: CorporateUser | null) =>
  Boolean(user) &&
  user!.active !== false &&
  ["admin", "co-admin"].includes(normalizeUser(user!).accessLevel);
export const canExport = (user: CorporateUser | null) =>
  Boolean(user) &&
  user!.active !== false &&
  ["admin", "co-admin", "exporter"].includes(normalizeUser(user!).accessLevel);
export const canEditData = (user: CorporateUser | null) => canManageAccounts(user);
export const canUseReports = (user: CorporateUser | null) =>
  Boolean(user) && normalizeUser(user!).accessLevel !== "production";
export const canUseAssistant = (user: CorporateUser | null) =>
  Boolean(user) && normalizeUser(user!).accessLevel !== "production";
export function canCreateAccessLevel(actor: CorporateUser | null, level: AccessLevel): boolean {
  if (!canManageAccounts(actor)) return false;
  if (normalizeUser(actor!).accessLevel === "admin") return true;
  return !["admin", "co-admin"].includes(level);
}
/** Gestor/coordenador de canal vê só o canal dele, nas empresas liberadas. */
export function canViewSection(user: CorporateUser | null, sectionId: string): boolean {
  if (!user || user.active === false) return false;
  if (hasFullAccess(user)) return true;
  if (user.channels?.includes("midias") && MEDIA_CHANNELS.includes(sectionId)) return true;
  return user.channels?.includes(sectionId) ?? false;
}
export function permissionLabel(user: CorporateUser): string {
  const u = normalizeUser(user);
  const scope =
    hasFullAccess(u) && u.brands.includes("*")
      ? "Visão total"
      : `${u.channels.includes("*") ? "Todos os canais" : `Só ${u.channels.join(", ")}`} · ${u.brands.includes("*") ? "todas as empresas" : `empresas: ${u.brands.join(", ")}`}`;
  return `${ACCESS_LEVEL_LABELS[u.accessLevel]} · ${scope}`;
}
export function canViewBrand(user: CorporateUser | null, brand: string): boolean {
  return (
    Boolean(user) &&
    user!.active !== false &&
    (user!.brands.includes("*") || user!.brands.includes(brand))
  );
}
/** Mapeia seção do painel para canal da taxonomia de Growth (relatórios). */
export const SECTION_TO_GROWTH_CHANNEL: Record<string, string> = {
  facebook: "sociais",
  instagram: "sociais",
  linkedin: "sociais",
  tiktok: "sociais",
  "site-seo": "seo",
  "meta-ads": "paga",
  email: "email",
  "email-marketing": "email",
  eventos: "eventos",
  pr: "pr",
  endomarketing: "endomarketing",
  parcerias: "parcerias",
  revops: "revops",
};
export function canViewGrowthChannel(user: CorporateUser | null, channelId: string): boolean {
  if (!user || user.active === false) return false;
  if (hasFullAccess(user)) return true;
  return user.channels.some(
    (c) =>
      c === channelId ||
      SECTION_TO_GROWTH_CHANNEL[c] === channelId ||
      (c === "midias" && channelId === "sociais"),
  );
}
export interface AccountInput {
  name: string;
  email: string;
  role: CorporateRole;
  accessLevel: AccessLevel;
  brands: string[];
  channels: string[];
}
export function validateAccountInput(
  input: AccountInput,
  existing: CorporateUser[],
  actor: CorporateUser,
): string | null {
  if (!canManageAccounts(actor)) return "Só administrador ou coadministrador cria contas.";
  if (!canCreateAccessLevel(actor, input.accessLevel))
    return "Coadministrador não cria administrador nem coadministrador.";
  if (input.name.trim().length < 2) return "Informe o nome da pessoa.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return "Informe um e-mail válido.";
  if (
    existing.some(
      (u) =>
        u.holdingId === actor.holdingId &&
        canonicalAccountEmail(u.email) === canonicalAccountEmail(input.email),
    )
  )
    return "Já existe conta com este e-mail nesta holding.";
  if (!input.brands.length) return "Escolha pelo menos uma empresa ou todas.";
  if (!input.channels.length) return "Escolha pelo menos um canal ou todos.";
  return null;
}
export function buildAccount(
  input: AccountInput,
  actor: CorporateUser,
  id = `conta-${Date.now()}`,
): CorporateUser {
  return normalizeUser({
    id,
    name: input.name.trim(),
    email: canonicalAccountEmail(input.email),
    role: input.role,
    roleLabel: ROLE_LABELS[input.role],
    holdingId: actor.holdingId,
    holdingName: actor.holdingName,
    accessLevel: input.accessLevel,
    active: true,
    brands: input.brands,
    channels: input.channels,
    mode: actor.mode,
  });
}
export const ACCOUNTS_KEY = "sinal-corporate-accounts";
export function parseAccounts(raw: string | null): CorporateUser[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list)
      ? dedupeAccounts(
          list
            .filter((u) => u?.id && u?.email && u?.role)
            .map((u) => normalizeUser({ ...u, mode: "presentation" })),
        )
      : [];
  } catch {
    return [];
  }
}

export interface StoredSession {
  user: CorporateUser;
  expiresAt: number;
}
export const SESSION_KEY = "sinal-corporate-session";
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export function parseSession(raw: string | null, now = Date.now()): CorporateUser | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as StoredSession;
    if (!data.user?.id || !data.user?.role || data.expiresAt <= now) return null;
    return normalizeUser(data.user);
  } catch {
    return null;
  }
}

/**
 * Base da API do Sinal. Prioridade: VITE_SINAL_API_URL explícita; na Vercel
 * (sinal-tawny.vercel.app) a API serverless vive na mesma origem em /api;
 * no GitHub Pages não há back-end, então fica undefined e o acesso de
 * apresentação continua valendo, sem fingir login real.
 */
export function resolveApiUrl(envUrl: string | undefined, hostname: string | undefined): string | undefined {
  const explicit = envUrl?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  if (hostname && (hostname === "sinal-tawny.vercel.app" || hostname.endsWith(".vercel.app"))) return "/api";
  return undefined;
}
