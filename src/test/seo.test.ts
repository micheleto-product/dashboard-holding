import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const BASE = "https://sinal-tawny.vercel.app";
const robots = readFileSync("public/robots.txt", "utf8");
const sitemap = readFileSync("public/sitemap.xml", "utf8");
const root = readFileSync("src/routes/__root.tsx", "utf8");
const articleFiles = readdirSync("public/artigos").filter(
  (f) => f.endsWith(".html") && f !== "index.html",
);

describe("SEO do Sinal (sitemap, artigos, canonical, dados estruturados)", () => {
  it("robots aponta o sitemap e protege API e áreas de login", () => {
    expect(robots).toContain(`Sitemap: ${BASE}/sitemap.xml`);
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Allow: /artigos/");
  });

  it("sitemap lista home, índice, todos os artigos e páginas legais", () => {
    expect(sitemap).toContain(`<loc>${BASE}/</loc>`);
    expect(sitemap).toContain(`<loc>${BASE}/artigos/</loc>`);
    for (const f of articleFiles) {
      expect(sitemap).toContain(`<loc>${BASE}/artigos/${f}</loc>`);
    }
    for (const p of ["privacidade.html", "termos.html", "exclusao-de-conta.html"]) {
      expect(sitemap).toContain(`<loc>${BASE}/${p}</loc>`);
      expect(existsSync(`public/${p}`)).toBe(true);
    }
    // Nada atrás de login no sitemap.
    expect(sitemap).not.toMatch(/\/api\/|\/contas|\/assistente/);
  });

  it("há pelo menos 6 artigos úteis, cada um completo para o Google", () => {
    expect(articleFiles.length).toBeGreaterThanOrEqual(6);
    for (const f of articleFiles) {
      const html = readFileSync(`public/artigos/${f}`, "utf8");
      expect(html).toContain('<html lang="pt-BR">');
      expect(html).toContain(`<link rel="canonical" href="${BASE}/artigos/${f}">`);
      expect(html).toMatch(/<meta name="description" content="[^"]{80,}">/);
      expect(html).toContain('property="og:title"');
      expect(html).toContain('property="og:image"');
      expect(html).toContain('name="twitter:card"');
      expect(html).toContain('"@type":"Article"');
      expect(html).toContain('"@type":"BreadcrumbList"');
      expect((html.match(/<h1>/g) ?? []).length).toBe(1);
      expect((html.match(/<h2>/g) ?? []).length).toBeGreaterThanOrEqual(3);
      // Medição de conversão: CTA com UTM para o app.
      expect(html).toContain("utm_source=artigo");
      expect(html).toContain("utm_medium=organico");
      // Links internos para outros artigos.
      expect((html.match(/href="[a-z0-9-]+\.html"/g) ?? []).length).toBeGreaterThanOrEqual(3);
      // Honestidade: produção aberta, sem cliente/resultado inventado.
      expect(html).toContain("produção aberta");
      expect(html).not.toMatch(/nossos clientes|case de sucesso|aumentamos|garantimos/i);
    }
  });

  it("índice de artigos lista todos e tem dados estruturados", () => {
    const index = readFileSync("public/artigos/index.html", "utf8");
    expect(index).toContain(`<link rel="canonical" href="${BASE}/artigos/">`);
    expect(index).toContain('"@type":"CollectionPage"');
    for (const f of articleFiles) expect(index).toContain(`href="${f}"`);
  });

  it("llms.txt resume o Sinal e lista todos os artigos, sem inventar resultado", () => {
    const llms = readFileSync("public/llms.txt", "utf8");
    expect(llms).toContain("# Sinal");
    expect(llms).toContain("Micheleto Company");
    expect(llms).toContain("produção aberta");
    expect(llms).toContain("Sem dado");
    for (const f of articleFiles) {
      expect(llms).toContain(`${BASE}/artigos/${f}`);
    }
    expect(llms).not.toMatch(/nossos clientes|case de sucesso|garantimos/i);
  });

  it("artigos são acessíveis no teclado e no celular, com RSS descoberto", () => {
    for (const f of [...articleFiles, "index.html"]) {
      const html = readFileSync(`public/artigos/${f}`, "utf8");
      expect(html).toContain('class="skip" href="#conteudo"');
      expect(html).toContain("Ir para o conteúdo");
      expect(html).toContain('<main id="conteudo" tabindex="-1">');
      expect(html).toContain("a:focus-visible{outline:3px solid");
      expect(html).toContain("min-height:48px");
      expect(html).toContain("prefers-reduced-motion");
      expect(html).toContain('rel="alternate" type="application/rss+xml"');
      expect(html).toContain('href="../artigos.xml"');
      expect(html).toContain('name="color-scheme" content="dark"');
    }
    for (const f of articleFiles) {
      const html = readFileSync(`public/artigos/${f}`, "utf8");
      expect(html).toMatch(/<time datetime="2026-12-\d\d">/);
      expect(html).toContain('property="article:published_time"');
    }
  });

  it("feed RSS lista todos os artigos com data e link canônico", () => {
    const rss = readFileSync("public/artigos.xml", "utf8");
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain("<language>pt-BR</language>");
    expect((rss.match(/<item>/g) ?? []).length).toBe(articleFiles.length);
    for (const f of articleFiles) {
      expect(rss).toContain(`<link>${BASE}/artigos/${f}</link>`);
    }
    expect(rss).not.toMatch(/nossos clientes|case de sucesso|garantimos/i);
  });

  it("páginas legais e offline são acessíveis e ligadas entre si", () => {
    for (const f of ["privacidade.html", "termos.html", "exclusao-de-conta.html"]) {
      const html = readFileSync(`public/${f}`, "utf8");
      expect(html).toContain('class="skip" href="#conteudo"');
      expect(html).toContain('<main id="conteudo" tabindex="-1">');
      expect(html).toContain("a:focus-visible{outline:3px solid");
      expect(html).toContain("min-height:44px");
      expect(html).toContain("prefers-reduced-motion");
      expect(html).toContain('name="color-scheme" content="dark"');
      expect(html).toContain(`<link rel="canonical" href="${BASE}/${f}">`);
      expect(html).toMatch(/<meta name="description" content="[^"]{80,}">/);
      expect(html).toContain('aria-current="page"');
      for (const other of ["privacidade.html", "termos.html", "exclusao-de-conta.html"]) {
        expect(html).toContain(`href="${other}"`);
      }
      expect((html.match(/<h1>/g) ?? []).length).toBe(1);
    }
    const offline = readFileSync("public/offline.html", "utf8");
    expect(offline).toContain('name="color-scheme" content="dark"');
    expect(offline).toContain("prefers-reduced-motion");
    expect(offline).toContain('aria-live="polite"');
    // Recarrega sozinho quando a conexão volta, sem número velho.
    expect(offline).toContain('addEventListener("online"');
    const sw = readFileSync("public/sw.js", "utf8");
    expect(sw).toContain('const CACHE = "sinal-shell-v3";');
  });

  it("app tem canonical, og:locale e dados estruturados da organização", () => {
    expect(root).toContain(`{ rel: "canonical", href: "${BASE}/" }`);
    expect(root).toContain('"og:locale"');
    expect(root).toContain("application/ld+json");
    expect(root).toContain("Micheleto Company");
  });
});
