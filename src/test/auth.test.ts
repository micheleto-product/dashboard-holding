import { describe, expect, it } from "vitest";
import { PRESENTATION_USERS, PRIMARY_OWNER_EMAIL, canViewBrand, canViewSection, dedupeAccounts, normalizeUser, parseAccounts, parseSession, resolveApiUrl } from "@/lib/bi/auth";
import { scopeDatasetForUser } from "@/lib/bi/growth-data";
import { formatDelta, formatValue } from "@/lib/bi/format";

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
    for (const s of ["facebook", "instagram", "linkedin", "tiktok"])
      expect(canViewSection(gestor, s)).toBe(true);
    for (const s of ["site-seo", "meta-ads", "revops", "eventos"])
      expect(canViewSection(gestor, s)).toBe(false);
    expect(gestor.brands).toEqual(["*"]);
  });
  it("diretor de marketing e CEO veem tudo", async () => {
    const { canViewSection } = await import("@/lib/bi/auth");
    for (const id of ["diretor-marketing", "ceo", "guilherme-owner"]) {
      const u = PRESENTATION_USERS.find((x) => x.id === id)!;
      for (const s of ["facebook", "site-seo", "meta-ads", "revops"])
        expect(canViewSection(u, s)).toBe(true);
    }
  });
});

describe("contas ligadas à holding e níveis de acesso", () => {
  it("administrador cria produção só mídias, sem exportar nem mexer", async () => {
    const {
      buildAccount,
      canEditData,
      canExport,
      canManageAccounts,
      canUseReports,
      validateAccountInput,
    } = await import("@/lib/bi/auth");
    const admin = PRESENTATION_USERS.find((u) => u.id === "guilherme-owner")!;
    expect(admin.accessLevel).toBe("admin");
    expect(canManageAccounts(admin)).toBe(true);
    const input = {
      name: "Ana Produção",
      email: "ana@empresa.com",
      role: "channel-coordinator" as const,
      accessLevel: "production" as const,
      brands: ["*"],
      channels: ["midias"],
    };
    expect(validateAccountInput(input, PRESENTATION_USERS, admin)).toBeNull();
    const account = buildAccount(input, admin, "ana");
    expect(account.holdingId).toBe(admin.holdingId);
    expect(canExport(account)).toBe(false);
    expect(canEditData(account)).toBe(false);
    expect(canUseReports(account)).toBe(false);
  });
  it("exportação exporta só escopo, visualizador não exporta, coadmin não cria admin", async () => {
    const {
      buildAccount,
      canCreateAccessLevel,
      canExport,
      canViewBrand,
      canViewGrowthChannel,
      canViewSection,
    } = await import("@/lib/bi/auth");
    const admin = PRESENTATION_USERS[0]!;
    const exporter = buildAccount(
      {
        name: "Bia",
        email: "bia@empresa.com",
        role: "channel-manager",
        accessLevel: "exporter",
        brands: ["sinal"],
        channels: ["midias"],
      },
      admin,
      "bia",
    );
    expect(canExport(exporter)).toBe(true);
    expect(canViewSection(exporter, "instagram")).toBe(true);
    expect(canViewSection(exporter, "site-seo")).toBe(false);
    expect(canViewBrand(exporter, "sinal")).toBe(true);
    expect(canViewBrand(exporter, "nexo")).toBe(false);
    expect(canViewGrowthChannel(exporter, "sociais")).toBe(true);
    expect(canViewGrowthChannel(exporter, "email")).toBe(false);
    const viewer = { ...exporter, accessLevel: "viewer" as const };
    expect(canExport(viewer)).toBe(false);
    const coAdmin = PRESENTATION_USERS.find((u) => u.id === "diretor-marketing")!;
    expect(coAdmin.accessLevel).toBe("co-admin");
    expect(canCreateAccessLevel(coAdmin, "production")).toBe(true);
    expect(canCreateAccessLevel(coAdmin, "admin")).toBe(false);
    expect(canCreateAccessLevel(coAdmin, "co-admin")).toBe(false);
  });
  it("e-mail duplicado na mesma holding é recusado", async () => {
    const { validateAccountInput } = await import("@/lib/bi/auth");
    const admin = PRESENTATION_USERS[0]!;
    expect(
      validateAccountInput(
        {
          name: "Outro",
          email: admin.email,
          role: "viewer" as never,
          accessLevel: "viewer",
          brands: ["*"],
          channels: ["*"],
        },
        PRESENTATION_USERS,
        admin,
      ),
    ).toContain("Já existe");
  });
});


