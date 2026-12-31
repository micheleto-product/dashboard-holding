import { describe, expect, it } from "vitest";
import {
  LINKEDIN_API_PATHS,
  ONE_TOUCH_CONNECTORS,
  isLinkedInAuthorizeUrl,
  linkedInMetricRows,
  linkedInStatusLabel,
  parseLinkedInSnapshot,
  GOOGLE_API_PATHS,
  googleMetricRows,
  googleStatusLabel,
  isGoogleAuthorizeUrl,
  parseGoogleSnapshot,
  META_API_PATHS,
  isMetaAuthorizeUrl,
  metaMetricCards,
  metaMetricRows,
  metaStatusLabel,
  parseMetaSnapshot,
  TIKTOK_API_PATHS,
  isTikTokAuthorizeUrl,
  parseTikTokSnapshot,
  tiktokMetricRows,
  tiktokStatusLabel,
  CRM_API_PATHS,
  crmMetricRows,
  crmStatusLabel,
  parseCrmSnapshot,
  snapshotFreshness,
} from "@/lib/bi/one-touch-connectors";

describe("lista de integrações sucinta", () => {
  it("cada plataforma separada, só nome e uma informação curta", () => {
    expect(ONE_TOUCH_CONNECTORS.map((c) => c.id)).toEqual([
      "linkedin",
      "instagram",
      "facebook",
      "meta-ads",
      "ga4",
      "search-console",
      "google-ads",
      "youtube",
      "tiktok",
      "whatsapp",
      "crm",
    ]);
    for (const c of ONE_TOUCH_CONNECTORS) {
      expect(Object.keys(c).sort()).toEqual(["id", "info", "name", "state"]);
      expect(c.info.length).toBeLessThanOrEqual(30);
      expect(c.info).not.toMatch(/token|senha|permiss|autoriz/i);
    }
  });

  it("LinkedIn, Google, Meta, TikTok e CRM gratuitos ao vivo; demais em preparação, sem fingir conexão", () => {
    const live = ONE_TOUCH_CONNECTORS.filter((c) => c.state === "live").map((c) => c.id);
    expect(live).toEqual([
      "linkedin",
      "instagram",
      "facebook",
      "meta-ads",
      "ga4",
      "search-console",
      "google-ads",
      "youtube",
      "tiktok",
      "crm",
    ]);
    for (const c of ONE_TOUCH_CONNECTORS.filter((c) => !live.includes(c.id))) {
      expect(c.state).toBe("prepared");
    }
  });

  it("caminhos da API não repetem /api (base já termina em /api)", () => {
    expect(LINKEDIN_API_PATHS).toEqual({
      status: "/status",
      start: "/auth/linkedin/start",
      disconnect: "/disconnect/linkedin",
      metrics: "/metrics/linkedin?brand=micheleto-growth",
      sync: "/sync/linkedin",
    });
    for (const path of Object.values(LINKEDIN_API_PATHS)) {
      expect(`/api${path}`).not.toContain("/api/api");
    }
  });

  it("só aceita a tela oficial do LinkedIn como destino", () => {
    expect(
      isLinkedInAuthorizeUrl(
        "https://www.linkedin.com/oauth/v2/authorization?response_type=code&state=abc",
      ),
    ).toBe(true);
    expect(
      isLinkedInAuthorizeUrl(
        "https://linkedin.com.evil.example/oauth/v2/authorization?response_type=code&state=abc",
      ),
    ).toBe(false);
    expect(
      isLinkedInAuthorizeUrl(
        "http://www.linkedin.com/oauth/v2/authorization?response_type=code&state=abc",
      ),
    ).toBe(false);
    expect(
      isLinkedInAuthorizeUrl("https://www.linkedin.com/oauth/v2/authorization?response_type=code"),
    ).toBe(false);
    expect(isLinkedInAuthorizeUrl(null)).toBe(false);
  });

  it("estado curto e honesto: verificando, ativação pendente, não conectado e conectado", () => {
    expect(linkedInStatusLabel(null)).toEqual({ label: "Verificando", tone: "neutral" });
    expect(
      linkedInStatusLabel({
        configured: false,
        connected: false,
        memberName: null,
        tokenExpiresAt: null,
      }).label,
    ).toBe("Ativação pendente");
    expect(
      linkedInStatusLabel({
        configured: true,
        connected: false,
        memberName: null,
        tokenExpiresAt: null,
      }).label,
    ).toBe("Não conectado");
    expect(
      linkedInStatusLabel({
        configured: true,
        connected: true,
        memberName: "Guilherme Micheleto",
        tokenExpiresAt: null,
      }),
    ).toEqual({ label: "Conectado", tone: "success" });
    // Falha ao conferir nunca vira "Não conectado" fingido.
    expect(
      linkedInStatusLabel({
        configured: false,
        connected: false,
        memberName: null,
        tokenExpiresAt: null,
        unknown: true,
      }).label,
    ).toBe("Não consegui conferir");
  });

  it("snapshot real: identidade e métricas presentes; ausência não vira zero", () => {
    const snap = parseLinkedInSnapshot({
      fetchedAt: "2026-12-30T03:30:00.000Z",
      member: { name: "Guilherme Micheleto" },
      analyticsApproved: false,
      metrics: { followers: 120, impressions: null, likes: "9" },
    });
    expect(snap?.memberName).toBe("Guilherme Micheleto");
    expect(snap?.analyticsApproved).toBe(false);
    expect(linkedInMetricRows(snap)).toEqual([{ label: "Seguidores da página", value: 120 }]);
    expect(parseLinkedInSnapshot({ fetchedAt: "não é data" })).toBeNull();
    expect(parseLinkedInSnapshot(null)).toBeNull();
    expect(linkedInMetricRows(null)).toEqual([]);
  });

  it("Google: caminhos sem /api duplicado e só tela oficial do Google", () => {
    for (const path of Object.values(GOOGLE_API_PATHS)) {
      expect(`/api${path}`).not.toContain("/api/api");
    }
    expect(
      isGoogleAuthorizeUrl(
        "https://accounts.google.com/o/oauth2/v2/auth?response_type=code&state=abc",
      ),
    ).toBe(true);
    expect(
      isGoogleAuthorizeUrl(
        "https://accounts.google.com.evil.example/o/oauth2/v2/auth?response_type=code&state=abc",
      ),
    ).toBe(false);
    expect(isGoogleAuthorizeUrl(null)).toBe(false);
  });

  it("Google: estado honesto e métrica ausente fora, nunca zero", () => {
    const base = {
      configured: true,
      connected: true,
      accountEmail: "a@b.com",
      accountName: null,
      selection: {},
      adsReady: false,
    };
    expect(googleStatusLabel("ga4", { ...base, configured: false }).label).toBe(
      "Ativação pendente",
    );
    expect(googleStatusLabel("ga4", { ...base, connected: false }).label).toBe("Não conectado");
    expect(googleStatusLabel("ga4", base).label).toBe("Escolher conta");
    expect(googleStatusLabel("google-ads", base).label).toBe("Aguardando token do Ads");
    expect(
      googleStatusLabel("ga4", { ...base, selection: { ga4PropertyName: "Sinal site" } }),
    ).toEqual({ label: "Conectado", tone: "success" });
    const snap = parseGoogleSnapshot({
      fetchedAt: "2026-12-30T04:00:00.000Z",
      period: "Últimos 28 dias",
      metrics: { ga4: { sessions: 42, users: null }, youtube: null },
    });
    expect(googleMetricRows("ga4", snap)).toEqual([{ label: "Sessões", value: 42 }]);
    expect(googleMetricRows("youtube", snap)).toEqual([]);
    expect(parseGoogleSnapshot(null)).toBeNull();
  });
});

