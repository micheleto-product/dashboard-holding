import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, FileImage, FileText, MessageCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { GrowthCatalog } from "@/components/bi/growth-catalog";
import { GrowthSelect } from "@/components/bi/growth-controls";
import { GrowthImport } from "@/components/bi/growth-import";
import { GrowthExperiments } from "@/components/bi/growth-experiments";
import { useGrowth } from "@/components/bi/growth-state";
import { PageHeader, Panel } from "@/components/bi/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BRANDS } from "@/lib/bi/brands";
import {
  buildReportCsv,
  downloadText,
  filterReportFacts,
  metricValue,
  pillarSummaries,
  revenueReconciliation,
  type Fact,
  type GrowthDataset,
} from "@/lib/bi/growth-data";
import { METRICS, PILLARS, VIEWS } from "@/lib/bi/growth-taxonomy";
import { formatValue } from "@/lib/bi/format";
import {
  buildWhatsAppText,
  downloadBlob,
  renderReportImage,
  renderReportPdf,
  reportFileName,
  shareReportFile,
  summarizeReport,
} from "@/lib/bi/report-export";
import { nextSort, sortRows, type TableSort } from "@/lib/bi/table-sort";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/bi/auth-state";
import {
  canEditData,
  canExport,
  canUseReports,
  canViewBrand,
  canViewGrowthChannel,
} from "@/lib/bi/auth";

type GrowthView = (typeof VIEWS)[number]["id"];

export const Route = createFileRoute("/growth/$view")({
  beforeLoad: ({ params }) => {
    if (!VIEWS.some((view) => view.id === params.view)) throw notFound();
  },
  head: ({ params }) => {
    const view = VIEWS.find((item) => item.id === params.view);
    return {
      meta: [
        { title: `${view?.name ?? "Growth"} · Sinal` },
        {
          name: "description",
          content: "Catálogo, nove pilares, importação universal e relatórios do Sinal.",
        },
      ],
    };
  },
  component: GrowthPage,
});

function GrowthPage() {
  const { view } = Route.useParams();
  const { user } = useAuth();
  const { dataset, channels } = useGrowth();
  const current = VIEWS.find((item) => item.id === view) ?? VIEWS[0];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 md:p-6">
      <PageHeader
        eyebrow="Sinal · Growth Intelligence"
        title={current.name}
        description="Nove pilares, canais e métricas em uma leitura única para decidir onde colocar verba, o que cortar e qual próximo passo faz sentido."
        actions={
          <Badge variant={dataset.mode === "import" ? "success" : "warning"}>
            {dataset.mode === "sample" ? "Demonstração opcional" : dataset.mode === "empty" ? "Sem dado · conecte canais" : "Dados importados nesta sessão"}
          </Badge>
        }
      />

      <nav aria-label="Visões de Growth" className="flex flex-wrap gap-2">
        {VIEWS.map((item) => (
          <Button
            key={item.id}
            asChild
            size="sm"
            variant={item.id === view ? "secondary" : "ghost"}
          >
            <Link to="/growth/$view" params={{ view: item.id }}>
              {item.name}
            </Link>
          </Button>
        ))}
      </nav>

      {view === "importar" && !canEditData(user) ? (
        <Panel
          title="Sem acesso à importação"
          subtitle="Produção e visualizador só veem números. Importar dados é do administrador ou coadministrador."
        >
          <p className="text-sm text-muted-foreground">
            Peça ao administrador da holding se precisar importar.
          </p>
        </Panel>
      ) : view === "relatorios" && !canUseReports(user) ? (
        <Panel
          title="Sem acesso a relatórios"
          subtitle="Produção só vê números do canal liberado, sem exportar e sem mexer."
        >
          <p className="text-sm text-muted-foreground">
            Quem exporta é administrador, coadministrador ou conta de exportação.
          </p>
        </Panel>
      ) : view === "experimentos" ? (
        <GrowthExperiments />
      ) : view === "catalogo" ? (
        <GrowthCatalog />
      ) : view === "importar" ? (
        <GrowthImport />
      ) : view === "pilares" ? (
        <PillarsView facts={dataset.facts} />
      ) : view === "mapa" ? (
        <HeatMapView facts={dataset.facts} />
      ) : view === "relatorios" ? (
        <ReportsView dataset={dataset} channels={channels} />
      ) : (
        <GroupedView
          facts={dataset.facts}
          groupBy={view === "plataformas" ? "platform" : "channelId"}
          channels={channels}
        />
      )}
    </div>
  );
}

