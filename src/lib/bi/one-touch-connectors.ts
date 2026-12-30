/**
 * Lista de integrações sucinta, por ordem de Guilherme em 29/12/2026:
 * só nome da plataforma, uma informação curta, estado e botão Conectar.
 * Nada de benefício, permissão longa ou texto de venda nesta lista.
 * Conectar abre a tela oficial da plataforma; senha, token e segredo do
 * cliente nunca são pedidos. Plataforma ainda sem liberação aparece em
 * preparação, nunca como conectada.
 */

export type OneTouchConnector = {
  id: string;
  name: string;
  /** Uma informação curta, no máximo uma linha. */
  info: string;
  /** live: Conectar já abre a tela oficial. prepared: aguardando liberação da plataforma. */
  state: "live" | "prepared";
};

export const ONE_TOUCH_CONNECTORS: OneTouchConnector[] = [
  { id: "linkedin", name: "LinkedIn", info: "Perfil e página", state: "live" },
  { id: "instagram", name: "Instagram", info: "Alcance e engajamento", state: "prepared" },
  { id: "facebook", name: "Facebook", info: "Página e engajamento", state: "prepared" },
  { id: "meta-ads", name: "Meta Ads", info: "Campanhas e investimento", state: "prepared" },
  { id: "ga4", name: "Google Analytics 4", info: "Sessões e conversões", state: "prepared" },
  {
    id: "search-console",
    name: "Google Search Console",
    info: "Buscas e cliques",
    state: "prepared",
  },
  { id: "google-ads", name: "Google Ads", info: "Campanhas de busca", state: "prepared" },
  { id: "youtube", name: "YouTube", info: "Vídeos e audiência", state: "prepared" },
  { id: "tiktok", name: "TikTok", info: "Vídeos e engajamento", state: "prepared" },
  { id: "whatsapp", name: "WhatsApp Business", info: "Resumo e atendimento", state: "prepared" },
  { id: "crm", name: "CRM", info: "Funil e receita", state: "prepared" },
];

/**
 * Caminhos relativos à base da API (que já termina em /api na Vercel).
 * Nunca repetir /api aqui: /api/api/status foi o bug que fazia a linha do
 * LinkedIn mostrar "Não consegui conferir agora" mesmo logado.
 */
export const LINKEDIN_API_PATHS = {
  status: "/status",
  start: "/auth/linkedin/start",
  disconnect: "/disconnect/linkedin",
  metrics: "/metrics/linkedin?brand=micheleto-growth",
  sync: "/sync/linkedin",
} as const;

/** Só aceita mandar a pessoa para a tela oficial do LinkedIn. */
export function isLinkedInAuthorizeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "www.linkedin.com" &&
      url.pathname === "/oauth/v2/authorization" &&
      url.searchParams.get("response_type") === "code" &&
      Boolean(url.searchParams.get("state"))
    );
  } catch {
    return false;
  }
}

export type LinkedInConnectionStatus = {
  configured: boolean;
  connected: boolean;
  memberName: string | null;
  tokenExpiresAt: string | null;
  connectedAt?: string | null;
  analyticsApproved?: boolean;
  /** Conferência falhou: estado desconhecido, nunca "não conectado" fingido. */
  unknown?: boolean;
};

/** Leitura real da API oficial, como o servidor entrega. Métrica ausente é null. */
export type LinkedInSnapshot = {
  fetchedAt: string;
  memberName: string | null;
  analyticsApproved: boolean;
  metrics: Record<string, number | null> | null;
};

const METRIC_LABELS: [string, string][] = [
  ["followers", "Seguidores da página"],
  ["impressions", "Impressões"],
  ["uniqueImpressions", "Pessoas alcançadas"],
  ["likes", "Curtidas"],
  ["comments", "Comentários"],
  ["shares", "Compartilhamentos"],
  ["clicksOnShares", "Cliques nas publicações"],
  ["pageViews", "Visualizações da página"],
  ["uniquePageViews", "Visitantes da página"],
  ["clicks", "Cliques na página"],
];

/** Valida o snapshot do servidor; qualquer formato estranho vira sem dado. */
export function parseLinkedInSnapshot(value: unknown): LinkedInSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snap = value as Record<string, unknown>;
  if (typeof snap["fetchedAt"] !== "string" || Number.isNaN(Date.parse(snap["fetchedAt"])))
    return null;
  const member = snap["member"] as Record<string, unknown> | null;
  const rawMetrics = snap["metrics"] as Record<string, unknown> | null;
  const metrics: Record<string, number | null> | null = rawMetrics
    ? Object.fromEntries(
        METRIC_LABELS.map(([key]) => [
          key,
          typeof rawMetrics[key] === "number" && Number.isFinite(rawMetrics[key])
            ? (rawMetrics[key] as number)
            : null,
        ]),
      )
    : null;
  return {
    fetchedAt: snap["fetchedAt"],
    memberName: typeof member?.["name"] === "string" ? (member["name"] as string) : null,
    analyticsApproved: snap["analyticsApproved"] === true,
    metrics,
  };
}

/** Só métricas reais presentes, com rótulo curto. Ausência nunca vira zero. */
export function linkedInMetricRows(
  snapshot: LinkedInSnapshot | null,
): { label: string; value: number }[] {
  if (!snapshot?.metrics) return [];
  return METRIC_LABELS.flatMap(([key, label]) => {
    const value = snapshot.metrics?.[key];
    return typeof value === "number" ? [{ label, value }] : [];
  });
}

/** Só o estado, curto. A lista não explica benefício nem permissão. */
export function linkedInStatusLabel(status: LinkedInConnectionStatus | null): {
  label: string;
  tone: "success" | "warning" | "neutral";
} {
  if (!status) return { label: "Verificando", tone: "neutral" };
  if (status.connected) return { label: "Conectado", tone: "success" };
  if (status.unknown) return { label: "Não consegui conferir", tone: "warning" };
  if (!status.configured) return { label: "Ativação pendente", tone: "warning" };
  return { label: "Não conectado", tone: "neutral" };
}
