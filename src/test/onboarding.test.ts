import { describe, expect, it } from "vitest";
import {
  canCompleteStep,
  DEFAULT_ONBOARDING,
  MICHELETO_GROWTH_ACCOUNTS,
  ONBOARDING_STEPS,
  onboardingProgress,
  parseOnboarding,
  toggleStep,
} from "@/lib/bi/onboarding";

describe("onboarding guiado", () => {
  it("começa zerado: só holding Micheleto Company e Micheleto Growth, sem passo feito", () => {
    expect(DEFAULT_ONBOARDING.holdingName).toBe("Micheleto Company");
    expect(DEFAULT_ONBOARDING.brands).toEqual(["Micheleto Growth"]);
    expect(DEFAULT_ONBOARDING.completedSteps).toEqual([]);
    expect(onboardingProgress(DEFAULT_ONBOARDING)).toBe(0);
  });

  it("tem os três passos na ordem: holding, empresas, conectar contas", () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual(["holding", "empresas", "contas"]);
    for (const step of ONBOARDING_STEPS) expect(step.story.length).toBeGreaterThan(40);
  });

  it("nenhuma conta nasce conectada nem com número fingido", () => {
    expect(MICHELETO_GROWTH_ACCOUNTS.length).toBeGreaterThanOrEqual(10);
    for (const account of MICHELETO_GROWTH_ACCOUNTS) {
      expect(account.statusLabel).not.toMatch(/conectado ao Sinal$/);
      expect(account.info.length).toBeLessThanOrEqual(30);
      expect(account.statusLabel.length).toBeLessThanOrEqual(24);
    }
    const ids = MICHELETO_GROWTH_ACCOUNTS.map((a) => a.id);
    expect(ids).toContain("linkedin");
    expect(ids).toContain("instagram");
    expect(ids).toContain("whatsapp-business");
  });

  it("marcar e desmarcar passo atualiza o progresso", () => {
    const one = toggleStep(DEFAULT_ONBOARDING, "holding");
    expect(onboardingProgress(one)).toBe(33);
    expect(onboardingProgress(toggleStep(one, "holding"))).toBe(0);
  });

  it("nome vazio não conclui passo de cadastro", () => {
    expect(canCompleteStep({ ...DEFAULT_ONBOARDING, holdingName: " " }, "holding")).toBe(false);
    expect(canCompleteStep({ ...DEFAULT_ONBOARDING, brands: [""] }, "empresas")).toBe(false);
    expect(canCompleteStep(DEFAULT_ONBOARDING, "contas")).toBe(true);
  });

  it("estado salvo inválido volta ao padrão zerado", () => {
    expect(parseOnboarding(null)).toEqual(DEFAULT_ONBOARDING);
    expect(parseOnboarding("{quebrado")).toEqual(DEFAULT_ONBOARDING);
    const parsed = parseOnboarding(
      JSON.stringify({
        holdingName: "X",
        brands: [],
        completedSteps: ["holding", "nada"],
        skipped: true,
      }),
    );
    expect(parsed.brands).toEqual(["Micheleto Growth"]);
    expect(parsed.completedSteps).toEqual(["holding"]);
    expect(parsed.skipped).toBe(true);
  });
});
