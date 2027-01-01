import { describe, expect, it } from "vitest";
import { buildViewUrl, parseViewLink } from "@/lib/bi/view-link";

const BRANDS = ["sinal", "micheleto-growth", "consullex"];
const NOW = new Date(2026, 11, 31, 23, 32);

describe("link da visão atual (empresa e período)", () => {
  it("monta e relê o mesmo recorte, preservando caminho e outros parâmetros", () => {
    const url = buildViewUrl("https://sinal-tawny.vercel.app/marca/sinal/resumo?utm_source=x#topo", {
      brandId: "micheleto-growth",
      period: { key: "7d" },
    });
    expect(url).toContain("/marca/sinal/resumo?");
    expect(url).toContain("empresa=micheleto-growth");
    expect(url).toContain("periodo=7d");
    expect(url).toContain("utm_source=x");
    expect(url.endsWith("#topo")).toBe(true);
    expect(parseViewLink(new URL(url).search, BRANDS, NOW)).toEqual({
      brandId: "micheleto-growth",
      period: { key: "7d" },
    });
  });

  it("período personalizado vai e volta com as datas do calendário local", () => {
    const from = new Date(2026, 11, 1);
    const to = new Date(2026, 11, 15);
    const url = buildViewUrl("https://sinal-tawny.vercel.app/", {
      brandId: "sinal",
      period: { key: "custom", range: { from, to } },
    });
    expect(url).toContain("periodo=custom");
    expect(url).toContain("de=2026-12-01");
    expect(url).toContain("ate=2026-12-15");
    const parsed = parseViewLink(new URL(url).search, BRANDS, NOW);
    expect(parsed.period?.range?.from.getTime()).toBe(from.getTime());
    expect(parsed.period?.range?.to.getTime()).toBe(to.getTime());
  });

  it("trocar para período simples apaga as datas antigas do link", () => {
    const url = buildViewUrl(
      "https://sinal-tawny.vercel.app/?empresa=sinal&periodo=custom&de=2026-12-01&ate=2026-12-15",
      { brandId: "sinal", period: { key: "30d" } },
    );
    expect(url).toContain("periodo=30d");
    expect(url).not.toContain("de=");
    expect(url).not.toContain("ate=");
  });

  it("ignora empresa desconhecida, período desconhecido e data impossível", () => {
    expect(parseViewLink("?empresa=outra&periodo=sempre", BRANDS, NOW)).toEqual({});
    expect(
      parseViewLink("?periodo=custom&de=2026-02-31&ate=2026-03-01", BRANDS, NOW),
    ).toEqual({});
    expect(
      parseViewLink("?periodo=custom&de=2026-12-15&ate=2026-12-01", BRANDS, NOW),
    ).toEqual({});
    expect(
      parseViewLink("?periodo=custom&de=2026-12-01&ate=2027-01-15", BRANDS, NOW),
    ).toEqual({});
  });

  it("link nunca carrega dado, token ou sessão, só empresa e período", () => {
    const url = new URL(
      buildViewUrl("https://sinal-tawny.vercel.app/", {
        brandId: "consullex",
        period: { key: "quarter" },
      }),
    );
    expect([...url.searchParams.keys()].sort()).toEqual(["empresa", "periodo"]);
  });
});
