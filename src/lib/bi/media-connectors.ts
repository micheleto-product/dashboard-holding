export const MEDIA_SECTION_IDS = ["facebook", "instagram", "linkedin", "tiktok"] as const;

export type MediaSectionId = (typeof MEDIA_SECTION_IDS)[number];

/**
 * Página de marca é demonstração, exceto canais com leitura real do
 * servidor: Instagram/Facebook/Meta Ads, Google (GA4/Search Console/
 * YouTube/Google Ads), TikTok, CRM e LinkedIn. Conta conectada na
 * empresa mostra dado real; sem conexão, "Sem dado", nunca demo.
 */
const REAL_SECTION_IDS = [
  "instagram",
  "facebook",
  "meta-ads",
  "site-seo",
  "tiktok",
  "revops",
  "linkedin",
] as const;

export function isDemoSectionPage(brandId: string, sectionId: string): boolean {
  void brandId;
  return !(REAL_SECTION_IDS as readonly string[]).includes(sectionId);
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
