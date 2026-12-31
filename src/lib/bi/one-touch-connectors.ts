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
  { id: "instagram", name: "Instagram", info: "Alcance e engajamento", state: "live" },
  { id: "facebook", name: "Facebook", info: "Página e engajamento", state: "live" },
  { id: "meta-ads", name: "Meta Ads", info: "Campanhas e investimento", state: "live" },
  { id: "ga4", name: "Google Analytics 4", info: "Sessões e conversões", state: "live" },
  {
    id: "search-console",
    name: "Google Search Console",
    info: "Buscas e cliques",
    state: "live",
  },
  { id: "google-ads", name: "Google Ads", info: "Campanhas de busca", state: "live" },
  { id: "youtube", name: "YouTube", info: "Vídeos e audiência", state: "live" },
  { id: "tiktok", name: "TikTok", info: "Vídeos e engajamento", state: "live" },
  { id: "whatsapp", name: "WhatsApp Business", info: "Resumo e atendimento", state: "prepared" },
  { id: "crm", name: "CRM", info: "Funil e receita", state: "live" },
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

/**
 * Google gratuito em um toque: Analytics 4, Search Console e YouTube no
 * mesmo OAuth oficial, por empresa. Google Ads usa o mesmo login e ainda
 * pede o token de desenvolvedor aprovado no servidor. Leitura frequente
 * com fonte e hora, nunca "tempo real" fingido.
 */
export const GOOGLE_SERVICE_IDS = ["ga4", "search-console", "google-ads", "youtube"] as const;
export type GoogleServiceId = (typeof GOOGLE_SERVICE_IDS)[number];

export const GOOGLE_API_PATHS = {
  status: "/google/status",
  start: "/auth/google/start",
  options: "/google/options",
  select: "/google/select",
  sync: "/sync/google",
  disconnect: "/disconnect/google",
  metrics: "/metrics/google",
} as const;

/** Só aceita mandar a pessoa para a tela oficial do Google. */
export function isGoogleAuthorizeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "accounts.google.com" &&
      url.pathname === "/o/oauth2/v2/auth" &&
      url.searchParams.get("response_type") === "code" &&
      Boolean(url.searchParams.get("state"))
    );
  } catch {
    return false;
  }
}

export type GoogleSelection = {
  ga4PropertyId?: string | null;
  ga4PropertyName?: string | null;
  searchConsoleSite?: string | null;
  youtubeChannelId?: string | null;
  youtubeChannelName?: string | null;
  googleAdsCustomerId?: string | null;
};

export type GoogleConnectionStatus = {
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
  accountName: string | null;
  selection: GoogleSelection;
  /** Token de desenvolvedor do Google Ads aprovado e no servidor. */
  adsReady: boolean;
  unknown?: boolean;
};

export type GoogleSnapshot = {
  fetchedAt: string;
  period: string;
  metrics: Record<string, Record<string, number | null> | null>;
};

export function parseGoogleSnapshot(value: unknown): GoogleSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snap = value as Record<string, unknown>;
  if (typeof snap["fetchedAt"] !== "string" || Number.isNaN(Date.parse(snap["fetchedAt"])))
    return null;
  const raw = (snap["metrics"] || {}) as Record<string, unknown>;
  const metrics: GoogleSnapshot["metrics"] = {};
  for (const service of ["ga4", "searchConsole", "youtube", "googleAds"]) {
    const entry = raw[service] as Record<string, unknown> | null;
    metrics[service] = entry
      ? Object.fromEntries(
          Object.entries(entry).map(([k, v]) => [
            k,
            typeof v === "number" && Number.isFinite(v) ? v : null,
          ]),
        )
      : null;
  }
  return {
    fetchedAt: snap["fetchedAt"],
    period: typeof snap["period"] === "string" ? snap["period"] : "Últimos 28 dias",
    metrics,
  };
}

