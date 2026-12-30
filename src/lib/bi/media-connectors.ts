export const MEDIA_SECTION_IDS = ["facebook", "instagram", "linkedin", "tiktok"] as const;

export type MediaSectionId = (typeof MEDIA_SECTION_IDS)[number];

/** Página de marca é demonstração, exceto LinkedIn da Micheleto Growth: sem dado até conectar. */
export function isDemoSectionPage(brandId: string, sectionId: string): boolean {
  return !(sectionId === "linkedin" && brandId === LINKEDIN_CONNECTOR.brandId);
}
export function isMediaSection(id: string): id is MediaSectionId {
  return (MEDIA_SECTION_IDS as readonly string[]).includes(id);
}

/**
 * Estado honesto do LinkedIn na Micheleto Growth.
 *
 * Reset de 30/12/2026, por ordem de Guilherme: a leitura manual anterior e
 * qualquer snapshot exibido foram zerados para ele testar do zero no fluxo
 * de conectar em um toque. Sem conexão oficial, sem número: nunca zero
 * fingido, nunca demonstração nesta página e nunca senha pedida.
 */
export const LINKEDIN_CONNECTOR = {
  id: "linkedin",
  brandId: "micheleto-growth",
  brandName: "Micheleto Growth",
  name: "LinkedIn",
  statusLabel: "Não conectado · sem dado",
  statusDetail:
    "LinkedIn pessoal de Guilherme na Micheleto Growth, zerado para conectar do zero",
  currentSource: "Nenhuma fonte conectada",
  demoNotice:
    "Sem número até conectar a conta oficial. Demonstração não entra nesta página.",
  nextStep:
    "Toque em Conectar, entre na tela oficial do LinkedIn, autorize e volte conectado.",
  safeguards: [
    "Sem pedir senha do LinkedIn",
    "Sem automação de curtidas, comentários, convites ou mensagens",
    "Desconectar revoga o acesso e zera os dados salvos desta conexão",
  ],
} as const;
