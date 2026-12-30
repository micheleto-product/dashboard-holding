import { describe, expect, it } from "vitest";
import {
  isDemoSectionPage,
  isMediaSection,
  LINKEDIN_CONNECTOR,
  MEDIA_SECTION_IDS,
} from "@/lib/bi/media-connectors";

describe("Mídias e conector LinkedIn", () => {
  it("separa Facebook, Instagram, LinkedIn e TikTok", () => {
    expect(MEDIA_SECTION_IDS).toEqual(["facebook", "instagram", "linkedin", "tiktok"]);
    expect(isMediaSection("linkedin")).toBe(true);
    expect(isMediaSection("site-seo")).toBe(false);
  });

  it("LinkedIn da Micheleto Growth sem estado fixo: estado real vem do servidor", () => {
    expect(LINKEDIN_CONNECTOR.brandId).toBe("micheleto-growth");
    // Nenhum texto de estado gravado na constante: já contradisse a conexão real.
    expect(Object.keys(LINKEDIN_CONNECTOR).sort()).toEqual(["brandId", "brandName", "id", "name"]);
    // Página não é demonstração: ausência de dado aparece como ausência.
    expect(isDemoSectionPage("micheleto-growth", "linkedin")).toBe(false);
    expect(isDemoSectionPage("sinal", "linkedin")).toBe(true);
  });
});