const GOOGLE_METRIC_LABELS: Record<GoogleServiceId, [string, string, string][]> = {
  ga4: [
    ["sessions", "Sessões", "ga4"],
    ["users", "Usuários", "ga4"],
    ["pageViews", "Páginas vistas", "ga4"],
    ["conversions", "Conversões", "ga4"],
  ],
  "search-console": [
    ["clicks", "Cliques no Google", "searchConsole"],
    ["impressions", "Vezes que apareceu", "searchConsole"],
    ["position", "Posição média", "searchConsole"],
  ],
  "google-ads": [
    ["spend", "Investimento (R$)", "googleAds"],
    ["clicks", "Cliques", "googleAds"],
    ["impressions", "Impressões", "googleAds"],
    ["conversions", "Conversões", "googleAds"],
  ],
  youtube: [
    ["subscribers", "Inscritos", "youtube"],
    ["views28d", "Visualizações (28 dias)", "youtube"],
    ["minutesWatched28d", "Minutos assistidos", "youtube"],
    ["subscribersGained28d", "Inscritos novos", "youtube"],
    ["videos", "Vídeos", "youtube"],
  ],
};

/** Só número real presente; ausência fica de fora, nunca zero. */
export function googleMetricRows(
  service: GoogleServiceId,
  snapshot: GoogleSnapshot | null,
): { label: string; value: number }[] {
  if (!snapshot) return [];
  return GOOGLE_METRIC_LABELS[service].flatMap(([key, label, group]) => {
    const value = snapshot.metrics[group]?.[key];
    return typeof value === "number" ? [{ label, value }] : [];
  });
}

/** Cartões da página do canal: ausência vira null ("Sem dado"). */
export function googleMetricCards(
  service: GoogleServiceId,
  snapshot: GoogleSnapshot | null,
): { label: string; value: number | null }[] {
  return GOOGLE_METRIC_LABELS[service].map(([key, label, group]) => {
    const value = snapshot?.metrics[group]?.[key];
    return { label, value: typeof value === "number" ? value : null };
  });
}

/** Nome escolhido da conta/propriedade/canal, para a linha da lista. */
export function googleSelectionLabel(
  service: GoogleServiceId,
  selection: GoogleSelection | undefined,
): string | null {
  if (!selection) return null;
  if (service === "ga4") return selection.ga4PropertyName || null;
  if (service === "search-console")
    return selection.searchConsoleSite?.replace(/^sc-domain:/, "") || null;
  if (service === "youtube") return selection.youtubeChannelName || null;
  return selection.googleAdsCustomerId ? `Conta ${selection.googleAdsCustomerId}` : null;
}

export function googleStatusLabel(
  service: GoogleServiceId,
  status: GoogleConnectionStatus | null,
): { label: string; tone: "success" | "warning" | "neutral" } {
  if (!status) return { label: "Verificando", tone: "neutral" };
  if (status.unknown) return { label: "Não consegui conferir", tone: "warning" };
  if (!status.configured) return { label: "Ativação pendente", tone: "warning" };
  if (!status.connected) return { label: "Não conectado", tone: "neutral" };
  if (service === "google-ads" && !status.adsReady)
    return { label: "Aguardando token do Ads", tone: "warning" };
  if (!googleSelectionLabel(service, status.selection))
    return { label: "Escolher conta", tone: "warning" };
  return { label: "Conectado", tone: "success" };
}

/**
 * Meta gratuita em um toque: Instagram, Facebook e Meta Ads no mesmo
 * Facebook Login oficial, por empresa. Leitura frequente com fonte e
 * hora, nunca "tempo real" fingido.
 */
export const META_SERVICE_IDS = ["instagram", "facebook", "meta-ads"] as const;
export type MetaServiceId = (typeof META_SERVICE_IDS)[number];

export const META_API_PATHS = {
  status: "/meta/status",
  start: "/auth/meta/start",
  options: "/meta/options",
  select: "/meta/select",
  sync: "/sync/meta",
  disconnect: "/disconnect/meta",
  metrics: "/metrics/meta",
} as const;

/** Só aceita mandar a pessoa para a tela oficial da Meta. */
export function isMetaAuthorizeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "www.facebook.com" &&
      /^\/v\d+\.\d+\/dialog\/oauth$/.test(url.pathname) &&
      url.searchParams.get("response_type") === "code" &&
      Boolean(url.searchParams.get("state"))
    );
  } catch {
    return false;
  }
}