describe("resolveApiUrl", () => {
  it("na Vercel usa API mesma origem /api", () => {
    expect(resolveApiUrl(undefined, "sinal-tawny.vercel.app")).toBe("/api");
  });
  it("no GitHub Pages não finge back-end", () => {
    expect(resolveApiUrl(undefined, "micheleto-product.github.io")).toBeUndefined();
  });
  it("variável explícita vence", () => {
    expect(resolveApiUrl("https://api.exemplo.com/", "sinal-tawny.vercel.app")).toBe("https://api.exemplo.com");
  });
});

describe("escopo fail-closed", () => {
  it("gestor de canal sem canais liberados não vê nada", () => {
    const gestor = normalizeUser({ ...PRESENTATION_USERS.find((u) => u.id === "gestor-midias")!, brands: [], channels: [] });
    expect(gestor.channels).toEqual([]);
    expect(canViewSection(gestor, "linkedin")).toBe(false);
    expect(canViewBrand(gestor, "sinal")).toBe(false);
  });
  it("dono sem escopo explícito mantém visão total", () => {
    const dono = normalizeUser({ ...PRESENTATION_USERS[0]!, brands: [], channels: [] });
    expect(dono.channels).toEqual(["*"]);
  });
});

describe("conta única do Dono", () => {
  it("principal é micheleto.ux@outlook.com e alias antigo não duplica", () => {
    const owner = PRESENTATION_USERS.find((u) => u.role === "owner")!;
    expect(owner.email).toBe(PRIMARY_OWNER_EMAIL);
    const alias = { ...owner, id: "conta-antiga", email: "micheleto.mkt@outlook.com" };
    const accounts = dedupeAccounts([alias, owner, { ...owner, id: "outra", email: "guilherme@micheleto.company" }]);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ id: "guilherme-owner", name: "Guilherme Micheleto", email: PRIMARY_OWNER_EMAIL, role: "owner", accessLevel: "admin" });
    expect(parseAccounts(JSON.stringify([alias, owner]))).toHaveLength(1);
  });
});

describe("escopo do dataset na origem", () => {
  it("gestor de mídias de uma empresa não recebe fato nem receita fora do escopo", () => {
    const gestor = {
      ...PRESENTATION_USERS.find((u) => u.id === "gestor-midias")!,
      brands: ["sinal"],
    };
    const fact = (brandId: string, channelId: string) => ({
      date: "2026-12-16", brandId, channelId, subchannelId: "s1", platform: "Teste",
      nature: "orgânico" as const, campaign: "Teste", metricId: "leads", value: 10,
      source: "teste", version: "teste",
    });
    const scoped = scopeDatasetForUser(
      {
        facts: [fact("sinal", "sociais"), fact("sinal", "paga"), fact("nexo", "sociais")],
        revenue: [{ date: "2026-12-16", brandId: "sinal", value: 1000, source: "CRM" }],
        mode: "import", version: "teste",
      },
      gestor,
    );
    expect(scoped.facts).toHaveLength(1);
    expect(scoped.facts[0]).toMatchObject({ brandId: "sinal", channelId: "sociais" });
    // Receita sem canal não vaza total para conta restrita a canal.
    expect(scoped.revenue).toEqual([]);
    expect(scopeDatasetForUser({ facts: [fact("sinal", "sociais")], revenue: [], mode: "sample", version: "t" }, null).facts).toEqual([]);
  });
  it("ausência não vira zero na formatação", () => {
    expect(formatValue(Number.NaN, "currency")).toBe("Sem dado");
    expect(formatValue(Number.POSITIVE_INFINITY, "percent")).toBe("Sem dado");
    expect(formatDelta(Number.NaN)).toBe("Sem dado");
    expect(formatValue(0, "currency")).toContain("0");
  });
});
