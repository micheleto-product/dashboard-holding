import { describe, expect, it } from "vitest";

import {
  CHANNEL_SECTIONS,
  MEDIA_SECTIONS,
  DEFAULT_BRAND_SECTION,
  GROWTH_NAVIGATION,
  navigationGroups,
  REVOPS_NAVIGATION,
} from "@/lib/bi/navigation";
import { VIEWS } from "@/lib/bi/growth-taxonomy";

describe("Navegação do Sinal", () => {
  it("expõe canal, pilar, plataforma e mapa de calor como leituras de Growth", () => {
    const views = GROWTH_NAVIGATION.flatMap((item) =>
      item.target.kind === "growth" ? [item.target.view] : [],
    );

    expect(views.slice(0, 4)).toEqual(["canais", "pilares", "plataformas", "mapa"]);
    expect(new Set(views).size).toBe(views.length);
    expect(views.every((view) => VIEWS.some((candidate) => candidate.id === view))).toBe(true);
  });

  it("separa RevOps dos canais operacionais da empresa", () => {
    expect(REVOPS_NAVIGATION).toHaveLength(1);
    expect(REVOPS_NAVIGATION[0]?.target).toEqual({
      kind: "brand-section",
      section: "revops",
    });
    expect(CHANNEL_SECTIONS.some((section) => section.id === "revops")).toBe(false);
    expect(DEFAULT_BRAND_SECTION).not.toBe("revops");
  });

  it("monta grupos únicos e sem itens duplicados", () => {
    const groups = navigationGroups("Sinal");
    const itemIds = groups.flatMap((group) => group.items.map((item) => item.id));

    expect(groups.map((group) => group.label)).toEqual([
      "Visão Corporativa",
      "Growth",
      "RevOps",
      "Sinal · Mídias",
      "Sinal · Canais",
    ]);
    expect(MEDIA_SECTIONS.map((section) => section.title)).toEqual([
      "Facebook",
      "Instagram",
      "LinkedIn",
      "TikTok",
    ]);
    expect(CHANNEL_SECTIONS.some((section) => section.group === "midias")).toBe(false);
    expect(new Set(itemIds).size).toBe(itemIds.length);
  });
});