export type MetaSelection = {
  pageId?: string | null;
  pageName?: string | null;
  instagramId?: string | null;
  instagramName?: string | null;
  adAccountId?: string | null;
  adAccountName?: string | null;
};

export type MetaConnectionStatus = {
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
  accountName: string | null;
  selection: MetaSelection;
  unknown?: boolean;
};

export type MetaSnapshot = {
  fetchedAt: string;
  period: string;
  metrics: Record<string, Record<string, number | null> | null>;
};

export function parseMetaSnapshot(value: unknown): MetaSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snap = value as Record<string, unknown>;
  if (typeof snap["fetchedAt"] !== "string" || Number.isNaN(Date.parse(snap["fetchedAt"])))
    return null;
  const raw = (snap["metrics"] || {}) as Record<string, unknown>;
  const metrics: MetaSnapshot["metrics"] = {};
  for (const service of ["facebook", "instagram", "metaAds"]) {
    const entry = raw[service] as Record<string, unknown> | null;
    metrics[service] = entry
      ? Object.fromEntries(
          Object.entries(entry).map(([k, v]) => [
            k,
            typeof v === "number" && Number.isFinite(v) ? v : null,
          ]),
        )
      : null;
  }
  return {
    fetchedAt: snap["fetchedAt"],
    period: typeof snap["period"] === "string" ? snap["period"] : "Últimos 28 dias",
    metrics,
  };
}

const META_METRIC_LABELS: Record<MetaServiceId, [string, string, string][]> = {
  instagram: [
    ["followers", "Seguidores", "instagram"],
    ["reach28d", "Alcance (28 dias)", "instagram"],
    ["posts", "Publicações", "instagram"],
  ],
  facebook: [
    ["followers", "Seguidores da página", "facebook"],
    ["fans", "Curtidas da página", "facebook"],
  ],
  "meta-ads": [
    ["spend", "Investimento (R$)", "metaAds"],
    ["clicks", "Cliques", "metaAds"],
    ["impressions", "Impressões", "metaAds"],
    ["conversions", "Conversões", "metaAds"],
  ],
};

/** Só número real presente; ausência fica de fora, nunca zero. */
export function metaMetricRows(
  service: MetaServiceId,
  snapshot: MetaSnapshot | null,
): { label: string; value: number }[] {
  if (!snapshot) return [];
  return META_METRIC_LABELS[service].flatMap(([key, label, group]) => {
    const value = snapshot.metrics[group]?.[key];
    return typeof value === "number" ? [{ label, value }] : [];
  });
}

/**
 * Cartões da página do canal: toda métrica esperada aparece; a que a API
 * não entregou fica null para a tela mostrar "Sem dado", nunca zero nem
 * demonstração misturada com a leitura real.
 */
export function metaMetricCards(
  service: MetaServiceId,
  snapshot: MetaSnapshot | null,
): { label: string; value: number | null }[] {
  return META_METRIC_LABELS[service].map(([key, label, group]) => {
    const value = snapshot?.metrics[group]?.[key];
    return { label, value: typeof value === "number" ? value : null };
  });
}

/**
 * Frescor da leitura: dado real velho não pode parecer atual. Leitura
 * frequente (cron diário + ao abrir) com mais de 36h é sinalizada como
 * desatualizada para a pessoa tocar em Atualizar dados antes de decidir.
 */
export function snapshotFreshness(
  fetchedAt: string | null | undefined,
  now: number = Date.now(),
): { label: string; stale: boolean } | null {
  if (!fetchedAt) return null;
  const at = Date.parse(fetchedAt);
  if (Number.isNaN(at) || at > now + 5 * 60_000) return null;
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  const stale = minutes > 36 * 60;
  if (minutes < 2) return { label: "agora há pouco", stale };
  if (minutes < 60) return { label: `há ${minutes} min`, stale };
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return { label: `há ${hours} h`, stale };
  const days = Math.floor(hours / 24);
  return { label: days === 1 ? "há 1 dia" : `há ${days} dias`, stale };
}

