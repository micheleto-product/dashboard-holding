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

  it("LinkedIn da Micheleto Growth está zerado: sem snapshot antigo, sem número fingido", () => {
    expect(LINKEDIN_CONNECTOR.brandId).toBe("micheleto-growth");
    expect(LINKEDIN_CONNECTOR.statusLabel).toContain("Não conectado");
    expect(LINKEDIN_CONNECTOR.statusLabel).toContain("sem dado");
    expect(LINKEDIN_CONNECTOR.currentSource).toBe("Nenhuma fonte conectada");
    expect(LINKEDIN_CONNECTOR.demoNotice).toContain("Sem número até conectar");
    expect(LINKEDIN_CONNECTOR.nextStep).toContain("Conectar");
    expect(LINKEDIN_CONNECTOR.safeguards.join(" ")).toContain("Sem pedir senha");
    expect(LINKEDIN_CONNECTOR.safeguards.join(" ")).toContain("zera os dados salvos");
    // Página zerada não é demonstração: ausência de dado aparece como ausência.
    expect(isDemoSectionPage("micheleto-growth", "linkedin")).toBe(false);
    expect(isDemoSectionPage("sinal", "linkedin")).toBe(true);
  });
});
