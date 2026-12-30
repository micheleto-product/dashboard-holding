import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useAppState } from "@/components/bi/app-state";
import { KpiGrid } from "@/components/bi/kpi-card";
import { PageHeader, Panel } from "@/components/bi/panel";
import { ChartRenderer } from "@/components/bi/chart-renderer";
import { DataTable } from "@/components/bi/data-table";
import { BrandMark } from "@/components/bi/app-sidebar";
import { getBrand } from "@/lib/bi/brands";
import { getSection } from "@/lib/bi/sections.meta";
import { getSectionData } from "@/lib/bi/sections.data";
import { periodLabel } from "@/lib/bi/period";
import {
  isDemoSectionPage,
  isMediaSection,
  LINKEDIN_CONNECTOR,
  LINKEDIN_REAL_SNAPSHOT,
} from "@/lib/bi/media-connectors";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/components/bi/auth-state";
import { LinkedInConnect } from "@/components/bi/linkedin-connect";
import { canViewBrand, canViewSection, permissionLabel } from "@/lib/bi/auth";

export const Route = createFileRoute("/marca/$brandId/$section")({
  loader: ({ params }) => {
    const brand = getBrand(params.brandId);
    const section = getSection(params.section);
    if (!brand || !section) throw notFound();
    return {
      brandName: brand.name,
      sectionTitle: section.title,
      sectionDescription: section.description,
    };
  },
  head: ({ loaderData }) => {
    const title = loaderData
      ? `${loaderData.sectionTitle} · ${loaderData.brandName}`
      : "Página indisponível";
    const description = loaderData
      ? `${loaderData.sectionDescription} — ${loaderData.brandName}.`
      : "Esta página não existe.";
    return {
      meta: [
        { title: `${title} · Holding Growth Intelligence` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: BrandSectionPage,
});

function BrandSectionPage() {
  const { brandId, section: sectionId } = Route.useParams();
  const { period, setBrandId } = useAppState();
  const brand = getBrand(brandId)!;
  const section = getSection(sectionId)!;

  useEffect(() => {
    setBrandId(brandId);
  }, [brandId, setBrandId]);

  const { user } = useAuth();
  const data = useMemo(() => getSectionData(brand, sectionId, period), [brand, sectionId, period]);
  if (!canViewBrand(user, brandId) || !canViewSection(user, sectionId)) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <div className="rounded-2xl border bg-card p-6 text-center">
          <h1 className="text-xl font-semibold">Sem acesso a esta empresa ou canal</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Seu cargo vê {user ? permissionLabel(user) : "apenas o canal dele"}. Diretor de
            Marketing e CEO veem tudo.
          </p>
        </div>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 md:p-6" key={`${brandId}-${sectionId}`}>
      <PageHeader
        eyebrow={`${brand.name} · ${periodLabel(period)}`}
        title={section.title}
        description={section.description}
        actions={
          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
            <BrandMark initials={brand.initials} className="size-6 text-[10px]" />
            <span className="text-xs text-muted-foreground">{brand.segment}</span>
          </div>
        }
      />
      {!isMediaSection(sectionId) && isDemoSectionPage(brandId, sectionId) ? (
        <p role="note" className="rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
          Demonstração identificada: KPIs, gráficos e tabela desta página são dados de amostra,
          não números reais de {brand.name}. Não usar para decidir verba.
        </p>
      ) : null}
      {isMediaSection(sectionId) ? (
        <div
          className="rounded-lg border border-dashed bg-card p-4 text-sm text-muted-foreground"
          role="status"
        >
          <strong className="text-foreground">{section.title} separado em Mídias.</strong>{" "}
          {sectionId === "linkedin" ? (
            brandId === LINKEDIN_CONNECTOR.brandId ? (
              <>
                {LINKEDIN_CONNECTOR.statusLabel} na {LINKEDIN_CONNECTOR.brandName}.{" "}
                {LINKEDIN_CONNECTOR.demoNotice} Fonte atual: {LINKEDIN_CONNECTOR.currentSource}.{" "}
                {LINKEDIN_CONNECTOR.nextStep} {LINKEDIN_CONNECTOR.safeguards.join(". ")}.
              </>
            ) : (
              <>
                O LinkedIn pessoal de Guilherme conecta na {LINKEDIN_CONNECTOR.brandName}, não em{" "}
                {brand.name}. Dados reais do perfil pessoal ficam na {LINKEDIN_CONNECTOR.brandName}.
                Aqui, os números são demonstração identificada até uma fonte própria desta empresa
                ser conectada ou importada por CSV.
              </>
            )
          ) : (
            <>
              Os números exibidos são dados de demonstração identificados até conectar a fonte
              oficial ou importar CSV pela importação universal.
            </>
          )}
        </div>
      ) : null}
      {sectionId === "linkedin" && brandId === LINKEDIN_CONNECTOR.brandId ? (
        <>
          <LinkedInConnect />
          <LinkedInRealData />
        </>
      ) : (
        <>
          <KpiGrid kpis={data.kpis} />
          <div className="grid gap-4 xl:grid-cols-2">
            {data.charts.map((chart) => (
              <Panel key={chart.title} title={chart.title} subtitle={chart.subtitle}>
                <ChartRenderer spec={chart} />
              </Panel>
            ))}
          </div>
          <Panel title={data.table.title} subtitle={data.table.subtitle}>
            <DataTable spec={data.table} />
          </Panel>
        </>
      )}
    </div>
  );
}

function RealMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card p-4">
      <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="num mt-1 text-xl font-semibold break-words">{value}</dd>
    </div>
  );
}

function LinkedInRealData() {
  const r = LINKEDIN_REAL_SNAPSHOT;
  return (
    <div className="space-y-4">
      <Panel
        title="Perfil pessoal · dados reais"
        subtitle={`Lidos do LinkedIn em ${r.readAtLabel}. Sem demonstração nesta página.`}
        actions={<Badge variant="success">Dados reais</Badge>}
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <RealMetric label="Conexões" value={String(r.profile.connections)} />
          <RealMetric label="Seguidores" value={String(r.profile.followers)} />
          <RealMetric
            label="Visualizações do perfil · 90 dias"
            value={String(r.profile.profileViews90d)}
          />
          <RealMetric
            label="Impressões de publicação · 7 dias"
            value={String(r.profile.postImpressions7d)}
          />
          <RealMetric label="Ocorrências em pesquisa" value={String(r.profile.searchAppearances)} />
        </dl>
      </Panel>
      <Panel
        title="Post do Sinal · dados reais"
        subtitle="Zeros abaixo são zeros reais lidos, não ausência de dado."
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <RealMetric label="Impressões" value={String(r.sinalPost.impressions)} />
          <RealMetric label="Reações" value={String(r.sinalPost.reactions)} />
          <RealMetric label="Comentários" value={String(r.sinalPost.comments)} />
          <RealMetric label="Compartilhamentos" value={String(r.sinalPost.shares)} />
          <RealMetric label="Salvamentos" value={String(r.sinalPost.saves)} />
          <RealMetric label="Envios" value={String(r.sinalPost.sends)} />
          <RealMetric label="Seguidores obtidos" value={String(r.sinalPost.followersGained)} />
          <RealMetric
            label="Visualizações do perfil pela publicação"
            value={String(r.sinalPost.profileViewsFromPost)}
          />
        </dl>
      </Panel>
      <Panel
        title={`Página ${r.companyPage.name} · dados reais`}
        subtitle="Últimos 7 dias quando indicado."
      >
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <RealMetric label="Seguidores" value={String(r.companyPage.followers)} />
          <RealMetric
            label="Ocorrências em pesquisa · 7 dias"
            value={`${r.companyPage.searchAppearances7d} (${String(r.companyPage.searchAppearancesChangePercent).replace(".", ",")}%)`}
          />
          <RealMetric label="Novos seguidores" value={String(r.companyPage.newFollowers)} />
          <RealMetric label="Impressões" value={String(r.companyPage.impressions)} />
          <RealMetric label="Visitantes" value={String(r.companyPage.visitors)} />
        </dl>
      </Panel>
    </div>
  );
}