export function metaSelectionLabel(
  service: MetaServiceId,
  selection: MetaSelection | undefined,
): string | null {
  if (!selection) return null;
  if (service === "instagram") return selection.instagramName || null;
  if (service === "facebook") return selection.pageName || null;
  return selection.adAccountName || null;
}

export function metaStatusLabel(
  service: MetaServiceId,
  status: MetaConnectionStatus | null,
): { label: string; tone: "success" | "warning" | "neutral" } {
  if (!status) return { label: "Verificando", tone: "neutral" };
  if (status.unknown) return { label: "Não consegui conferir", tone: "warning" };
  if (!status.configured) return { label: "Ativação pendente", tone: "warning" };
  if (!status.connected) return { label: "Não conectado", tone: "neutral" };
  if (!metaSelectionLabel(service, status.selection))
    return { label: "Escolher conta", tone: "warning" };
  return { label: "Conectado", tone: "success" };
}

/**
 * TikTok gratuito em um toque: Login Kit oficial somente leitura, por
 * empresa. Sem escolha de conta: vale a conta que autorizou no TikTok.
 * Leitura frequente com fonte e hora, nunca "tempo real" fingido. A soma
 * de vídeos vale só para os últimos vídeos lidos, não é total da conta.
 */
export const TIKTOK_API_PATHS = {
  status: "/tiktok/status",
  start: "/auth/tiktok/start",
  sync: "/sync/tiktok",
  disconnect: "/disconnect/tiktok",
  metrics: "/metrics/tiktok",
} as const;

/** Só aceita mandar a pessoa para a tela oficial do TikTok. */
export function isTikTokAuthorizeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "www.tiktok.com" &&
      url.pathname === "/v2/auth/authorize/" &&
      url.searchParams.get("response_type") === "code" &&
      Boolean(url.searchParams.get("client_key")) &&
      Boolean(url.searchParams.get("state"))
    );
  } catch {
    return false;
  }
}

export type TikTokConnectionStatus = {
  configured: boolean;
  connected: boolean;
  accountName: string | null;
  connectedAt?: string | null;
  tokenExpiresAt?: string | null;
  unknown?: boolean;
};

export type TikTokSnapshot = {
  fetchedAt: string;
  period: string;
  accountName: string | null;
  metrics: Record<string, number | null>;
};

export function parseTikTokSnapshot(value: unknown): TikTokSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snap = value as Record<string, unknown>;
  if (typeof snap["fetchedAt"] !== "string" || Number.isNaN(Date.parse(snap["fetchedAt"])))
    return null;
  const raw = ((snap["metrics"] as Record<string, unknown> | null)?.["tiktok"] || {}) as Record<
    string,
    unknown
  >;
  return {
    fetchedAt: snap["fetchedAt"],
    period:
      typeof snap["period"] === "string"
        ? snap["period"]
        : "Perfil na leitura e soma dos últimos vídeos lidos",
    accountName: typeof snap["accountName"] === "string" ? snap["accountName"] : null,
    metrics: Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [
        k,
        typeof v === "number" && Number.isFinite(v) ? v : null,
      ]),
    ),
  };
}

const TIKTOK_METRIC_LABELS: [string, string][] = [
  ["followers", "Seguidores"],
  ["following", "Seguindo"],
  ["likes", "Curtidas no perfil"],
  ["videos", "Vídeos no perfil"],
  ["videosRead", "Vídeos lidos nesta leitura"],
  ["recentViews", "Visualizações nos vídeos lidos"],
  ["recentLikes", "Curtidas nos vídeos lidos"],
  ["recentComments", "Comentários nos vídeos lidos"],
  ["recentShares", "Compartilhamentos nos vídeos lidos"],
];

/** Só número real presente; ausência fica de fora, nunca zero. */
export function tiktokMetricRows(
  snapshot: TikTokSnapshot | null,
): { label: string; value: number }[] {
  if (!snapshot) return [];
  return TIKTOK_METRIC_LABELS.flatMap(([key, label]) => {
    const value = snapshot.metrics[key];
    return typeof value === "number" ? [{ label, value }] : [];
  });
}

