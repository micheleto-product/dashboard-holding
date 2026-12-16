import { describe, expect, it } from "vitest";
import { isMediaSection, LINKEDIN_CONNECTOR, MEDIA_SECTION_IDS } from "@/lib/bi/media-connectors";

describe("Mídias e conector LinkedIn", () => {
  it("separa Facebook, Instagram, LinkedIn e TikTok", () => {
    expect(MEDIA_SECTION_IDS).toEqual(["facebook", "instagram", "linkedin", "tiktok"]);
    expect(isMediaSection("linkedin")).toBe(true);
    expect(isMediaSection("site-seo")).toBe(false);
  });

  it("não finge API conectada nem pede senha ou automação", () => {
    expect(LINKEDIN_CONNECTOR.brandId).toBe("micheleto-growth");
    expect(LINKEDIN_CONNECTOR.demoNotice).toContain("não no Sinal");
    expect(LINKEDIN_CONNECTOR.statusLabel).toContain("demonstração");
    expect(LINKEDIN_CONNECTOR.currentSource).toContain("CSV");
    expect(LINKEDIN_CONNECTOR.nextStep).toContain("OAuth oficial");
    expect(LINKEDIN_CONNECTOR.safeguards.join(" ")).toContain("Sem pedir senha");
    expect(LINKEDIN_CONNECTOR.safeguards.join(" ")).toContain("Sem automação");
  });
});
