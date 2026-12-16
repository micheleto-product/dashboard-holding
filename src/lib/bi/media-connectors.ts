export const MEDIA_SECTION_IDS = ["facebook", "instagram", "linkedin", "tiktok"] as const;

export type MediaSectionId = (typeof MEDIA_SECTION_IDS)[number];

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
  statusLabel: "Preparado · demonstração",
  statusDetail: "LinkedIn pessoal de Guilherme preparado na Micheleto Growth; API oficial ainda não conectada",
  currentSource: "Importação universal por CSV",
  demoNotice:
    "Os números desta página são dados de demonstração identificados. Eles não vêm da conta do LinkedIn. Quando houver dados reais do LinkedIn pessoal, eles ficam na Micheleto Growth, não no Sinal.",
  nextStep:
    "Próximo passo: autorizar o aplicativo do Sinal no LinkedIn via OAuth oficial e mapear perfil/página para sincronizar métricas permitidas pela API.",
  safeguards: [
    "Sem pedir senha do LinkedIn",
    "Sem automação de curtidas, comentários, convites ou mensagens",
    "Sem inventar impressões, seguidores ou engajamento reais",
  ],
} as const;