describe("Meta gratuita em um toque", () => {
  it("caminhos não repetem /api e só aceita a tela oficial da Meta", () => {
    for (const path of Object.values(META_API_PATHS)) {
      expect(`/api${path}`).not.toContain("/api/api");
    }
    expect(
      isMetaAuthorizeUrl(
        "https://www.facebook.com/v21.0/dialog/oauth?response_type=code&state=abc",
      ),
    ).toBe(true);
    expect(
      isMetaAuthorizeUrl(
        "https://facebook.com.evil.example/v21.0/dialog/oauth?response_type=code&state=abc",
      ),
    ).toBe(false);
  });

  it("estado honesto e número só real", () => {
    const base = {
      configured: true,
      connected: true,
      accountEmail: null,
      accountName: "Dono",
      selection: {},
    };
    expect(metaStatusLabel("instagram", { ...base, configured: false }).label).toBe(
      "Ativação pendente",
    );
    expect(metaStatusLabel("instagram", base).label).toBe("Escolher conta");
    expect(
      metaStatusLabel("instagram", {
        ...base,
        selection: { instagramId: "1", instagramName: "@sinal" },
      }).label,
    ).toBe("Conectado");
    const snap = parseMetaSnapshot({
      fetchedAt: "2026-12-30T01:00:00.000Z",
      period: "Últimos 28 dias",
      metrics: { instagram: { followers: 80, reach28d: null, posts: 12 } },
    });
    expect(metaMetricRows("instagram", snap)).toEqual([
      { label: "Seguidores", value: 80 },
      { label: "Publicações", value: 12 },
    ]);
    // Página do canal: ausência vira null ("Sem dado"), nunca zero nem demo.
    expect(metaMetricCards("instagram", snap)).toEqual([
      { label: "Seguidores", value: 80 },
      { label: "Alcance (28 dias)", value: null },
      { label: "Publicações", value: 12 },
    ]);
    expect(metaMetricCards("instagram", null).every((c) => c.value === null)).toBe(true);
  });
});

