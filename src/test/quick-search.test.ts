import { describe, expect, it } from "vitest";
import { LayoutDashboard } from "lucide-react";
import type { NavigationGroup } from "@/lib/bi/navigation";
import {
  addRecentScreen,
  normalizeSearchText,
  parseRecentScreens,
  quickSearch,
  recentScreenResults,
} from "@/lib/bi/quick-search";

const groups: NavigationGroup[] = [
  {
    id: "growth",
    label: "Growth",
    items: [
      {
        id: "relatorios",
        title: "Relatórios",
        description: "Exportação conferível dos registros",
        icon: LayoutDashboard,
        target: { kind: "growth", view: "relatorios" },
      },
      {
        id: "experimentos",
        title: "Experimentos e decisões",
        description: "Hipótese, critério, aprendizado e decisão",
        icon: LayoutDashboard,
        target: { kind: "growth", view: "experimentos" },
      },
    ],
  },
  {
    id: "midias",
    label: "Micheleto Growth · Mídias",
    items: [
      {
        id: "instagram",
        title: "Instagram",
        description: "Seguidores e alcance da conta conectada",
        icon: LayoutDashboard,
        target: { kind: "brand-section", section: "instagram" },
      },
    ],
  },
];

describe("busca rápida de telas", () => {
  it("acha sem acento e sem caixa", () => {
    expect(normalizeSearchText("Relatórios")).toBe("relatorios");
    expect(quickSearch(groups, "relatorio")[0]?.item.id).toBe("relatorios");
    expect(quickSearch(groups, "DECISAO")[0]?.item.id).toBe("experimentos");
  });

  it("exige todos os termos e busca também no grupo", () => {
    expect(quickSearch(groups, "instagram midias")[0]?.item.id).toBe("instagram");
    expect(quickSearch(groups, "instagram relatorios")).toEqual([]);
  });

  it("busca vazia lista as telas e termo sem tela não inventa resultado", () => {
    expect(quickSearch(groups, "  ")).toHaveLength(3);
    expect(quickSearch(groups, "inexistente")).toEqual([]);
  });

  it("respeita o limite", () => {
    expect(quickSearch(groups, "", 2)).toHaveLength(2);
  });
});

describe("telas recentes da busca rápida", () => {
  it("mais recente primeiro, sem repetir e com teto", () => {
    expect(addRecentScreen(["a", "b"], "b")).toEqual(["b", "a"]);
    expect(addRecentScreen(["a", "b", "c", "d", "e"], "f")).toEqual(["f", "a", "b", "c", "d"]);
    expect(addRecentScreen(["a"], "")).toEqual(["a"]);
  });

  it("lista salva inválida vira vazia, sem quebrar a abertura", () => {
    expect(parseRecentScreens(null)).toEqual([]);
    expect(parseRecentScreens("não é json")).toEqual([]);
    expect(parseRecentScreens('{"a":1}')).toEqual([]);
    expect(parseRecentScreens('["instagram", 3, "instagram", "relatorios"]')).toEqual([
      "instagram",
      "relatorios",
    ]);
  });

  it("recente só volta se a tela segue permitida e existente", () => {
    const permitted = [groups[1]!]; // só Mídias: Relatórios fora do escopo
    expect(
      recentScreenResults(permitted, ["relatorios", "instagram", "sumiu"]).map((r) => r.item.id),
    ).toEqual(["instagram"]);
    expect(recentScreenResults(groups, ["experimentos", "instagram"]).map((r) => r.item.id)).toEqual([
      "experimentos",
      "instagram",
    ]);
  });
});
