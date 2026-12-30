import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  detectInstallPlatform,
  installInstructions,
  isStandaloneDisplay,
  serviceWorkerUrl,
  shouldRegisterServiceWorker,
} from "@/lib/bi/pwa";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
const sw = readFileSync("public/sw.js", "utf8");
const offline = readFileSync("public/offline.html", "utf8");
const icon = readFileSync("public/icon.svg", "utf8");
const root = readFileSync("src/routes/__root.tsx", "utf8");
const bottomNav = readFileSync("src/components/bi/mobile-bottom-nav.tsx", "utf8");
const installApp = readFileSync("src/components/bi/install-app.tsx", "utf8");
const authState = readFileSync("src/components/bi/auth-state.tsx", "utf8");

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

  it("plataforma da instrução: iPhone, iPad disfarçado de Mac, Android e resto", () => {
    expect(detectInstallPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(
      "ios",
    );
    expect(detectInstallPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(detectInstallPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(
      "other",
    );
    expect(detectInstallPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9)")).toBe("android");
    expect(detectInstallPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("other");
  });

  it("instrução curta por plataforma, sem loja e sem promessa inventada", () => {
    const ios = installInstructions("ios");
    expect(ios).toHaveLength(1);
    expect(ios[0]!.steps.join(" ")).toContain("Adicionar à Tela de Início");
    const android = installInstructions("android");
    expect(android).toHaveLength(1);
    expect(android[0]!.steps.join(" ")).toContain("Instalar app");
    expect(installInstructions("other")).toHaveLength(2);
    for (const group of [...ios, ...android]) {
      expect(group.steps.length).toBeLessThanOrEqual(3);
      expect(group.steps.join(" ")).not.toMatch(/Play Store|App Store|grátis para sempre/i);
    }
  });

  it("já instalado é standalone do navegador ou o sinal do iOS", () => {
    expect(isStandaloneDisplay(true)).toBe(true);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(false, false)).toBe(false);
    expect(isStandaloneDisplay(false, undefined)).toBe(false);
  });

  it("menu inferior mobile tem Baixar app visível, acessível e sem overflow", () => {
    expect(root).toContain("MobileBottomNav");
    expect(bottomNav).toContain('aria-label="Navegação inferior"');
    expect(bottomNav).toContain("Baixar app");
    expect(bottomNav).toContain("Instalado");
    expect(bottomNav).toContain("md:hidden");
    // Alvo de toque de 56px de altura e 48px+ de largura, rótulo truncado.
    expect(bottomNav).toContain("min-h-14");
    expect(bottomNav).toContain("min-w-12");
    expect(bottomNav).toContain("truncate");
    expect(bottomNav).toContain("safe-area-inset-bottom");
    expect(bottomNav).toContain("aria-current");
    // Ícone próprio do lucide, sem emoji no botão.
    expect(bottomNav).toContain("Download");
    expect(bottomNav).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    // Conteúdo não fica atrás da barra no celular.
    expect(root).toContain("pb-[calc(4.5rem+env(safe-area-inset-bottom))]");
  });

  it("instala pelo convite do navegador e vira Instalado depois", () => {
    expect(installApp).toContain("beforeinstallprompt");
    expect(installApp).toContain("appinstalled");
    expect(installApp).toContain("promptEvent.prompt()");
    expect(installApp).toContain("userChoice");
    expect(installApp).toContain("display-mode: standalone");
    expect(installApp).toContain("SinalMark");
    // Quem chega pelo link vê o Baixar app já na tela de entrada.
    expect(authState).toContain("InstallAppButton");
  });

  it("head liga manifest, theme-color e ícone SVG que existe no repo", () => {
    expect(root).toContain("manifest.webmanifest");
    expect(root).toContain("theme-color");
    expect(root).toContain("#07182E");
    expect(root).toContain("icon.svg");
    expect(root).toContain("registerServiceWorker");
  });
});
