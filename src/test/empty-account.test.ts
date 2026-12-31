import { describe, expect, it } from "vitest";
import { emptyDataset, metricValue, pillarSummaries, scopeDatasetForUser } from "@/lib/bi/growth-data";
import { answer } from "@/lib/bi/assistant";
import { summarizeReport } from "@/lib/bi/report-export";
import { CHANNELS } from "@/lib/bi/growth-taxonomy";

describe("conta nova zerada", () => {
  it("nasce sem fatos, receita nem KPI fingido", () => {
    const d = emptyDataset();
    expect(d.mode).toBe("empty");
    expect(d.facts).toEqual([]);
    expect(d.revenue).toEqual([]);
    expect(metricValue(d.facts, "receita")).toBeNull();
    expect(metricValue(d.facts, "leads")).toBeNull();
    expect(pillarSummaries(d.facts).every((p) => p.metricsWithData === 0 && p.records === 0)).toBe(true);
  });
  it("assistente e relatório dizem Sem dado, nunca demonstração", () => {
    const reply = answer("qual o ROAS?", { key: "30d" }, emptyDataset());
    expect(reply.text.toLowerCase()).toContain("sem dado");
    expect(reply.text.toLowerCase()).not.toContain("demonstração");
    const summary = summarizeReport([], CHANNELS, emptyDataset());
    expect(summary.isDemo).toBe(false);
    expect(summary.originLabel.toLowerCase()).toContain("sem dado");
  });
  it("sem usuário nenhum dado vaza", () => {
    expect(scopeDatasetForUser(emptyDataset(), null).facts).toEqual([]);
  });
});
