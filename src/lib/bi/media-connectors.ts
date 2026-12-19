export const MEDIA_SECTION_IDS = ["facebook", "instagram", "linkedin", "tiktok"] as const;

export type MediaSectionId = (typeof MEDIA_SECTION_IDS)[number];

/** Página de marca é demonstração, exceto LinkedIn real da Micheleto Growth. */
export function isDemoSectionPage(brandId: string, sectionId: string): boolean {
  return !(sectionId === "linkedin" && brandId === LINKEDIN_CONNECTOR.brandId);
}
export function isMediaSection(id: string): id is MediaSectionId {
  return (MEDIA_SECTION_IDS as readonly string[]).includes(id);
}

/**
 * Estado honesto do conector LinkedIn no MVP.
 *
 * O Sinal está preparado para receber o LinkedIn como canal separado, mas
 * ainda não lê a API oficial nem a conta de Guilherme. Até a autorização
 * OAuth oficial existir, a fonte real suportada é a importação universal
 * por CSV; a tela usa demonstração identificada. Nenhuma senha é pedida e
 * nenhuma automação de engajamento é feita.
 */
export const LINKEDIN_CONNECTOR = {
  id: "linkedin",
  brandId: "micheleto-growth",
  brandName: "Micheleto Growth",
  name: "LinkedIn",
  statusLabel: "Dados reais lidos · atualização manual",
  statusDetail:
    "LinkedIn pessoal de Guilherme na Micheleto Growth; leitura real registrada, API oficial ainda não conectada",
  currentSource: "Leitura real do LinkedIn em 15/12/2026 às 22:37",
  demoNotice:
    "Os números abaixo são dados reais lidos do LinkedIn e ficam na Micheleto Growth, não no Sinal. Demonstração não entra nesta página.",
  nextStep:
    "Próximo passo: autorizar o aplicativo do Sinal no LinkedIn via OAuth oficial para sincronizar automaticamente as métricas permitidas pela API.",
  safeguards: [
    "Sem pedir senha do LinkedIn",
    "Sem automação de curtidas, comentários, convites ou mensagens",
    "Sem inventar impressões, seguidores ou engajamento reais",
  ],
} as const;

/**
 * Leitura real do LinkedIn feita em 15/12/2026 às 22:37 (America/Sao_Paulo),
 * registrada na Micheleto Growth. Não é demonstração e não mistura com os
 * números de exemplo das outras empresas. Zeros são zeros reais lidos.
 * Atualização ainda manual; sincronização automática depende de OAuth oficial.
 */
export const LINKEDIN_REAL_SNAPSHOT = {
  readAtLabel: "15/12/2026 às 22:37",
  profile: {
    connections: 290,
    followers: 293,
    profileViews90d: 32,
    postImpressions7d: 510,
    searchAppearances: 7,
  },
  sinalPost: {
    impressions: 188,
    reactions: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    sends: 0,
    followersGained: 0,
    profileViewsFromPost: 1,
  },
  companyPage: {
    name: "Micheleto Company",
    followers: 31,
    searchAppearances7d: 7,
    searchAppearancesChangePercent: -12.5,
    newFollowers: 0,
    impressions: 0,
    visitors: 0,
  },
} as const;
