export type CorporateRole =
  | "owner" | "ceo" | "vp-marketing" | "marketing-director"
  | "cfo" | "coo" | "cto" | "cmo" | "cro"
  | "channel-manager" | "channel-coordinator";

export interface CorporateUser {
  id: string;
  name: string;
  email: string;
  role: CorporateRole;
  roleLabel: string;
  /** Por hora todos veem os mesmos dados. Futuro: restringir por empresa. */
  brands: string[];
  /** Canais/seções visíveis. ["*"] = tudo. Gestor de canal: só o canal dele, em todas as empresas. */
  channels: string[];
  mode: "api" | "presentation";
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
export const FULL_ACCESS_ROLES: CorporateRole[] = ["owner", "ceo", "vp-marketing", "marketing-director", "cfo", "coo", "cto", "cmo", "cro"];

/** Contas individuais de apresentação. Sem senha real: produção usa API. */
export const PRESENTATION_USERS: CorporateUser[] = [
  { id: "guilherme-owner", name: "Guilherme Micheleto", email: "guilherme@micheleto.company", role: "owner", roleLabel: ROLE_LABELS.owner, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "vp-marketing", name: "Vice-presidente de Marketing", email: "vp.marketing@micheleto.company", role: "vp-marketing", roleLabel: ROLE_LABELS["vp-marketing"], brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "diretor-marketing", name: "Diretor de Marketing", email: "diretor.marketing@micheleto.company", role: "marketing-director", roleLabel: ROLE_LABELS["marketing-director"], brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "ceo", name: "CEO", email: "ceo@micheleto.company", role: "ceo", roleLabel: ROLE_LABELS.ceo, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "cfo", name: "CFO", email: "cfo@micheleto.company", role: "cfo", roleLabel: ROLE_LABELS.cfo, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "coo", name: "COO", email: "coo@micheleto.company", role: "coo", roleLabel: ROLE_LABELS.coo, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "cto", name: "CTO", email: "cto@micheleto.company", role: "cto", roleLabel: ROLE_LABELS.cto, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "cmo", name: "CMO", email: "cmo@micheleto.company", role: "cmo", roleLabel: ROLE_LABELS.cmo, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "cro", name: "CRO", email: "cro@micheleto.company", role: "cro", roleLabel: ROLE_LABELS.cro, brands: ["*"], channels: ["*"], mode: "presentation" },
  { id: "gestor-midias", name: "Gestor de Mídias", email: "gestor.midias@micheleto.company", role: "channel-manager", roleLabel: "Gestor de Mídias", brands: ["*"], channels: MEDIA_CHANNELS, mode: "presentation" },
  { id: "coordenador-seo", name: "Coordenador de Site & SEO", email: "coordenador.seo@micheleto.company", role: "channel-coordinator", roleLabel: "Coordenador de Site & SEO", brands: ["*"], channels: ["site-seo"], mode: "presentation" },
  { id: "gestor-trafego", name: "Gestor de Tráfego Pago", email: "gestor.trafego@micheleto.company", role: "channel-manager", roleLabel: "Gestor de Tráfego Pago", brands: ["*"], channels: ["meta-ads"], mode: "presentation" },
  { id: "gestor-revops", name: "Gestor de RevOps", email: "gestor.revops@micheleto.company", role: "channel-manager", roleLabel: "Gestor de RevOps", brands: ["*"], channels: ["revops"], mode: "presentation" },
];

export function hasFullAccess(user: CorporateUser | null): boolean {
  return Boolean(user) && (FULL_ACCESS_ROLES.includes(user!.role) || user!.channels?.includes("*"));
}
/** Gestor/coordenador de canal vê só o canal dele, em todas as empresas. */
export function canViewSection(user: CorporateUser | null, sectionId: string): boolean {
  if (!user) return false;
  if (hasFullAccess(user)) return true;
  return user.channels?.includes(sectionId) ?? false;
}
export function permissionLabel(user: CorporateUser): string {
  return hasFullAccess(user) ? "Visão total" : `Só ${user.channels.join(", ")} · todas as empresas`;
}

export function canViewBrand(user: CorporateUser | null, brand: string): boolean {
  return Boolean(user) && (user!.brands.includes("*") || user!.brands.includes(brand));
}

export interface StoredSession { user: CorporateUser; expiresAt: number }
export const SESSION_KEY = "sinal-corporate-session";
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export function parseSession(raw: string | null, now = Date.now()): CorporateUser | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as StoredSession;
    if (!data.user?.id || !data.user?.role || data.expiresAt <= now) return null;
    return data.user;
  } catch { return null; }
}
