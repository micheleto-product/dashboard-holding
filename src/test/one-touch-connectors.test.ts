import { describe, expect, it } from "vitest";
import {
  ONE_TOUCH_CONNECTORS,
  isLinkedInAuthorizeUrl,
  linkedInStatusLabel,
} from "@/lib/bi/one-touch-connectors";

describe("conexão em um toque", () => {
  it("LinkedIn é o canal ao vivo e os demais ficam em preparação, sem fingir conexão", () => {
    expect(ONE_TOUCH_CONNECTORS.find((c) => c.id === "linkedin")?.state).toBe("live");
    for (const c of ONE_TOUCH_CONNECTORS.filter((c) => c.id !== "linkedin")) {
      expect(c.state).toBe("prepared");
      expect(c.preparedNote).toBeTruthy();
    }
    const text = ONE_TOUCH_CONNECTORS.map((c) => `${c.benefit} ${c.permission}`).join(" ");
    expect(text).not.toMatch(/token|chave de api|client_secret/i);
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

  it("estado honesto: ativação pendente, não conectado e conectado", () => {
    expect(linkedInStatusLabel(null).label).toContain("Verificando");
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
    const connected = linkedInStatusLabel({
      configured: true,
      connected: true,
      memberName: "Guilherme Micheleto",
      tokenExpiresAt: null,
    });
    expect(connected.label).toBe("Conectado");
    expect(connected.detail).toContain("Guilherme Micheleto");
  });
});
