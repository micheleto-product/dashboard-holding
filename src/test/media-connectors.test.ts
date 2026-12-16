import { describe, expect, it } from "vitest";
import {
  isMediaSection,
  LINKEDIN_CONNECTOR,
  LINKEDIN_REAL_SNAPSHOT,
  MEDIA_SECTION_IDS,
} from "@/lib/bi/media-connectors";

describe("Mídias e conector LinkedIn", () => {
  it("separa Facebook, Instagram, LinkedIn e TikTok", () => {
    expect(MEDIA_SECTION_IDS).toEqual(["facebook", "instagram", "linkedin", "tiktok"]);
    expect(isMediaSection("linkedin")).toBe(true);
    expect(isMediaSection("site-seo")).toBe(false);
  });

  it("registra dados reais lidos na Micheleto Growth, sem demonstração", () => {
    expect(LINKEDIN_CONNECTOR.brandId).toBe("micheleto-growth");
    expect(LINKEDIN_CONNECTOR.demoNotice).toContain("dados reais");
    expect(LINKEDIN_CONNECTOR.statusLabel).toContain("Dados reais");
    expect(LINKEDIN_CONNECTOR.currentSource).toContain("15/12/2026");
    expect(LINKEDIN_REAL_SNAPSHOT.profile).toEqual({
      connections: 290,
      followers: 293,
      profileViews90d: 32,
      postImpressions7d: 510,
      searchAppearances: 7,
    });
    expect(LINKEDIN_REAL_SNAPSHOT.sinalPost.impressions).toBe(188);
    expect(LINKEDIN_REAL_SNAPSHOT.sinalPost.reactions).toBe(0);
    expect(LINKEDIN_REAL_SNAPSHOT.companyPage.followers).toBe(31);
    expect(LINKEDIN_REAL_SNAPSHOT.companyPage.searchAppearancesChangePercent).toBe(-12.5);
    expect(LINKEDIN_CONNECTOR.nextStep).toContain("OAuth oficial");
    expect(LINKEDIN_CONNECTOR.safeguards.join(" ")).toContain("Sem pedir senha");
    expect(LINKEDIN_CONNECTOR.safeguards.join(" ")).toContain("Sem automação");
  });
});