export function tiktokMetricCards(
  snapshot: TikTokSnapshot | null,
): { label: string; value: number | null }[] {
  return TIKTOK_METRIC_LABELS.map(([key, label]) => {
    const value = snapshot?.metrics[key];
    return { label, value: typeof value === "number" ? value : null };
  });
}

export function tiktokStatusLabel(status: TikTokConnectionStatus | null): {
  label: string;
  tone: "success" | "warning" | "neutral";
} {
  if (!status) return { label: "Verificando", tone: "neutral" };
  if (status.unknown) return { label: "Não consegui conferir", tone: "warning" };
  if (!status.configured) return { label: "Ativação pendente", tone: "warning" };
  if (!status.connected) return { label: "Não conectado", tone: "neutral" };
  return { label: "Conectado", tone: "success" };
}

/**
 * CRM gratuito via webhook, por empresa: o Sinal gera endereço + chave
 * secreta, o admin cola no CRM ou na automação e os eventos reais entram
 * autenticados. Sem evento, sem número: contador nunca recebido fica de
 * fora, nunca zero inventado.
 */
export const CRM_API_PATHS = {
  status: "/crm/status",
  connect: "/crm/connect",
  disconnect: "/disconnect/crm",
  metrics: "/metrics/crm",
} as const;

export type CrmConnectionStatus = {
  configured: boolean;
  connected: boolean;
  sourceName: string | null;
  connectedAt?: string | null;
  lastEventAt?: string | null;
  unknown?: boolean;
};

export type CrmSnapshot = {
  fetchedAt: string;
  period: string;
  sourceName: string | null;
  metrics: Record<string, number | null>;
};

export function parseCrmSnapshot(value: unknown): CrmSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snap = value as Record<string, unknown>;
  if (typeof snap["fetchedAt"] !== "string" || Number.isNaN(Date.parse(snap["fetchedAt"])))
    return null;
  const raw = ((snap["metrics"] as Record<string, unknown> | null)?.["crm"] || {}) as Record<
    string,
    unknown
  >;
  return {
    fetchedAt: snap["fetchedAt"],
    period: typeof snap["period"] === "string" ? snap["period"] : "Desde a conexão do CRM",
    sourceName: typeof snap["sourceName"] === "string" ? snap["sourceName"] : null,
    metrics: Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [
        k,
        typeof v === "number" && Number.isFinite(v) ? v : null,
      ]),
    ),
  };
}

const CRM_METRIC_LABELS: [string, string][] = [
  ["leads", "Leads recebidos"],
  ["dealsCreated", "Negócios criados"],
  ["dealsWon", "Negócios ganhos"],
  ["dealsLost", "Negócios perdidos"],
  ["revenueWon", "Receita ganha (R$)"],
];

/** Só número real presente; ausência fica de fora, nunca zero. */
export function crmMetricRows(
  snapshot: CrmSnapshot | null,
): { label: string; value: number }[] {
  if (!snapshot) return [];
  return CRM_METRIC_LABELS.flatMap(([key, label]) => {
    const value = snapshot.metrics[key];
    return typeof value === "number" ? [{ label, value }] : [];
  });
}

export function crmMetricCards(
  snapshot: CrmSnapshot | null,
): { label: string; value: number | null }[] {
  return CRM_METRIC_LABELS.map(([key, label]) => {
    const value = snapshot?.metrics[key];
    return { label, value: typeof value === "number" ? value : null };
  });
}

export function crmStatusLabel(status: CrmConnectionStatus | null): {
  label: string;
  tone: "success" | "warning" | "neutral";
} {
  if (!status) return { label: "Verificando", tone: "neutral" };
  if (status.unknown) return { label: "Não consegui conferir", tone: "warning" };
  if (!status.connected) return { label: "Não conectado", tone: "neutral" };
  if (!status.lastEventAt) return { label: "Aguardando primeiro evento", tone: "warning" };
  return { label: "Conectado", tone: "success" };
}
