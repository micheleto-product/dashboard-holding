import { BRANDS } from "./brands";
import { formatValue } from "./format";
import { metricValue, type Fact, type GrowthDataset } from "./growth-data";
import { METRICS, type Channel } from "./growth-taxonomy";

/**
 * Exportação executiva do recorte conferido na tela, pensada para WhatsApp:
 * imagem PNG legível no celular, PDF de uma página e texto pronto para colar.
 * Regras do Sinal valem aqui também: só entra o recorte já filtrado pelo
 * escopo da conta, ausência de dado aparece como "Sem dado" (nunca zero
 * fingido) e dado de demonstração sai identificado como demonstração.
 */

export type ReportKpi = { label: string; value: string; hasData: boolean };

export type ReportSummary = {
  title: string;
  periodLabel: string;
  generatedLabel: string;
  originLabel: string;
  isDemo: boolean;
  records: number;
  brands: string[];
  channelsCovered: number;
  coverageLabel: string;
  kpis: ReportKpi[];
  topChannels: { name: string; detail: string }[];
};

const KPI_DEFS: { id: string; label: string; unit: "currency" | "number" | "multiplier" }[] = [
  { id: "receita", label: "Receita confirmada", unit: "currency" },
  { id: "investimento", label: "Investimento", unit: "currency" },
  { id: "leads", label: "Leads", unit: "number" },
  { id: "roas", label: "ROAS", unit: "multiplier" },
  { id: "cpl", label: "CPL", unit: "currency" },
  { id: "cac", label: "CAC", unit: "currency" },
];

