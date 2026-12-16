import { describe, expect, it } from "vitest";
import { metricValue, parseUniversalCsv, revenueReconciliation } from "@/lib/bi/growth-data";
import { CHANNELS } from "@/lib/bi/growth-taxonomy";

const header = "data,empresa,canal,subcanal,natureza,campanha,métrica,valor";

function parse(rows: string[]) {
  const result = parseUniversalCsv([header, ...rows].join("\n"), CHANNELS, "test");
  expect(result.errors).toEqual([]);
  return result.dataset!;
}

describe("Sinal revenue reconciliation", () => {
  it("treats missing CRM revenue as unconfirmed, not as zero", () => {
    const dataset = parse([
      "2026-12-15,empresa-a,paga,s6,pago,Meta Ads,receita,900",
      "2026-12-15,empresa-a,paga,s6,pago,Meta Ads,investimento,300",
    ]);

    expect(metricValue(dataset.facts, "receita")).toBeNull();
    expect(metricValue(dataset.facts, "roas")).toBeNull();
    expect(revenueReconciliation(dataset)).toEqual({
      confirmed: null,
      attributed: null,
      unattributed: null,
      ledgerEntries: 0,
      status: "sem-conferencia",
    });
  });

  it("keeps explicit CRM zero as confirmed zero revenue", () => {
    const dataset = parse([
      "2026-12-15,empresa-a,paga,s6,pago,Meta Ads,receita,900",
      "2026-12-15,empresa-a,revops,crm,próprio,Receita total CRM,receita_real,0",
    ]);

    expect(metricValue(dataset.facts, "receita")).toBe(0);
    expect(revenueReconciliation(dataset).status).toBe("conferida");
  });

  it("confirms only company and day scopes present in the CRM ledger", () => {
    const dataset = parse([
      "2026-12-14,empresa-a,seo,s1,próprio,Conteúdo,receita,400",
      "2026-12-15,empresa-a,seo,s1,próprio,Conteúdo,receita,600",
      "2026-12-15,empresa-b,seo,s1,próprio,Conteúdo,receita,700",
      "2026-12-15,empresa-a,revops,crm,próprio,Receita total CRM,receita_real,1000",
    ]);

    expect(metricValue(dataset.facts, "receita")).toBeCloseTo(1000);
    expect(revenueReconciliation(dataset)).toMatchObject({
      confirmed: 1000,
      attributed: 600,
      unattributed: 400,
      ledgerEntries: 1,
      status: "com-nao-atribuido",
    });
  });

  it("scales over-attributed revenue down to the confirmed CRM total", () => {
    const dataset = parse([
      "2026-12-15,empresa-a,sociais,s1,orgânico,Conteúdo,receita,900",
      "2026-12-15,empresa-a,seo,s1,próprio,Conteúdo,receita,600",
      "2026-12-15,empresa-a,revops,crm,próprio,Receita total CRM,receita_real,1000",
    ]);

    expect(metricValue(dataset.facts, "receita")).toBeCloseTo(1000);
    expect(revenueReconciliation(dataset).unattributed).toBeCloseTo(0);
  });
});
