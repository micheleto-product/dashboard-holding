import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReportSvg, buildWhatsAppText, type ReportSummary } from "@/lib/bi/report-export";

if (!existsSync("public/icon-512.png")) {
  execFileSync("node", ["scripts/generate-brand-assets.mjs"], { stdio: "inherit" });
}
const read = (path: string) => readFileSync(path, "utf8");
const pngSize = (path: string) => {
  const bytes = readFileSync(path);
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

const summary: ReportSummary = {
  title: "Relatório de Growth",
  periodLabel: "01/12/2026 a 30/12/2026",
  generatedLabel: "30/12/2026, 02:00",
  originLabel: "Dados importados nesta sessão",
  isDemo: false,
  records: 3,
  brands: ["Sinal"],
  channelsCovered: 2,
  coverageLabel: "4 de 30 métricas com dado no recorte",
  kpis: [{ label: "Leads", value: "70", hasData: true }],
  topChannels: [{ name: "Mídia Paga", detail: "investimento: R$ 1.000" }],
};

describe("logo própria do Sinal em todas as superfícies", () => {
  it("símbolo é barras de sinal + linha de decisão, sem o M da holding", () => {
    const icon = read("public/icon.svg");
    expect(icon).toContain("Logo própria do Sinal");
    expect(icon).toContain("linha de decisão");
    expect(icon).toContain("#1D6FE0");
    expect(icon).toContain("#22B8CF");
    expect(icon).toContain("#7FE3B1");
    expect(icon).toContain('viewBox="0 0 512 512"');
    const component = read("src/components/bi/sinal-logo.tsx");
    expect(component).toContain("SinalMark");
    expect(component).toContain("Growth Intelligence");
  });

  it("login, header, sidebar, onboarding e assistente usam a logo do Sinal", () => {
    const auth = read("src/components/bi/auth-state.tsx");
    expect(auth).toContain("SinalLogo");
    expect(auth).not.toMatch(/>\s*M\s*</);
    expect(auth).not.toContain("Sinal · Micheleto Company</h1>");
    expect(read("src/components/bi/app-header.tsx")).toContain("SinalMark");
    const sidebar = read("src/components/bi/app-sidebar.tsx");
    expect(sidebar).toContain("SinalMark");
    expect(sidebar).toContain('brandId === "sinal"');
    expect(sidebar).not.toContain("rotate-45");
    expect(read("src/components/bi/onboarding-guide.tsx")).toContain("SinalMark");
    expect(read("src/routes/assistente.tsx")).toContain("SinalMark");
    expect(read("src/routes/__root.tsx")).toContain("SinalMark");
  });

  it("favicon, PWA, splash e compartilhamento apontam para arquivos reais", () => {
    expect(pngSize("public/icon-192.png")).toEqual([192, 192]);
    expect(pngSize("public/icon-512.png")).toEqual([512, 512]);
    expect(pngSize("public/icon-maskable-512.png")).toEqual([512, 512]);
    expect(pngSize("public/apple-touch-icon.png")).toEqual([180, 180]);
    expect(pngSize("public/og-image.png")).toEqual([1200, 630]);
    expect(pngSize("public/brand/feature-graphic.png")).toEqual([1024, 500]);
    for (const splash of [
      "public/splash-750x1334.png",
      "public/splash-1170x2532.png",
      "public/splash-1290x2796.png",
      "public/splash-1536x2048.png",
    ]) {
      expect(existsSync(splash)).toBe(true);
    }
    const favicon = readFileSync("public/favicon.ico");
    expect(favicon.readUInt16LE(4)).toBeGreaterThanOrEqual(4); // vários tamanhos
    const root = read("src/routes/__root.tsx");
    for (const asset of [
      "icon.svg",
      "icon-192.png",
      "icon-512.png",
      "favicon.ico",
      "apple-touch-icon.png",
      "apple-touch-startup-image",
      "og-image.png",
      "twitter:image",
    ]) {
      expect(root).toContain(asset);
    }
    expect(root).toContain('title: "Sinal · Growth Intelligence"');
    expect(root).not.toContain("Micheleto Company · Sinal");
  });

  it("manifest instala como Sinal com PNG any e maskable", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest"));
    expect(manifest.name).toBe("Sinal · Growth Intelligence");
    expect(manifest.short_name).toBe("Sinal");
    expect(manifest.icons).toContainEqual(
      expect.objectContaining({ src: "icon-192.png", sizes: "192x192", purpose: "any" }),
    );
    expect(manifest.icons).toContainEqual(
      expect.objectContaining({ src: "icon-512.png", sizes: "512x512", purpose: "any" }),
    );
    expect(manifest.icons).toContainEqual(
      expect.objectContaining({ src: "icon-maskable-512.png", purpose: "maskable" }),
    );
    const sw = read("public/sw.js");
    expect(sw).toContain("sinal-shell-v3");
    expect(sw).toContain("icon-512.png");
  });

  it("privacidade, termos, exclusão e offline mostram a logo", () => {
    for (const page of [
      "public/privacidade.html",
      "public/termos.html",
      "public/exclusao-de-conta.html",
    ]) {
      const html = read(page);
      expect(html).toContain('src="icon.svg"');
      expect(html).toContain("Growth Intelligence");
      expect(html).toContain("apple-touch-icon.png");
    }
    const offline = read("public/offline.html");
    expect(offline).toContain("Logo do Sinal");
    expect(offline).toContain("Growth Intelligence");
  });

  it("relatório PNG/PDF e texto de WhatsApp saem com a marca do Sinal", () => {
    const svg = buildReportSvg(summary);
    expect(svg).toContain('aria-label="Logo do Sinal"');
    expect(svg).toContain("GROWTH INTELLIGENCE");
    expect(svg).not.toContain("Micheleto Company");
    const text = buildWhatsAppText(summary);
    expect(text).toContain("Sinal · Growth Intelligence");
    expect(text).not.toContain("Micheleto Company");
  });

  it("materiais de marca ficam no repo com regra de não usar o M", () => {
    for (const asset of [
      "public/brand/sinal-mark.svg",
      "public/brand/sinal-mark.png",
      "public/brand/sinal-logo-dark-bg.svg",
      "public/brand/sinal-logo-light-bg.svg",
      "public/brand/sinal-brand-sheet.png",
      "public/brand/README.md",
      "scripts/generate-brand-assets.mjs",
      "scripts/brand-glyphs.json",
    ]) {
      expect(existsSync(asset)).toBe(true);
    }
    expect(read("public/brand/README.md")).toContain("Não usar o M da Micheleto Company");
    expect(read("README.md")).toContain("public/brand/sinal-logo-light-bg.svg");
  });
});
