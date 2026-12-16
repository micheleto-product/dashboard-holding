import { describe, expect, it } from "vitest";
import { PRESENTATION_USERS, canViewBrand, parseSession } from "@/lib/bi/auth";

describe("login corporativo", () => {
  it("tem dono, VP, diretor de marketing e C-Levels individuais", () => {
    const roles = PRESENTATION_USERS.map((u) => u.role);
    expect(roles).toContain("owner");
    expect(roles).toContain("vp-marketing");
    expect(roles).toContain("marketing-director");
    expect(roles).toEqual(expect.arrayContaining(["ceo", "cfo", "coo", "cto", "cmo", "cro"]));
    expect(new Set(PRESENTATION_USERS.map((u) => u.email)).size).toBe(PRESENTATION_USERS.length);
  });
  it("por hora todos veem os mesmos dados, com base para permissão futura", () => {
    for (const u of PRESENTATION_USERS) expect(canViewBrand(u, "sinal")).toBe(true);
    expect(canViewBrand({ ...PRESENTATION_USERS[0]!, brands: ["sinal"] }, "nexo")).toBe(false);
    expect(canViewBrand(null, "sinal")).toBe(false);
  });
  it("sessão expirada ou inválida não entra", () => {
    const u = PRESENTATION_USERS[0]!;
    expect(parseSession(JSON.stringify({ user: u, expiresAt: 2000 }), 1000)?.id).toBe(u.id);
    expect(parseSession(JSON.stringify({ user: u, expiresAt: 500 }), 1000)).toBeNull();
    expect(parseSession("quebrado")).toBeNull();
  });
});

describe("permissões por canal", () => {
  it("gestor de mídias vê só mídias, em todas as empresas", async () => {
    const { canViewSection, hasFullAccess } = await import("@/lib/bi/auth");
    const gestor = PRESENTATION_USERS.find((u) => u.id === "gestor-midias")!;
    expect(hasFullAccess(gestor)).toBe(false);
    for (const s of ["facebook", "instagram", "linkedin", "tiktok"]) expect(canViewSection(gestor, s)).toBe(true);
    for (const s of ["site-seo", "meta-ads", "revops", "eventos"]) expect(canViewSection(gestor, s)).toBe(false);
    expect(gestor.brands).toEqual(["*"]);
  });
  it("diretor de marketing e CEO veem tudo", async () => {
    const { canViewSection } = await import("@/lib/bi/auth");
    for (const id of ["diretor-marketing", "ceo", "guilherme-owner"]) {
      const u = PRESENTATION_USERS.find((x) => x.id === id)!;
      for (const s of ["facebook", "site-seo", "meta-ads", "revops"]) expect(canViewSection(u, s)).toBe(true);
    }
  });
});
