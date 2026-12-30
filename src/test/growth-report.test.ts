import { describe, expect, it } from "vitest";
import { buildReportCsv, filterReportFacts, parseUniversalCsv } from "@/lib/bi/growth-data";
import { CHANNELS } from "@/lib/bi/growth-taxonomy";

const header = "data,empresa,canal,subcanal,natureza,campanha,métrica,valor";
const csv = [
  header,
  "2026-12-15,sinal,paga,s6,pago,Meta Ads dezembro,investimento,1000",
  "2026-12-15,sinal,paga,s6,pago,Meta Ads dezembro,leads,50",
  "2026-12-15,sinal,seo,s1,próprio,Conteúdo orgânico,leads,20",
  "2026-12-15,consullex,paga,s6,pago,Meta Ads dezembro,leads,10",
  "2026-12-15,sinal,revops,crm,próprio,Receita total CRM,receita_real,3000",
].join("\n");

describe("Sinal exportable Growth report", () => {
  it("filters by company, channel, pillar, metric and campaign text", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-report").dataset!;

    const filtered = filterReportFacts(dataset.facts, {
      brandId: "sinal",
      channelId: "paga",
      pillarId: "aquisicao",
      metricId: "leads",
      query: "meta ads",
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toMatchObject({
      brandId: "sinal",
      channelId: "paga",
      metricId: "leads",
      value: 50,
    });
  });

  it("exports only the filtered slice with traceable names, ids and data origin", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-report").dataset!;
    const filtered = filterReportFacts(dataset.facts, {
      brandId: "sinal",
      channelId: "paga",
    });

    const report = buildReportCsv(filtered, CHANNELS, dataset);

    expect(report).toContain("empresa_id");
    expect(report).toContain("Sinal");
    expect(report).toContain("Meta Ads dezembro");
    expect(report).toContain("importado nesta sessão");
    expect(report).toContain("test-report");
    expect(report).not.toContain("Consullex");
    expect(report).not.toContain("Conteúdo orgânico");
  });

  it("neutralizes spreadsheet formulas in imported campaign and source", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-report").dataset!;
    const facts = dataset.facts.map((fact) => ({
      ...fact,
      campaign: "=HYPERLINK(\"https://evil.example\")",
      source: "@SUM(1+1)",
    }));
    const report = buildReportCsv(facts, CHANNELS, dataset);
    expect(report).toContain("\"'=HYPERLINK");
    expect(report).toContain("'@SUM");
    expect(report).not.toContain("\"=HYPERLINK");
  });

  it("returns an empty slice instead of inventing rows when filters match nothing", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-report").dataset!;

    expect(
      filterReportFacts(dataset.facts, { brandId: "abrigo", query: "inexistente" }),
    ).toEqual([]);
  });
});
