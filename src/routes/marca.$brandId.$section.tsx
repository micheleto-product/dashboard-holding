import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAppState } from "@/components/bi/app-state";
import { PageHeader } from "@/components/bi/panel";
import { BrandMark } from "@/components/bi/app-sidebar";
import { getBrand } from "@/lib/bi/brands";
import { getSection } from "@/lib/bi/sections.meta";
import { periodLabel } from "@/lib/bi/period";
import { isMediaSection, LINKEDIN_CONNECTOR } from "@/lib/bi/media-connectors";
import { useAuth } from "@/components/bi/auth-state";
import { LinkedInConnect } from "@/components/bi/linkedin-connect";
import { MetaRealData } from "@/components/bi/channel-real-data";
import {
  CrmRealData,
  GoogleRealData,
  NoRealDataPanel,
  TikTokRealData,
} from "@/components/bi/real-panels";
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
        { title: `${title} · Sinal` },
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 md:p-6" key={`${brandId}-${sectionId}`}>
      <PageHeader
        eyebrow={`${brand.name} · ${periodLabel(period)}`}
        title={section.title}
        description={section.description}
        actions={
          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
            <BrandMark initials={brand.initials} brandId={brand.id} className="size-6 text-[10px]" />
            <span className="text-xs text-muted-foreground">{brand.segment}</span>
          </div>
        }
      />
      {isMediaSection(sectionId) ? (
        <div
          className="rounded-lg border border-dashed bg-card p-4 text-sm text-muted-foreground"
          role="status"
        >
          <strong className="text-foreground">{section.title} separado em Mídias.</strong>{" "}
          {sectionId === "linkedin" ? (
            brandId === LINKEDIN_CONNECTOR.brandId ? (
              <>Estado e dados reais logo abaixo, direto da API oficial.</>
            ) : (
              <>
                O LinkedIn pessoal conecta na {LINKEDIN_CONNECTOR.brandName}. Aqui, sem dado até
                conectar a fonte desta empresa.
              </>
            )
          ) : (
            <>Estado e dados reais logo abaixo, direto da fonte oficial conectada.</>
          )}
        </div>
      ) : null}
      {sectionId === "linkedin" ? (
        brandId === LINKEDIN_CONNECTOR.brandId ? (
          <LinkedInConnect />
        ) : (
          <NoRealDataPanel>
            O LinkedIn pessoal está conectado na {LINKEDIN_CONNECTOR.brandName}. Para esta
            empresa, conecte a fonte dela em Conectar contas. Sem conexão, sem número.
          </NoRealDataPanel>
        )
      ) : sectionId === "instagram" || sectionId === "facebook" ? (
        <MetaRealData
          brandId={brandId}
          brandName={brand.name}
          service={sectionId}
          title={section.title}
        />
      ) : sectionId === "meta-ads" ? (
        <div className="space-y-4">
          <MetaRealData
            brandId={brandId}
            brandName={brand.name}
            service="meta-ads"
            title="Meta Ads"
          />
          <GoogleRealData
            brandId={brandId}
            brandName={brand.name}
            service="google-ads"
            title="Google Ads"
          />
        </div>
      ) : sectionId === "site-seo" ? (
        <div className="space-y-4">
          <GoogleRealData
            brandId={brandId}
            brandName={brand.name}
            service="ga4"
            title="Google Analytics 4"
          />
          <GoogleRealData
            brandId={brandId}
            brandName={brand.name}
            service="search-console"
            title="Google Search Console"
          />
          <GoogleRealData
            brandId={brandId}
            brandName={brand.name}
            service="youtube"
            title="YouTube"
          />
        </div>
      ) : sectionId === "tiktok" ? (
        <TikTokRealData brandId={brandId} brandName={brand.name} />
      ) : sectionId === "revops" ? (
        <CrmRealData brandId={brandId} brandName={brand.name} />
      ) : (
        <NoRealDataPanel>
          Sem dado nesta empresa ainda. Conecte os canais em Conectar contas ou importe um CSV;
          os números aparecem conforme cada fonte entra, sem demonstração no lugar.
        </NoRealDataPanel>
      )}
    </div>
  );
}