function PillarsView({ facts }: { facts: Fact[] }) {
  const summaries = new Map(pillarSummaries(facts).map((summary) => [summary.pillarId, summary]));
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {PILLARS.map((pillar) => {
        const metrics = METRICS.filter((metric) => metric.pillar === pillar.id);
        const summary = summaries.get(pillar.id);
        return (
          <Panel
            key={pillar.id}
            title={pillar.name}
            subtitle={
              summary
                ? `${summary.metricsWithData} de ${metrics.length} métricas com dado · cobertura ${summary.coveragePercent}% · ${summary.channelsCovered} canais`
                : "Sem dado neste recorte"
            }
          >
            <ul className="space-y-2 text-sm">
              {metrics.map((metric) => (
                <li key={metric.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 break-words">{metric.name}</span>
                  <span className="num shrink-0 text-right text-muted-foreground">
                    {formatMetric(metricValue(facts, metric.id), metric.unit)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        );
      })}
    </div>
  );
}

function GroupedView({
  facts,
  groupBy,
  channels,
}: {
  facts: Fact[];
  groupBy: "channelId" | "platform";
  channels: ReturnType<typeof useGrowth>["channels"];
}) {
  const [sort, setSort] = useState<TableSort | null>(null);
  const groupRows = [...new Set(facts.map((fact) => fact[groupBy]))].sort().map((group) => {
    const scoped = facts.filter((fact) => fact[groupBy] === group);
    return {
      group,
      label:
        groupBy === "channelId"
          ? (channels.find((channel) => channel.id === group)?.name ?? group)
          : group,
      receita: metricValue(scoped, "receita") ?? undefined,
      investimento: metricValue(scoped, "investimento") ?? undefined,
      leads: metricValue(scoped, "leads") ?? undefined,
    };
  });
  const groups = sortRows(groupRows, sort);
  const columns = [
    { key: "label", label: groupBy === "platform" ? "Plataforma" : "Canal", align: "left" },
    { key: "receita", label: "Receita", align: "right" },
    { key: "investimento", label: "Investimento", align: "right" },
    { key: "leads", label: "Leads", align: "right" },
  ] as const;
  return (
    <Panel
      title={groupBy === "platform" ? "Desempenho por plataforma" : "Desempenho por canal"}
      subtitle="Receita confirmada, investimento e leads agregados dos registros disponíveis. Toque no título de uma coluna para ordenar; Sem dado fica por último."
    >
      <div className="mb-3 flex flex-wrap items-center gap-2 md:hidden">
        <label className="text-xs font-medium text-muted-foreground" htmlFor={`ordenar-${groupBy}`}>
          Ordenar por
        </label>
        <select
          id={`ordenar-${groupBy}`}
          className="min-h-11 rounded-lg border bg-card px-3 text-sm"
          value={sort ? `${sort.key}:${sort.direction}` : ""}
          onChange={(e) => {
            const [key, direction] = e.target.value.split(":");
            setSort(key ? { key, direction: direction === "asc" ? "asc" : "desc" } : null);
          }}
        >
          <option value="">Ordem original</option>
          {columns.map((col) => (
            <optgroup key={col.key} label={col.label}>
              <option value={`${col.key}:desc`}>{col.label}: maior primeiro</option>
              <option value={`${col.key}:asc`}>{col.label}: menor primeiro</option>
            </optgroup>
          ))}
        </select>
      </div>
      {groups.length === 0 && (
        <p role="status" className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          Sem dado neste recorte. Conecte a conta do canal ou ajuste o período para ver números
          reais aqui, sem zero fingido.
        </p>
      )}
      <div className="grid gap-3 md:hidden">
        {groups.map(({ group, label }) => {
          const scoped = facts.filter((fact) => fact[groupBy] === group);
          return (
            <article key={group} className="min-w-0 rounded-lg border bg-card p-4">
              <h3 className="text-sm font-semibold break-words">{label}</h3>
              <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
                <div className="min-w-0">
                  <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                    Receita
                  </dt>
                  <dd className="num mt-0.5 font-medium break-words">
                    {formatMetric(metricValue(scoped, "receita"), "currency")}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                    Investimento
                  </dt>
                  <dd className="num mt-0.5 font-medium break-words">
                    {formatMetric(metricValue(scoped, "investimento"), "currency")}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                    Leads
                  </dt>
                  <dd className="num mt-0.5 font-medium break-words">
                    {formatMetric(metricValue(scoped, "leads"), "number")}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
      <div className="hidden max-w-full overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              {columns.map((col) => {
                const active = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("py-1 pr-4 font-medium", col.align === "right" && "text-right")}
                  >
                    <button
                      type="button"
                      onClick={() => setSort((current) => nextSort(current, col.key))}
                      aria-label={`Ordenar por ${col.label}`}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1 rounded-md px-2 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2",
                        col.align === "right" && "flex-row-reverse",
                        active && "text-foreground",
                      )}
                    >
                      {col.label}
                      {active ? (
                        sort.direction === "asc" ? (
                          <ArrowUp className="size-3.5" aria-hidden />
                        ) : (
                          <ArrowDown className="size-3.5" aria-hidden />
                        )
                      ) : (
                        <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map(({ group, label }) => {
              const scoped = facts.filter((fact) => fact[groupBy] === group);
              return (
                <tr key={group} className="border-b last:border-0">
                  <td className="py-3 pr-4 font-medium">{label}</td>
                  <td className="num py-3 pr-4 text-right">
                    {formatMetric(metricValue(scoped, "receita"), "currency")}
                  </td>
                  <td className="num py-3 pr-4 text-right">
                    {formatMetric(metricValue(scoped, "investimento"), "currency")}
                  </td>
                  <td className="num py-3 text-right">
                    {formatMetric(metricValue(scoped, "leads"), "number")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function HeatMapView({ facts }: { facts: Fact[] }) {
  const { channels } = useGrowth();
  const counts = new Map<string, number>();
  for (const channel of channels) {
    for (const pillar of PILLARS) {
      const metricIds = new Set(
        METRICS.filter((metric) => metric.pillar === pillar.id).map((metric) => metric.id),
      );
      counts.set(
        `${channel.id}:${pillar.id}`,
        facts.filter((fact) => fact.channelId === channel.id && metricIds.has(fact.metricId))
          .length,
      );
    }
  }
  const maxCount = Math.max(1, ...counts.values());
  return (
    <Panel
      title="Mapa canal × pilar"
      subtitle="Quantidade de registros por combinação. Célula vazia significa ausência de dado, não desempenho zero."
    >
      <div className="grid gap-3 md:hidden">
        {channels.map((channel) => (
          <article key={channel.id} className="min-w-0 rounded-lg border bg-card p-4">
            <h3 className="text-sm font-semibold break-words">{channel.name}</h3>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {PILLARS.map((pillar) => {
                const count = counts.get(`${channel.id}:${pillar.id}`) ?? 0;
                const intensity = count ? 0.12 + (count / maxCount) * 0.58 : 0;
                return (
                  <div
                    key={pillar.id}
                    className="min-w-0 rounded-md border px-1 py-2"
                    style={
                      count
                        ? {
                            backgroundColor: `color-mix(in oklab, var(--primary) ${Math.round(intensity * 100)}%, transparent)`,
                          }
                        : undefined
                    }
                  >
                    <dt className="text-[11px] leading-snug break-words text-muted-foreground">
                      {pillar.name}
                    </dt>
                    <dd
                      className="num mt-1 text-sm font-semibold"
                      aria-label={count ? `${count} registros` : "Sem dado"}
                    >
                      {count || "—"}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </article>
        ))}
      </div>
      <div className="hidden max-w-full overflow-x-auto md:block">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="border-b text-muted-foreground">
            <tr>
              <th className="py-3 pr-4 font-medium">Canal</th>
              {PILLARS.map((pillar) => (
                <th key={pillar.id} className="px-2 py-3 text-center font-medium">
                  {pillar.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {channels.map((channel) => (
              <tr key={channel.id} className="border-b last:border-0">
                <td className="py-3 pr-4 font-medium">{channel.name}</td>
                {PILLARS.map((pillar) => {
                  const count = counts.get(`${channel.id}:${pillar.id}`) ?? 0;
                  const intensity = count ? 0.12 + (count / maxCount) * 0.58 : 0;
                  return (
                    <td key={pillar.id} className="px-2 py-3 text-center">
                      <span
                        aria-label={
                          count
                            ? `${channel.name}, ${pillar.name}: ${count} registros`
                            : `${channel.name}, ${pillar.name}: sem dado`
                        }
                        title={count ? `${count} registros` : "Sem dado"}
                        className={cn(
                          "inline-flex min-w-8 justify-center rounded-sm px-1.5 py-1",
                          count ? "text-foreground" : "text-muted-foreground",
                        )}
                        style={
                          count
                            ? {
                                backgroundColor: `color-mix(in oklab, var(--primary) ${Math.round(intensity * 100)}%, transparent)`,
                              }
                            : undefined
                        }
                      >
                        {count || "—"}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function ReportsView({
  dataset,
  channels,
}: {
  dataset: GrowthDataset;
  channels: ReturnType<typeof useGrowth>["channels"];
}) {
  const [brandId, setBrandId] = useState("todas");
  const [channelId, setChannelId] = useState("todos");
  const [pillarId, setPillarId] = useState("todos");
  const [metricId, setMetricId] = useState("todas");
  const [query, setQuery] = useState("");
  const { user } = useAuth();
  const scopedFacts = useMemo(
    () =>
      dataset.facts.filter(
        (f) => canViewBrand(user, f.brandId) && canViewGrowthChannel(user, f.channelId),
      ),
    [dataset.facts, user],
  );
  const filtered = useMemo(
    () => filterReportFacts(scopedFacts, { brandId, channelId, pillarId, metricId, query }),
    [brandId, channelId, scopedFacts, metricId, pillarId, query],
  );
  const metricOptions = METRICS.filter(
    (metric) => pillarId === "todos" || metric.pillar === pillarId,
  );
  const clearFilters = () => {
    setBrandId("todas");
    setChannelId("todos");
    setPillarId("todos");
    setMetricId("todas");
    setQuery("");
  };
  const exportCsv = () => {
    downloadText(
      buildReportCsv(filtered, channels, dataset),
      `sinal-relatorio-${dataset.mode}-${filtered.length}-registros.csv`,
      "text/csv;charset=utf-8",
    );
  };
  const [exportStatus, setExportStatus] = useState("");
  const [exporting, setExporting] = useState(false);
  const runExport = async (kind: "png" | "pdf" | "whatsapp") => {
    setExporting(true);
    setExportStatus("");
    try {
      const summary = summarizeReport(filtered, channels, dataset);
      if (kind === "png") {
        downloadBlob(await renderReportImage(summary, "image/png"), reportFileName(summary, "png"));
        setExportStatus("PNG executivo baixado, pronto para enviar no WhatsApp.");
      } else if (kind === "pdf") {
        downloadBlob(await renderReportPdf(summary), reportFileName(summary, "pdf"));
        setExportStatus("PDF de uma página baixado, pronto para enviar no WhatsApp.");
      } else {
        const blob = await renderReportImage(summary, "image/png");
        const file = new File([blob], reportFileName(summary, "png"), { type: "image/png" });
        const outcome = await shareReportFile(file, buildWhatsAppText(summary));
        setExportStatus(
          outcome === "shared"
            ? "Relatório compartilhado com a imagem anexada."
            : outcome === "cancelled"
              ? "Compartilhamento cancelado. Nada foi enviado."
              : "Baixei a imagem e abri o WhatsApp com o texto pronto: anexe a imagem baixada na conversa.",
        );
      }
    } catch {
      setExportStatus("Não consegui gerar o arquivo agora. Tente de novo ou exporte o CSV.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <Panel
      title="Relatório de Growth"
      subtitle={`${filtered.length} de ${scopedFacts.length} registros do seu escopo · ${
        dataset.mode === "sample" ? "demonstração opcional identificada" : dataset.mode === "empty" ? "sem dado · conecte canais ou importe" : "importação da sessão"
      }`}
    >
      <div className="space-y-5">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Filtre, confira a prévia e exporte exatamente o recorte mostrado: CSV completo, PNG ou PDF
          executivo legível no celular e compartilhamento para o WhatsApp com o resumo do recorte.
          Sem dado aparece como sem dado, nunca como zero.
        </p>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <GrowthSelect
            label="Empresa"
            value={brandId}
            onChange={setBrandId}
            options={[{ id: "todas", name: "Todas" }, ...BRANDS]}
          />
          <GrowthSelect
            label="Canal"
            value={channelId}
            onChange={setChannelId}
            options={[{ id: "todos", name: "Todos" }, ...channels]}
          />
          <GrowthSelect
            label="Pilar"
            value={pillarId}
            onChange={(value) => {
              setPillarId(value);
              setMetricId("todas");
            }}
            options={[{ id: "todos", name: "Todos" }, ...PILLARS]}
          />
          <GrowthSelect
            label="Métrica"
            value={metricId}
            onChange={setMetricId}
            options={[{ id: "todas", name: "Todas" }, ...metricOptions]}
          />
          <label className="grid min-w-0 gap-1.5 text-xs text-muted-foreground">
            <span>Buscar campanha, plataforma ou fonte</span>
            <Input
              aria-label="Buscar campanha, plataforma ou fonte"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ex.: Meta Ads"
              className="bg-card text-foreground"
            />
          </label>
        </div>

        <RevenueStatus dataset={dataset} />

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Receita no recorte", formatMetric(metricValue(filtered, "receita"), "currency")],
            [
              "Investimento no recorte",
              formatMetric(metricValue(filtered, "investimento"), "currency"),
            ],
            ["Leads no recorte", formatMetric(metricValue(filtered, "leads"), "number")],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border bg-card p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="num mt-1 text-lg font-semibold">{value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-3 md:hidden">
          {filtered.slice(0, 20).map((fact, index) => {
            const metric = METRICS.find((item) => item.id === fact.metricId);
            return (
              <article
                key={`${fact.date}-${fact.brandId}-${fact.channelId}-${fact.metricId}-${index}`}
                className="min-w-0 rounded-lg border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 text-sm font-semibold break-words">
                    {metric?.name ?? fact.metricId}
                  </h3>
                  <span className="num shrink-0 text-sm font-semibold">
                    {formatMetric(fact.value, metric?.unit ?? "number")}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Data
                    </dt>
                    <dd className="mt-0.5 break-words">{fact.date}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Empresa
                    </dt>
                    <dd className="mt-0.5 break-words">
                      {BRANDS.find((brand) => brand.id === fact.brandId)?.name ?? fact.brandId}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Canal
                    </dt>
                    <dd className="mt-0.5 break-words">
                      {channels.find((channel) => channel.id === fact.channelId)?.name ??
                        fact.channelId}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Campanha
                    </dt>
                    <dd className="mt-0.5 break-words">{fact.campaign}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
          {!filtered.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhum registro neste recorte. Ajuste os filtros para exportar.
            </p>
          )}
        </div>
        <div className="hidden max-w-full overflow-x-auto border-y md:block">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th className="py-3 pr-4 font-medium">Data</th>
                <th className="py-3 pr-4 font-medium">Empresa</th>
                <th className="py-3 pr-4 font-medium">Canal</th>
                <th className="py-3 pr-4 font-medium">Campanha</th>
                <th className="py-3 pr-4 font-medium">Métrica</th>
                <th className="py-3 text-right font-medium">Valor</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 20).map((fact, index) => {
                const metric = METRICS.find((item) => item.id === fact.metricId);
                return (
                  <tr
                    key={`${fact.date}-${fact.brandId}-${fact.channelId}-${fact.metricId}-${index}`}
                    className="border-b last:border-0"
                  >
                    <td className="py-3 pr-4">{fact.date}</td>
                    <td className="py-3 pr-4">
                      {BRANDS.find((brand) => brand.id === fact.brandId)?.name ?? fact.brandId}
                    </td>
                    <td className="py-3 pr-4">
                      {channels.find((channel) => channel.id === fact.channelId)?.name ??
                        fact.channelId}
                    </td>
                    <td className="py-3 pr-4">{fact.campaign}</td>
                    <td className="py-3 pr-4">{metric?.name ?? fact.metricId}</td>
                    <td className="num py-3 text-right">
                      {formatMetric(fact.value, metric?.unit ?? "number")}
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    Nenhum registro neste recorte. Ajuste os filtros para exportar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 20 && (
          <p className="text-xs text-muted-foreground">
            Prévia dos primeiros 20 registros. O CSV exporta os {filtered.length} registros do
            recorte.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {canExport(user) ? (
            <>
              <Button
                onClick={() => void runExport("whatsapp")}
                disabled={!filtered.length || exporting}
              >
                <MessageCircle /> Enviar para o WhatsApp
              </Button>
              <Button
                variant="outline"
                onClick={() => void runExport("png")}
                disabled={!filtered.length || exporting}
              >
                <FileImage /> Baixar PNG
              </Button>
              <Button
                variant="outline"
                onClick={() => void runExport("pdf")}
                disabled={!filtered.length || exporting}
              >
                <FileText /> Baixar PDF
              </Button>
              <Button variant="outline" onClick={exportCsv} disabled={!filtered.length}>
                <Download /> Exportar CSV filtrado
              </Button>
            </>
          ) : (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              Visualizador vê o relatório, mas não exporta.
            </p>
          )}
          <Button variant="outline" onClick={clearFilters}>
            Limpar filtros
          </Button>
        </div>
        {exportStatus && (
          <p role="status" className="text-sm text-muted-foreground">
            {exportStatus}
          </p>
        )}
      </div>
    </Panel>
  );
}

function formatMetric(
  value: number | null,
  unit: "number" | "currency" | "percent" | "multiplier",
) {
  return value === null ? "Sem dado" : formatValue(value, unit);
}

function RevenueStatus({ dataset }: { dataset: GrowthDataset }) {
  const revenue = revenueReconciliation(dataset);
  if (revenue.status === "sem-conferencia") {
    return (
      <p role="status" className="rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm">
        Receita sem conferência: importe <code>receita_real</code> do CRM ou e-commerce para a
        receita confirmada e o ROAS entrarem na leitura. Sem essa fonte, o Sinal mostra sem dado em
        vez de fingir zero.
      </p>
    );
  }
  return (
    <p role="status" className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
      Receita conferida no CRM ou e-commerce:{" "}
      <span className="num font-medium text-foreground">
        {formatMetric(revenue.confirmed, "currency")}
      </span>{" "}
      · atribuída a canais:{" "}
      <span className="num font-medium text-foreground">
        {formatMetric(revenue.attributed, "currency")}
      </span>{" "}
      · não atribuída:{" "}
      <span className="num font-medium text-foreground">
        {formatMetric(revenue.unattributed, "currency")}
      </span>
      .
    </p>
  );
}
