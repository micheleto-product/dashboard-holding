import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { serviceWorkerUrl, shouldRegisterServiceWorker } from "@/lib/bi/pwa";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
const sw = readFileSync("public/sw.js", "utf8");
const offline = readFileSync("public/offline.html", "utf8");
const icon = readFileSync("public/icon.svg", "utf8");
const root = readFileSync("src/routes/__root.tsx", "utf8");

describe("PWA do Sinal (instalável, lojas, offline honesto)", () => {
  it("manifest vendável e honesto: standalone, pt-BR, sem promessa de lançamento", () => {
    expect(manifest.name).toContain("Sinal");
    expect(manifest.short_name).toBe("Sinal");
    expect(manifest.lang).toBe("pt-BR");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#07182E");
    expect(manifest.background_color).toBe("#07182E");
    expect(manifest.description).toContain("produção aberta");
    expect(manifest.description).not.toMatch(/lançad[oa]|assinatura|grátis para sempre/i);
    // Caminhos relativos: mesmo manifest na Vercel (/) e no Pages (/dashboard-holding/).
    expect(manifest.start_url).toBe(".");
    expect(manifest.scope).toBe(".");
    const purposes = manifest.icons.map((i: { purpose: string }) => i.purpose);
    expect(purposes).toContain("any");
    expect(purposes).toContain("maskable");
    const srcs = manifest.icons.map((i: { src: string }) => i.src);
    expect(srcs).toContain("icon-192.png");
    expect(srcs).toContain("icon-512.png");
    expect(srcs).toContain("icon-maskable-512.png");
  });

  it("ícone maskable usa a logo oficial clara sobre azul profundo, com margem", () => {
    expect(icon).toContain("#07182E");
    expect(icon).toContain("Logo própria do Sinal");
    expect(icon).not.toContain("M de growth");
    expect(icon).toContain("#1D6FE0");
    expect(icon).toContain("#7FE3B1");
    expect(icon).toContain('viewBox="0 0 512 512"');
  });

  it("service worker nunca cacheia dado, API ou sessão; offline é honesto", () => {
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain("offline.html");
    expect(sw).not.toContain("/api/");
    // Só a casca pública entra em cache; nada de rota do app ou resposta logada.
    expect(sw).toContain('"icon-192.png"');
    expect(sw).toContain('"icon-512.png"');
    expect(offline).toContain("Sem conexão");
    expect(offline).toContain("não guarda dado");
    expect(offline).toContain('lang="pt-BR"');
  });

  it("registro só em produção segura com suporte, escopo pelo BASE_URL", () => {
    const ok = { prod: true, secureContext: true, hasServiceWorker: true, baseUrl: "/" };
    expect(shouldRegisterServiceWorker(ok)).toBe(true);
    expect(shouldRegisterServiceWorker({ ...ok, prod: false })).toBe(false);
    expect(shouldRegisterServiceWorker({ ...ok, secureContext: false })).toBe(false);
    expect(shouldRegisterServiceWorker({ ...ok, hasServiceWorker: false })).toBe(false);
    expect(serviceWorkerUrl("/")).toBe("/sw.js");
    expect(serviceWorkerUrl("/dashboard-holding/")).toBe("/dashboard-holding/sw.js");
    expect(serviceWorkerUrl("/dashboard-holding")).toBe("/dashboard-holding/sw.js");
  });

  it("head liga manifest, theme-color e ícone SVG que existe no repo", () => {
    expect(root).toContain("manifest.webmanifest");
    expect(root).toContain("theme-color");
    expect(root).toContain("#07182E");
    expect(root).toContain("icon.svg");
    expect(root).toContain("registerServiceWorker");
  });
});
