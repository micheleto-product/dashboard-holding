import { describe, expect, it } from "vitest";
import { answer } from "@/lib/bi/assistant";
import { forecastSeries, learnFromFeedback } from "@/lib/bi/forecast";
import type { Fact, GrowthDataset } from "@/lib/bi/growth-data";
const period = { key: "30d" } as const;
const fact = (date: string, metricId: string, value: number): Fact => ({
  date,
  brandId: "sinal",
  channelId: "paga",
  subchannelId: "s1",
  platform: "Google Ads",
  nature: "pago",
  campaign: "Teste",
  metricId,
  value,
  source: "Importação",
  version: "import-v1",
});
describe("previsão, probabilidade e aprendizado do Sinal", () => {
  it("não inventa futuro sem 7 dias reais", () => {
    expect(forecastSeries([{ date: "2026-12-01", value: 10 }])).toBeNull();
  });
  it("prevê com cenários e probabilidade a partir da série observada", () => {
    const points = Array.from({ length: 14 }, (_, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, "0")}`,
      value: 100 + i * 5,
    }));
    const f = forecastSeries(points)!;
    expect(f.scenario.base).toBeGreaterThan(0);
    expect(f.probabilityUp).toBeGreaterThan(50);
    expect(f.scenario.optimistic).toBeGreaterThan(f.scenario.pessimistic);
  });
  it("assistente responde previsão e melhor ação sem misturar demonstração", () => {
    const facts: Fact[] = [];
    for (let i = 0; i < 14; i++) {
      const d = `2026-12-${String(i + 1).padStart(2, "0")}`;
      facts.push(
        fact(d, "receita", 100 + i * 5),
        fact(d, "investimento", 40),
        fact(d, "leads", 10),
      );
    }
    const dataset: GrowthDataset = { facts, revenue: [], mode: "import", version: "import-v1" };
    const reply = answer("Preveja o futuro com probabilidade e melhor ação", period, dataset);
    expect(reply.text).toContain("Data storytelling para C-Level");
    expect(reply.bullets?.join(" ")).toContain("Probabilidade de subir");
    expect(reply.recommendation).toContain("Melhor ação");
  });
  it("aprende com feedback sem apagar histórico", () => {
    const s = learnFromFeedback({ accepted: 0, rejected: 0, weight: 1 }, true);
    expect(s.accepted).toBe(1);
    expect(s.weight).toBeGreaterThan(1);
  });
});
