import { describe, expect, it } from "vitest";
import { parseUniversalCsv } from "@/lib/bi/growth-data";
import { CHANNELS } from "@/lib/bi/growth-taxonomy";
import {
  buildPdfFromJpeg,
  buildReportSvg,
  buildWhatsAppText,
  reportFileName,
  summarizeReport,
  whatsappShareUrl,
} from "@/lib/bi/report-export";

const header = "data,empresa,canal,subcanal,natureza,campanha,métrica,valor";
const csv = [
  header,
  "2026-12-15,sinal,paga,s6,pago,Meta Ads dezembro,investimento,1000",
  "2026-12-15,sinal,paga,s6,pago,Meta Ads dezembro,leads,50",
  "2026-12-16,sinal,seo,s1,próprio,Conteúdo & <orgânico>,leads,20",
].join("\n");

describe("Sinal executive report export (WhatsApp/PNG/PDF)", () => {
  it("summarizes only the given slice and shows Sem dado instead of fake zero", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-export").dataset!;
    const summary = summarizeReport(
      dataset.facts,
      CHANNELS,
      dataset,
      new Date("2026-12-29T23:30:00"),
    );

    expect(summary.records).toBe(3);
    expect(summary.brands).toEqual(["Sinal"]);
    expect(summary.periodLabel).toBe("15/12/2026 a 16/12/2026");
    const byLabel = (label: string) => summary.kpis.find((k) => k.label === label)!;
    expect(byLabel("Investimento").value).toContain("1.000");
    expect(byLabel("Leads").value).toBe("70");
    // Sem receita confirmada no recorte: ROAS e receita são Sem dado, não R$ 0.
    expect(byLabel("Receita confirmada")).toMatchObject({ value: "Sem dado", hasData: false });
    expect(byLabel("ROAS")).toMatchObject({ value: "Sem dado", hasData: false });
    expect(byLabel("CPL").hasData).toBe(true);
    expect(summary.coverageLabel).toContain("métricas com dado");
    expect(summary.topChannels[0]?.name).toBe("Mídia Paga");
  });

  it("builds WhatsApp text with the slice, coverage and honest origin", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-export").dataset!;
    const summary = summarizeReport(dataset.facts, CHANNELS, dataset);
    const text = buildWhatsAppText(summary);

    expect(text).toContain("*Sinal · Relatório de Growth*");
    expect(text).toContain("ROAS: *Sem dado*");
    expect(text).not.toContain("R$ 0");
    expect(text).toContain("dados importados no Sinal");
    expect(whatsappShareUrl(text)).toBe(`https://wa.me/?text=${encodeURIComponent(text)}`);
  });

  it("identifies demo data in text, SVG and filename scope", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-export").dataset!;
    const summary = summarizeReport(dataset.facts, CHANNELS, { mode: "sample", version: "demo" });

    expect(buildWhatsAppText(summary)).toContain("dados de demonstração");
    expect(buildReportSvg(summary)).toContain("DADOS DE DEMONSTRAÇÃO");
    expect(reportFileName(summary, "png")).toBe("sinal-relatorio-sinal-3-registros.png");
    expect(reportFileName(summary, "pdf")).toMatch(/\.pdf$/);
  });

  it("escapes XML in the SVG card and keeps the mobile portrait size", () => {
    const dataset = parseUniversalCsv(csv, CHANNELS, "test-export").dataset!;
    const summary = summarizeReport(dataset.facts, CHANNELS, dataset);
    const svg = buildReportSvg({
      ...summary,
      brands: ["A & B <script>"],
    });

    expect(svg).toContain('width="1080" height="1350"');
    expect(svg).toContain("A &amp; B &lt;script&gt;");
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("Sem dado");
  });

  it("builds a one-page PDF embedding the JPEG with a valid xref", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildPdfFromJpeg(jpeg, 1080, 1350);
    const text = new TextDecoder("latin1").decode(pdf);

    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Subtype /Image");
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("/Count 1");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    // startxref aponta para o início da tabela xref.
    const startxref = Number(text.match(/startxref\n(\d+)/)?.[1]);
    expect(text.slice(startxref, startxref + 4)).toBe("xref");
  });
});
