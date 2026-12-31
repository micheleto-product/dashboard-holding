import { describe, expect, it } from "vitest";
import { PRESENTATION_USERS, canViewHoldingSummary } from "@/lib/bi/auth";
import { chartSummary } from "@/components/bi/chart-renderer";
import { isDemoSectionPage } from "@/lib/bi/media-connectors";
import {
  buildExperimentsCsv,
  experimentSummary,
  parseExperiments,
  validateExperiment,
  type Experiment,
} from "@/lib/bi/experiments";

const base: Experiment = {
  id: "exp-1",
  title: "=Teste CAC zero",
  hypothesis: "Prova semanal gera conversa qualificada",
  brandId: "sinal",
  channelId: "sociais",
  metric: "conversas qualificadas",
  successCriterion: "5 respostas úteis em 25 conexões",
  stopCriterion: "0 resposta em 2 semanas",
  costBRL: null,
  status: "ideia",
  result: "",
  learning: "",
  decision: "sem-decisao",
  createdAt: "2026-12-16T20:00:00.000Z",
  updatedAt: "2026-12-16T20:00:00.000Z",
};

describe("escopo do resumo e demonstração identificada", () => {
  it("gestor de canal não vê consolidado da holding; visão total vê", () => {
    const gestor = {
      ...PRESENTATION_USERS[0]!,
      role: "channel-manager" as const,
      channels: ["email"],
      brands: ["*"],
    };
    expect(canViewHoldingSummary(gestor)).toBe(false);
    expect(canViewHoldingSummary(PRESENTATION_USERS[0]!)).toBe(true);
    expect(canViewHoldingSummary(null)).toBe(false);
  });
  it("canal conectável é dado real ou Sem dado, nunca demonstração", () => {
    expect(isDemoSectionPage("sinal", "revops")).toBe(false);
    expect(isDemoSectionPage("sinal", "eventos")).toBe(true);
    expect(isDemoSectionPage("sinal", "linkedin")).toBe(false);
    expect(isDemoSectionPage("micheleto-growth", "linkedin")).toBe(false);
  });
});

describe("experimentos e decisões do plano", () => {
  it("exige hipótese, métrica e critério antes de rodar", () => {
    expect(validateExperiment(base)).toBeNull();
    expect(validateExperiment({ ...base, hypothesis: "" })).toMatch(/hipótese/);
    expect(validateExperiment({ ...base, successCriterion: "" })).toMatch(/critério de sucesso/);
    expect(validateExperiment({ ...base, costBRL: -1 })).toMatch(/Custo/);
  });
  it("concluir ou decidir exige aprendizado; custo ausente não vira zero", () => {
    expect(validateExperiment({ ...base, status: "concluido" })).toMatch(/aprendizado/);
    expect(
      validateExperiment({
        ...base,
        status: "concluido",
        decision: "cortar",
        learning: "Sem resposta",
      }),
    ).toBeNull();
    expect(experimentSummary([base]).knownCost).toBeNull();
    expect(experimentSummary([{ ...base, costBRL: 0 }])).toMatchObject({
      knownCost: 0,
      cacZeroCount: 1,
    });
  });
  it("parse descarta inválido/duplicado e CSV neutraliza fórmula", () => {
    const parsed = parseExperiments(JSON.stringify([base, base, { title: "x" }, null]));
    expect(parsed).toHaveLength(1);
    expect(buildExperimentsCsv(parsed)).toContain('"\'=Teste CAC zero"');
    expect(parseExperiments("{quebrado")).toEqual([]);
  });
});

describe("gráfico acessível", () => {
  it("resume série em texto, sem depender de tooltip", () => {
    const summary = chartSummary({
      kind: "line",
      title: "Receita",
      format: "currency",
      series: [{ key: "receita", label: "Receita", color: 1 }],
      data: [
        { label: "jan", receita: 100 },
        { label: "fev", receita: 300 },
      ],
    });
    expect(summary).toContain("Receita");
    expect(summary).toContain("maior");
    expect(chartSummary({ kind: "vbar", title: "Canais", format: "number", data: [] })).toContain(
      "sem dado",
    );
  });
});
