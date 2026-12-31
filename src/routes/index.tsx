import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useAppState } from "@/components/bi/app-state";
import { useGrowth } from "@/components/bi/growth-state";
import { useAuth } from "@/components/bi/auth-state";
import { canViewBrand, canViewHoldingSummary, canViewSection, permissionLabel } from "@/lib/bi/auth";
import { SECTIONS } from "@/lib/bi/sections.meta";
import { BRANDS } from "@/lib/bi/brands";
import { bestActions, datasetForecast } from "@/lib/bi/forecast";
import { OnboardingGuide } from "@/components/bi/onboarding-guide";
import { PageHeader, Panel } from "@/components/bi/panel";
import { BrandMark } from "@/components/bi/app-sidebar";
import { Button } from "@/components/ui/button";
import { periodLabel } from "@/lib/bi/period";
import { formatValue, type ValueFormat } from "@/lib/bi/format";
import { metricValue } from "@/lib/bi/growth-data";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Resumo Executivo · Sinal" },
    { name: "description", content: "Conta zerada até conectar canais: dados reais aparecem conforme cada fonte entra, sem demonstração." },
    { property: "og:title", content: "Resumo Executivo · Sinal" },
    { property: "og:description", content: "Dados reais por empresa e canal conectado, ausência como Sem dado." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: HoldingSummary,
});

const KPIS: { label: string; metric: string; format: ValueFormat }[] = [
  { label: "Receita confirmada", metric: "receita", format: "currency" },
  { label: "Investimento em marketing", metric: "investimento", format: "currency" },
  { label: "CAC", metric: "cac", format: "currency" },
  { label: "ROAS", metric: "roas", format: "multiplier" },
  { label: "Leads", metric: "leads", format: "number" },
];

function HoldingSummary() {
  const { period } = useAppState();
  const { dataset } = useGrowth();
  const { user } = useAuth();
  const forecast = datasetForecast(dataset, "receita");
  const actions = bestActions(dataset).slice(0, 3);
  const brands = BRANDS.filter((b) => canViewBrand(user, b.id));
  const empty = dataset.mode === "empty";
  const source = dataset.mode === "sample" ? "Demonstração opcional, separada da conta" : dataset.mode === "import" ? "Dados importados nesta sessão" : "Sem dado consolidado ainda · conecte canais";
  if (!canViewHoldingSummary(user)) {
    const allowed = brands.flatMap((brand) => SECTIONS.filter((s) => canViewSection(user, s.id)).map((section) => ({ brand, section })));
    return (
      <div className="mx-auto max-w-[1440px] space-y-6 p-4 md:p-6">
        <PageHeader eyebrow={`Seu escopo · ${periodLabel(period)}`} title="Resumo do seu canal" description={user ? `${user.name} · ${user.roleLabel} · ${permissionLabel(user)}` : "Entre para ver o seu escopo."} />
        <Panel title="Decisão no seu escopo" subtitle={source}>
          {forecast ? <p className="text-sm">{forecast.recommendation}</p> : <p className="text-sm text-muted-foreground">Sem dado suficiente. Conecte o canal para os números aparecerem; ausência não vira zero.</p>}
        </Panel>
        <Panel title="Suas páginas liberadas" subtitle="Só empresas e canais do seu acesso.">
          <div className="flex flex-wrap gap-2">{allowed.map(({brand,section}) => <Button key={`${brand.id}-${section.id}`} asChild variant="outline" size="sm"><Link to="/marca/$brandId/$section" params={{brandId:brand.id,section:section.id}}>{brand.name} · {section.title} <ArrowRight /></Link></Button>)}</div>
        </Panel>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 md:p-6">
      <PageHeader eyebrow={`Visão Corporativa · ${periodLabel(period)}`} title="Resumo Executivo" description="Dados reais conforme os canais são conectados em cada empresa." />
      <OnboardingGuide />
      <p role="note" className="rounded-lg border bg-card px-4 py-3 text-sm">
        {empty ? "Conta zerada: nenhum número de demonstração. Conecte canais em cada empresa e os dados reais aparecem na página do canal; o consolidado entra quando houver fonte de receita, investimento ou leads." : source + ". Canal conectado mostra o dado real na página dele, com fonte e hora."}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {KPIS.map((k) => { const v = metricValue(dataset.facts, k.metric); return (
          <article key={k.metric} className="surface p-4">
            <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
            <p className="num font-display mt-2 text-[2rem] leading-none font-bold">{v === null ? "Sem dado" : formatValue(v, k.format)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{v === null ? "conecte a fonte para aparecer" : source}</p>
          </article>); })}
      </div>
      <Panel title="Decisão · previsão e melhor ação" subtitle={source}>
        {forecast ? <div className="grid gap-3 md:grid-cols-3">
          <article className="rounded-lg border bg-card p-4"><p className="text-[11px] uppercase text-muted-foreground">Próximos 30 dias · base</p><p className="num mt-2 text-2xl font-semibold">{formatValue(forecast.scenario.base, "currency")}</p><p className="mt-2 text-sm text-muted-foreground">{forecast.story}</p></article>
          <article className="rounded-lg border bg-card p-4"><p className="text-[11px] uppercase text-muted-foreground">Probabilidade de subir</p><p className="num mt-2 text-2xl font-semibold">{forecast.probabilityUp}%</p><p className="mt-2 text-sm text-muted-foreground">Confiança {forecast.confidence}%</p></article>
          <article className="rounded-lg border bg-card p-4"><p className="text-[11px] uppercase text-muted-foreground">Melhor ação agora</p><p className="mt-2 text-sm">{forecast.recommendation}</p>{actions[0] && <p className="mt-2 text-sm text-muted-foreground">Prioridade: {actions[0].label}</p>}</article>
        </div> : <p className="text-sm text-muted-foreground">Previsão sem dado suficiente: conecte canais ou importe pelo menos 7 dias reais. Ausência não vira zero.</p>}
      </Panel>
      <Panel title="Empresas" subtitle="Cada empresa começa zerada e ganha números conforme conecta os canais dela.">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {brands.map((brand) => { const records = dataset.facts.filter((f) => f.brandId === brand.id).length; return (
            <article key={brand.id} className="rounded-lg border bg-card p-4">
              <div className="flex items-center gap-3"><BrandMark initials={brand.initials} brandId={brand.id} /><div className="min-w-0"><p className="font-medium break-words">{brand.name}</p><p className="text-[11px] text-muted-foreground">{brand.segment}</p></div></div>
              <p className="mt-3 text-sm text-muted-foreground">{records ? `${records} registros no consolidado desta sessão` : "Sem dado consolidado · canais conectados aparecem na página de cada canal"}</p>
              <Button asChild variant="ghost" size="sm" className="mt-2 px-0"><Link to="/marca/$brandId/$section" params={{brandId:brand.id,section:"instagram"}}>Ver canais da empresa <ArrowRight /></Link></Button>
            </article>); })}
        </div>
      </Panel>
    </div>
  );
}
