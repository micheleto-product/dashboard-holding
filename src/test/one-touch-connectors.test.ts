import { describe, expect, it } from "vitest";
import {
  LINKEDIN_API_PATHS,
  ONE_TOUCH_CONNECTORS,
  isLinkedInAuthorizeUrl,
  linkedInMetricRows,
  linkedInStatusLabel,
  parseLinkedInSnapshot,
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

  it("LinkedIn é o canal ao vivo e os demais ficam em preparação, sem fingir conexão", () => {
    expect(ONE_TOUCH_CONNECTORS.find((c) => c.id === "linkedin")?.state).toBe("live");
    for (const c of ONE_TOUCH_CONNECTORS.filter((c) => c.id !== "linkedin")) {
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
});