describe("TikTok gratuito em um toque", () => {
  it("caminhos não repetem /api e só aceita a tela oficial do TikTok", () => {
    for (const path of Object.values(TIKTOK_API_PATHS)) {
      expect(`/api${path}`).not.toContain("/api/api");
    }
    expect(
      isTikTokAuthorizeUrl(
        "https://www.tiktok.com/v2/auth/authorize/?client_key=abc&scope=user.info.basic&response_type=code&state=xyz",
      ),
    ).toBe(true);
    expect(
      isTikTokAuthorizeUrl(
        "https://tiktok.com.evil.example/v2/auth/authorize/?client_key=abc&response_type=code&state=xyz",
      ),
    ).toBe(false);
    expect(
      isTikTokAuthorizeUrl(
        "https://www.tiktok.com/v2/auth/authorize/?response_type=code&state=xyz",
      ),
    ).toBe(false);
    expect(isTikTokAuthorizeUrl(null)).toBe(false);
  });

  it("estado honesto e número só real, zero explícito fica zero", () => {
    const base = { configured: true, connected: true, accountName: "Sinal" };
    expect(tiktokStatusLabel(null).label).toBe("Verificando");
    expect(tiktokStatusLabel({ ...base, configured: false, connected: false }).label).toBe(
      "Ativação pendente",
    );
    expect(tiktokStatusLabel({ ...base, connected: false }).label).toBe("Não conectado");
    expect(tiktokStatusLabel(base)).toEqual({ label: "Conectado", tone: "success" });
    const snap = parseTikTokSnapshot({
      fetchedAt: "2026-12-30T01:00:00.000Z",
      period: "Perfil na leitura e soma dos últimos vídeos lidos",
      accountName: "Sinal",
      metrics: { tiktok: { followers: 0, following: null, recentViews: 100, videosRead: 2 } },
    });
    expect(tiktokMetricRows(snap)).toEqual([
      { label: "Seguidores", value: 0 },
      { label: "Vídeos lidos nesta leitura", value: 2 },
      { label: "Visualizações nos vídeos lidos", value: 100 },
    ]);
    expect(parseTikTokSnapshot(null)).toBeNull();
    expect(tiktokMetricRows(null)).toEqual([]);
  });
});

describe("CRM gratuito via webhook", () => {
  it("caminhos sem repetir /api e estado honesto", () => {
    for (const path of Object.values(CRM_API_PATHS)) {
      expect(`/api${path}`).not.toContain("/api/api");
    }
    expect(crmStatusLabel(null).label).toBe("Verificando");
    expect(crmStatusLabel({ configured: true, connected: false, sourceName: null }).label).toBe(
      "Não conectado",
    );
    expect(
      crmStatusLabel({ configured: true, connected: true, sourceName: null, lastEventAt: null })
        .label,
    ).toBe("Aguardando primeiro evento");
    expect(
      crmStatusLabel({
        configured: true,
        connected: true,
        sourceName: "CRM",
        lastEventAt: "2026-12-30T02:00:00.000Z",
      }).label,
    ).toBe("Conectado");
  });

  it("só número real: contador nunca recebido fica de fora", () => {
    const snapshot = parseCrmSnapshot({
      fetchedAt: "2026-12-30T02:00:00.000Z",
      period: "Desde a conexão do CRM",
      sourceName: "CRM Teste",
      metrics: {
        crm: {
          leads: 3,
          dealsCreated: null,
          dealsWon: 1,
          dealsLost: null,
          revenueWon: 2000,
          events: 4,
        },
      },
    });
    expect(crmMetricRows(snapshot)).toEqual([
      { label: "Leads recebidos", value: 3 },
      { label: "Negócios ganhos", value: 1 },
      { label: "Receita ganha (R$)", value: 2000 },
    ]);
    expect(parseCrmSnapshot({ fetchedAt: "não é data" })).toBeNull();
    expect(crmMetricRows(null)).toEqual([]);
  });
});

describe("frescor da leitura", () => {
  const now = Date.parse("2026-12-31T13:00:00.000Z");
  it("leitura recente não é desatualizada; velha é sinalizada", () => {
    expect(snapshotFreshness("2026-12-31T12:59:30.000Z", now)).toEqual({ label: "agora há pouco", stale: false });
    expect(snapshotFreshness("2026-12-31T10:00:00.000Z", now)).toEqual({ label: "há 3 h", stale: false });
    expect(snapshotFreshness("2026-12-29T13:00:00.000Z", now)).toEqual({ label: "há 2 dias", stale: true });
  });
  it("data inválida, ausente ou futura não inventa frescor", () => {
    expect(snapshotFreshness(null, now)).toBeNull();
    expect(snapshotFreshness("não é data", now)).toBeNull();
    expect(snapshotFreshness("2027-01-01T13:00:00.000Z", now)).toBeNull();
  });
});
