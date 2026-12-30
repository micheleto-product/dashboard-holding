import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync("src/styles.css", "utf8").toLowerCase();
const root = readFileSync("src/routes/__root.tsx", "utf8");
const errorPage = readFileSync("src/lib/error-page.ts", "utf8");
const kpiCard = readFileSync("src/components/bi/kpi-card.tsx", "utf8");
const button = readFileSync("src/components/ui/button.tsx", "utf8");
const growthView = readFileSync("src/routes/growth.$view.tsx", "utf8");
const robots = readFileSync("public/robots.txt", "utf8");

describe("Brand Guideline Sinal (19/12/2026)", () => {
  it("usa a paleta decidida: azul profundo, azul sinal e verde leve", () => {
    expect(styles).toContain("#07182e");
    expect(styles).toContain("#1d6fe0");
    expect(styles).toContain("#7fe3b1");
  });

  it("usa Sora em títulos/números e Inter em texto, sem Geist", () => {
    expect(styles).toContain('"sora"');
    expect(styles).toContain('"inter"');
    expect(styles).not.toContain("geist");
    expect(root).toContain("family=Inter");
    expect(root).toContain("family=Sora");
    expect(root).not.toContain("Geist");
  });

  it("página de erro fala pt-BR e não promete lançamento", () => {
    expect(errorPage).toContain('lang="pt-BR"');
    expect(root).toContain("produção aberta");
  });
  it("número de decisão do KPI tem pelo menos 32 px e toque mínimo de 44 px", () => {
    expect(kpiCard).toContain("text-[2rem]");
    expect(button).toContain("min-h-11");
    expect(button).toContain("h-11 w-11");
  });

  it("legenda do mapa de calor mobile não fica abaixo de 11 px", () => {
    expect(growthView).not.toContain("text-[10px]");
  });

  it("compartilhamento usa a logo nova e robots protege login e API", () => {
    expect(root).toContain("og:image");
    expect(root).toContain("og-image.png");
    // Ícone do navegador: SVG oficial + PNG 192/512 + favicon.ico gerados
    // da mesma geometria (30/12/2026); og-image.png existe em public/.
    expect(root).toContain("icon.svg");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Disallow: /contas");
  });
});
