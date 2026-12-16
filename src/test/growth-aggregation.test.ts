import { describe, expect, it } from "vitest";
import { metricValue, pillarSummaries, sampleDataset, type Fact } from "@/lib/bi/growth-data";
import { CHANNELS, METRICS, PILLARS, validateCatalog } from "@/lib/bi/growth-taxonomy";

const fact = (partial: Partial<Fact>): Fact => ({
  date: "2026-12-15",
  brandId: "empresa-a",
  channelId: "paga",
  subchannelId: "s6",
  platform: "Instagram",
  nature: "pago",
  campaign: "Campanha",
  metricId: "leads",
  value: 0,
  source: "Teste",
  version: "test",
  ...partial,
});

describe("Sinal catalog integrity", () => {
  it("ships a valid catalog: 16 channels, 9 pillars, ratios referencing base metrics", () => {
    expect(CHANNELS).toHaveLength(16);
    expect(PILLARS).toHaveLength(9);
    expect(validateCatalog()).toEqual([]);
  });

  it("flags duplicated channels, unknown pillars and ratio-of-ratio", () => {
    const broken = validateCatalog(
      [...CHANNELS, { ...CHANNELS[0]!, pillars: ["inexistente" as never] }],
      [...METRICS, { ...METRICS.find((m) => m.id === "ctr")!, id: "ctr2", numerator: "ctr" }],
    );
    const codes = broken.map((issue) => issue.code);
    expect(codes).toContain("canal-duplicado");
    expect(codes).toContain("pilar-desconhecido");
    expect(codes).toContain("razao-de-razao");
  });
});

describe("Sinal reliable aggregation", () => {
  it("computes ratios only over scopes with numerator and denominator", () => {
    const facts = [
      fact({ metricId: "investimento", value: 1000 }),
      fact({ metricId: "leads", value: 50 }),
      // Canal com investimento e nenhum lead: não pode inflar o CPL.
      fact({ channelId: "offline", subchannelId: "s1", metricId: "investimento", value: 9000 }),
    ];
    expect(metricValue(facts, "cpl")).toBeCloseTo(20);
  });

  it("returns null instead of a misleading ratio when no scope matches", () => {
    const facts = [fact({ metricId: "investimento", value: 1000 })];
    expect(metricValue(facts, "cpl")).toBeNull();
  });

  it("uses the latest stock snapshot per subchannel, deterministically", () => {
    const older = fact({ channelId: "sociais", subchannelId: "s1", metricId: "seguidores", value: 100, date: "2026-12-01" });
    const newer = fact({ channelId: "sociais", subchannelId: "s1", metricId: "seguidores", value: 130, date: "2026-12-15" });
    const other = fact({ channelId: "sociais", subchannelId: "s2", metricId: "seguidores", value: 70, date: "2026-12-10" });
    expect(metricValue([older, newer, other], "seguidores")).toBe(200);
    expect(metricValue([other, newer, older], "seguidores")).toBe(200);
  });

  it("ignores invalid and negative values", () => {
    const facts = [
      fact({ metricId: "leads", value: 10 }),
      fact({ metricId: "leads", value: -5 }),
      fact({ metricId: "leads", value: Number.NaN }),
    ];
    expect(metricValue(facts, "leads")).toBe(10);
  });

  it("summarizes coverage for all nine pillars on sample data", () => {
    const summaries = pillarSummaries(sampleDataset({ key: "30d" }).facts);
    expect(summaries.map((summary) => summary.pillarId)).toEqual(PILLARS.map((p) => p.id));
    for (const summary of summaries) {
      expect(summary.metricsTotal).toBeGreaterThan(0);
      expect(summary.coveragePercent).toBeGreaterThan(0);
      expect(summary.coveragePercent).toBeLessThanOrEqual(100);
    }
  });
});
