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
 * LinkedIn na Micheleto Growth: só identidade do conector aqui.
 * O estado (conectado ou não) e os dados vêm do servidor em tempo real;
 * texto fixo de estado nesta constante já contradisse a conexão real.
 * Sem conexão oficial, sem número: nunca zero fingido nem demonstração.
 */
export const LINKEDIN_CONNECTOR = {
  id: "linkedin",
  brandId: "micheleto-growth",
  brandName: "Micheleto Growth",
  name: "LinkedIn",
} as const;