function dateLabel(iso: string): string {
  const [y, m, d] = iso.split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

export function summarizeReport(
  facts: Fact[],
  channels: Channel[],
  dataset: Pick<GrowthDataset, "mode" | "version">,
  generatedAt: Date = new Date(),
): ReportSummary {
  const dates = facts.map((f) => f.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const periodLabel =
    first && last
      ? first === last
        ? dateLabel(first)
        : `${dateLabel(first)} a ${dateLabel(last)}`
      : "Sem registros no recorte";
  const brandIds = [...new Set(facts.map((f) => f.brandId))];
  const brands = brandIds.map((id) => BRANDS.find((b) => b.id === id)?.name ?? id);
  const metricsWithData = new Set(facts.map((f) => f.metricId)).size;
  const channelIds = [...new Set(facts.map((f) => f.channelId))];

  const kpis = KPI_DEFS.map((def) => {
    const value = metricValue(facts, def.id);
    return {
      label: def.label,
      value: value === null ? "Sem dado" : formatValue(value, def.unit, { compact: false }),
      hasData: value !== null,
    };
  });

  // Canais em destaque: por investimento quando há investimento no recorte;
  // sem investimento, por volume de registros, dito com todas as letras.
  const spendByChannel = new Map<string, number>();
  const recordsByChannel = new Map<string, number>();
  for (const fact of facts) {
    recordsByChannel.set(fact.channelId, (recordsByChannel.get(fact.channelId) ?? 0) + 1);
    if (fact.metricId === "investimento" && Number.isFinite(fact.value) && fact.value >= 0) {
      spendByChannel.set(fact.channelId, (spendByChannel.get(fact.channelId) ?? 0) + fact.value);
    }
  }
  const hasSpend = spendByChannel.size > 0;
  const topChannels = channelIds
    .map((id) => ({
      name: channels.find((c) => c.id === id)?.name ?? id,
      spend: spendByChannel.get(id) ?? null,
      records: recordsByChannel.get(id) ?? 0,
    }))
    .sort((a, b) => (hasSpend ? (b.spend ?? -1) - (a.spend ?? -1) : b.records - a.records))
    .slice(0, 5)
    .map((c) => ({
      name: c.name,
      detail: hasSpend
        ? c.spend === null
          ? "investimento: Sem dado"
          : `investimento: ${formatValue(c.spend, "currency", { compact: false })}`
        : `${c.records} ${c.records === 1 ? "registro" : "registros"}`,
    }));

  const isDemo = dataset.mode === "sample";
  return {
    title: "Relatório de Growth",
    periodLabel,
    generatedLabel: generatedAt.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    originLabel: isDemo ? "Dados de demonstração identificados" : dataset.mode === "empty" ? "Sem dado · nenhum canal conectado" : "Dados importados nesta sessão",
    isDemo,
    records: facts.length,
    brands,
    channelsCovered: channelIds.length,
    coverageLabel: `${metricsWithData} de ${METRICS.length} métricas com dado no recorte`,
    kpis,
    topChannels,
  };
}

/** Texto pronto para WhatsApp (negrito com *), só com o que está no recorte. */
export function buildWhatsAppText(summary: ReportSummary): string {
  const lines = [
    `*Sinal · ${summary.title}*`,
    `Período: ${summary.periodLabel}`,
    summary.brands.length
      ? `Empresa(s): ${summary.brands.join(", ")}`
      : "Empresa(s): nenhuma no recorte",
    "",
    ...summary.kpis.map((kpi) => `${kpi.label}: *${kpi.value}*`),
    "",
    `Cobertura: ${summary.coverageLabel} · ${summary.records} registros · ${summary.channelsCovered} canal(is)`,
  ];
  if (summary.topChannels.length) {
    lines.push(
      "",
      "Canais em destaque:",
      ...summary.topChannels.map((c) => `• ${c.name} — ${c.detail}`),
    );
  }
  lines.push(
    "",
    summary.isDemo
      ? "Atenção: dados de demonstração, não são resultado real."
      : "Fonte: dados importados no Sinal nesta sessão.",
    `Gerado em ${summary.generatedLabel} · Sinal · Growth Intelligence`,
  );
  return lines.join("\n");
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const truncate = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

/**
 * Cartão executivo 1080x1350 (retrato, legível no celular e no WhatsApp).
 * SVG puro, sem fonte externa: renderiza igual no PNG e no PDF.
 */
export function buildReportSvg(summary: ReportSummary): string {
  const W = 1080;
  const H = 1350;
  const kpiCards = summary.kpis
    .map((kpi, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 72 + col * 480;
      const y = 470 + row * 168;
      return `
  <rect x="${x}" y="${y}" width="456" height="144" rx="20" fill="#0d2440"/>
  <text x="${x + 32}" y="${y + 52}" font-size="30" fill="#9fc3e8">${escapeXml(kpi.label)}</text>
  <text x="${x + 32}" y="${y + 112}" font-size="52" font-weight="700" fill="${kpi.hasData ? "#ffffff" : "#7fe3b1"}">${escapeXml(truncate(kpi.value, 18))}</text>`;
    })
    .join("");
  const channelLines = summary.topChannels
    .map(
      (c, i) => `
  <text x="72" y="${1032 + i * 52}" font-size="32" fill="#ffffff">${escapeXml(truncate(c.name, 34))}</text>
  <text x="1008" y="${1032 + i * 52}" font-size="30" text-anchor="end" fill="#9fc3e8">${escapeXml(truncate(c.detail, 30))}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, Arial, Helvetica, sans-serif">
  <rect width="${W}" height="${H}" fill="#07182e"/>
  <rect width="${W}" height="14" fill="#7fe3b1"/>
  <g transform="translate(72 38) scale(0.176)" aria-label="Logo do Sinal">
    <rect width="512" height="512" rx="96" fill="#0b2a4a"/>
    <path d="M96 392 V334 Q96 308 122 308 Q148 308 148 334 V392 Z" fill="#1456b8"/>
    <path d="M182 392 V272 Q182 246 208 246 Q234 246 234 272 V392 Z" fill="#1d6fe0"/>
    <path d="M268 392 V210 Q268 184 294 184 Q320 184 320 210 V392 Z" fill="#22b8cf"/>
    <path d="M354 392 V148 Q354 122 380 122 Q406 122 406 148 V392 Z" fill="#7fe3b1"/>
    <path d="M82 330 L430 100" stroke="#f4f8fc" stroke-width="30" stroke-linecap="round"/>
    <path d="M444.9 58.7 A44 44 0 0 1 471.9 113.6" fill="none" stroke="#7fe3b1" stroke-opacity="0.59" stroke-width="10" stroke-linecap="round"/>
    <path d="M451.6 39.9 A64 64 0 0 1 490.9 119.8" fill="none" stroke="#7fe3b1" stroke-opacity="0.31" stroke-width="10" stroke-linecap="round"/>
    <circle cx="294" cy="190" r="27" fill="#07182e" stroke="#7fe3b1" stroke-width="11"/>
    <circle cx="294" cy="190" r="9" fill="#f4f8fc"/>
    <circle cx="430" cy="100" r="24" fill="#7fe3b1" stroke="#07182e" stroke-width="8"/>
  </g>
  <text x="188" y="94" font-size="52" font-weight="800" fill="#ffffff">Sinal</text>
  <text x="190" y="128" font-size="24" font-weight="700" letter-spacing="4" fill="#7fe3b1">GROWTH INTELLIGENCE</text>
  <text x="72" y="196" font-size="64" font-weight="700" fill="#ffffff">${escapeXml(summary.title)}</text>
  <text x="72" y="256" font-size="34" fill="#9fc3e8">Período: ${escapeXml(summary.periodLabel)}</text>
  <text x="72" y="308" font-size="34" fill="#9fc3e8">${escapeXml(truncate(summary.brands.length ? summary.brands.join(", ") : "Nenhuma empresa no recorte", 48))}</text>
  ${summary.isDemo ? `<rect x="72" y="340" width="936" height="64" rx="14" fill="#7fe3b1"/><text x="540" y="382" font-size="30" font-weight="700" text-anchor="middle" fill="#07182e">DADOS DE DEMONSTRAÇÃO</text>` : ""}
  ${kpiCards}
  <text x="72" y="972" font-size="30" fill="#9fc3e8">Cobertura: ${escapeXml(summary.coverageLabel)} · ${summary.records} registros · ${summary.channelsCovered} canal(is)</text>
  ${channelLines}
  <text x="72" y="1310" font-size="26" fill="#9fc3e8">${escapeXml(summary.originLabel)} · Gerado em ${escapeXml(summary.generatedLabel)}</text>
</svg>`;
}

export function reportFileName(summary: ReportSummary, ext: "png" | "pdf" | "csv"): string {
  const slug = (summary.brands[0] ?? "recorte")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `sinal-relatorio-${slug || "recorte"}-${summary.records}-registros.${ext}`;
}

/** PDF de uma página A4 retrato com a imagem do relatório embutida (JPEG). */
export function buildPdfFromJpeg(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  const pageW = 595.28;
  const pageH = 841.89;
  const scale = Math.min(pageW / width, pageH / height);
  const drawW = (width * scale).toFixed(2);
  const drawH = (height * scale).toFixed(2);
  const offsetX = ((pageW - width * scale) / 2).toFixed(2);
  const offsetY = ((pageH - height * scale) / 2).toFixed(2);
  const content = `q ${drawW} 0 0 ${drawH} ${offsetX} ${offsetY} cm /Im0 Do Q`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: () => void) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  push("%PDF-1.4\n");
  object(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () => push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  object(3, () =>
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    ),
  );
  object(4, () => {
    push(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    );
    push(jpeg);
    push("\nendstream");
  });
  object(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));

  const xrefStart = length;
  push("xref\n0 6\n0000000000 65535 f \n");
  for (let id = 1; id <= 5; id++) {
    push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

/** Renderiza o SVG do relatório em PNG (ou JPEG para o PDF) no navegador. */
export async function renderReportImage(
  summary: ReportSummary,
  type: "image/png" | "image/jpeg",
): Promise<Blob> {
  const svg = buildReportSvg(summary);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Não consegui gerar a imagem do relatório."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível neste navegador.");
    ctx.fillStyle = "#07182e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Não consegui gerar a imagem."))),
        type,
        0.92,
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderReportPdf(summary: ReportSummary): Promise<Blob> {
  const jpeg = await renderReportImage(summary, "image/jpeg");
  const bytes = buildPdfFromJpeg(new Uint8Array(await jpeg.arrayBuffer()), 1080, 1350);
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type ShareOutcome = "shared" | "downloaded-and-opened" | "cancelled";

/**
 * Compartilha o arquivo pelo menu do aparelho quando o navegador permite
 * (no celular, o WhatsApp aparece ali com o PNG/PDF anexado). Sem esse
 * suporte, baixa o arquivo e abre o WhatsApp com o texto pronto para o
 * usuário anexar o arquivo baixado. Nada é enviado sem ele escolher o contato.
 */
export async function shareReportFile(file: File, text: string): Promise<ShareOutcome> {
  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
    share?: (data: { files: File[]; text: string; title: string }) => Promise<void>;
  };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text, title: "Sinal · Relatório de Growth" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Cai para o caminho manual abaixo.
    }
  }
  downloadBlob(file, file.name);
  window.open(whatsappShareUrl(text), "_blank", "noopener,noreferrer");
  return "downloaded-and-opened";
}
