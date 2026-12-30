import { describe, expect, it } from "vitest";
import { WHATSAPP_CONNECTOR } from "@/lib/bi/whatsapp";

describe("WhatsApp Business no Sinal", () => {
  it("aparece preparado e não conectado, sem fingir integração", () => {
    expect(WHATSAPP_CONNECTOR.statusLabel).toContain("não conectado");
    expect(WHATSAPP_CONNECTOR.currentSource).toContain("Nenhuma conta conectada");
  });

  it("só API oficial, com opt-in, janela de 24h e fallback humano", () => {
    const text = [
      WHATSAPP_CONNECTOR.statusDetail,
      WHATSAPP_CONNECTOR.nextStep,
      ...WHATSAPP_CONNECTOR.safeguards,
      ...WHATSAPP_CONNECTOR.checklist,
    ].join(" ");
    expect(text).toContain("nunca o WhatsApp pessoal");
    expect(text).toContain("Opt-in");
    expect(text).toContain("24h");
    expect(text).toContain("fallback humano");
    expect(text).toContain("custo por conversa");
  });
});
