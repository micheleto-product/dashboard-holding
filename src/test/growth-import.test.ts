import { describe, expect, it } from "vitest";
import { exampleCsv, metricValue, parseUniversalCsv } from "@/lib/bi/growth-data";
import { CHANNELS, PILLARS } from "@/lib/bi/growth-taxonomy";

const header = "data,empresa,canal,subcanal,natureza,campanha,métrica,valor";

describe("Sinal universal CSV import", () => {
  it("keeps the nine Growth pillars explicit", () => {
    expect(PILLARS.map((pillar) => pillar.id)).toEqual([
      "alcance",
      "aquisicao",
      "conversao",
      "receita",
      "engajamento",
      "retencao",
      "indicacao",
      "eficiencia",
      "dados",
    ]);
  });

  it("accepts every generated pillar template", () => {
    for (const pillar of PILLARS) {
      const result = parseUniversalCsv(exampleCsv(pillar.id), CHANNELS, "test");
      expect(result.errors, pillar.id).toEqual([]);
      expect(result.dataset?.mode).toBe("import");
    }
  });

  it("accepts Brazilian Excel CSV with BOM, semicolons and currency values", () => {
    const csv = [
      "\uFEFFdata;empresa;canal;subcanal;natureza;campanha;métrica;valor",
      "2026-12-15;Empresa A;paga;s6;pago;Meta Ads dezembro;investimento;R$ 1.234,56",
      "2026-12-15;Empresa A;paga;s6;pago;Meta Ads dezembro;leads;42",
      "2026-12-15;Empresa A;revops;crm;próprio;Receita total CRM;receita_real;2.000,00",
    ].join("\n");

    const result = parseUniversalCsv(csv, CHANNELS, "test");

    expect(result.errors).toEqual([]);
    expect(
      result.dataset?.facts.find((fact) => fact.metricId === "investimento")?.value,
    ).toBeCloseTo(1234.56);
    expect(result.dataset?.revenue[0]?.value).toBe(2000);
  });

  it("reconciles attributed revenue against CRM revenue", () => {
    const csv = [
      header,
      "2026-12-15,empresa-a,sociais,s1,orgânico,Conteúdo,receita,900",
      "2026-12-15,empresa-a,seo,s1,próprio,Conteúdo,receita,600",
      "2026-12-15,empresa-a,revops,crm,próprio,Receita total CRM,receita_real,1000",
    ].join("\n");

    const result = parseUniversalCsv(csv, CHANNELS, "test");

    expect(result.errors).toEqual([]);
    expect(metricValue(result.dataset!.facts, "receita")).toBeCloseTo(1000);
  });

  it("rejects duplicates, ready-made ratios and missing campaigns with line errors", () => {
    const csv = [
      header,
      "2026-12-15,empresa-a,paga,s6,pago,Meta Ads,cliques,10",
      "2026-12-15,empresa-a,paga,s6,pago,Meta Ads,cliques,10",
      "2026-12-15,empresa-a,paga,s6,pago,Meta Ads,ctr,2",
      "2026-12-15,empresa-a,paga,s6,pago,,leads,3",
    ].join("\n");

    const result = parseUniversalCsv(csv, CHANNELS, "test");

    expect(result.dataset).toBeNull();
    expect(result.errors.join("\n")).toContain("Registro duplicado");
    expect(result.errors.join("\n")).toContain("não a razão pronta");
    expect(result.errors.join("\n")).toContain("Campanha obrigatória");
  });
});
