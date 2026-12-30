import { useState, type ReactNode } from "react";
import {
  BarChart3,
  ChevronDown,
  Database,
  Facebook,
  Instagram,
  Linkedin,
  Megaphone,
  MessageCircle,
  Music2,
  Search,
  Target,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  GOOGLE_SERVICE_IDS,
  META_SERVICE_IDS,
  ONE_TOUCH_CONNECTORS,
  type GoogleServiceId,
  type MetaServiceId,
} from "@/lib/bi/one-touch-connectors";
import { LinkedInConnect } from "./linkedin-connect";
import { GoogleConnect } from "./google-connect";
import { MetaConnect } from "./meta-connect";
import { TikTokConnect } from "./tiktok-connect";
import { CrmConnect } from "./crm-connect";
import { useAppState } from "./app-state";
import { BRANDS } from "@/lib/bi/brands";

const ICONS: Record<string, LucideIcon> = {
  linkedin: Linkedin,
  instagram: Instagram,
  facebook: Facebook,
  "meta-ads": Megaphone,
  ga4: BarChart3,
  "search-console": Search,
  "google-ads": Target,
  youtube: Youtube,
  tiktok: Music2,
  whatsapp: MessageCircle,
  crm: Database,
};

/**
 * Conectar contas, lista sucinta e expansível (referência de Guilherme):
 * linha com ícone, nome inteiro, informação curta, estado e botãozinho de
 * expandir. Nada de nome cortado: o botão Conectar só aparece ao expandir,
 * junto da informação necessária. Plataforma em preparação fica com o
 * botão desativado, sem fingir conexão.
 */
export function IntegrationsSheet({ trigger }: { trigger: ReactNode }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { brandId } = useAppState();
  const brandName = BRANDS.find((b) => b.id === brandId)?.name || brandId;

  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="w-full overflow-y-auto p-4 sm:max-w-xl sm:p-6">
        <SheetHeader>
          <SheetTitle>Conectar contas</SheetTitle>
          <SheetDescription>
            Contas da {brandName}. Expanda e toque em Conectar para autorizar na plataforma.
          </SheetDescription>
        </SheetHeader>
        <ul className="mt-6 space-y-2">
          {ONE_TOUCH_CONNECTORS.map((connector) => {
            const Icon = ICONS[connector.id] ?? BarChart3;
            const expanded = expandedId === connector.id;
            const toggle = () => setExpandedId(expanded ? null : connector.id);
            if ((GOOGLE_SERVICE_IDS as readonly string[]).includes(connector.id)) {
              return (
                <li key={connector.id}>
                  <GoogleConnect
                    service={connector.id as GoogleServiceId}
                    name={connector.name}
                    info={connector.info}
                    icon={Icon}
                    expanded={expanded}
                    onToggle={toggle}
                  />
                </li>
              );
            }
            if ((META_SERVICE_IDS as readonly string[]).includes(connector.id)) {
              return (
                <li key={connector.id}>
                  <MetaConnect
                    service={connector.id as MetaServiceId}
                    name={connector.name}
                    info={connector.info}
                    icon={Icon}
                    expanded={expanded}
                    onToggle={toggle}
                  />
                </li>
              );
            }
            if (connector.id === "tiktok") {
              return (
                <li key={connector.id}>
                  <TikTokConnect
                    name={connector.name}
                    info={connector.info}
                    icon={Icon}
                    expanded={expanded}
                    onToggle={toggle}
                  />
                </li>
              );
            }
            if (connector.id === "crm") {
              return (
                <li key={connector.id}>
                  <CrmConnect
                    name={connector.name}
                    info={connector.info}
                    icon={Icon}
                    expanded={expanded}
                    onToggle={toggle}
                  />
                </li>
              );
            }
            if (connector.id === "linkedin") {
              return (
                <li key={connector.id}>
                  <LinkedInConnect expandable expanded={expanded} onToggle={toggle} />
                </li>
              );
            }
            const panelId = `conectar-${connector.id}`;
            return (
              <li key={connector.id} className="rounded-lg border bg-card">
                <button
                  type="button"
                  onClick={toggle}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  aria-label={`${expanded ? "Recolher" : "Expandir"} ${connector.name}`}
                  className="flex min-h-16 w-full items-center gap-3 rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-snug">
                      {connector.name}
                    </span>
                    <span className="block text-xs leading-snug text-muted-foreground">
                      {connector.info}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-warning">
                      <span className="size-1.5 shrink-0 rounded-full bg-warning" aria-hidden />
                      Em preparação
                    </span>
                  </span>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border text-muted-foreground">
                    <ChevronDown
                      className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </span>
                </button>
                {expanded && (
                  <div id={panelId} className="border-t px-3 py-3">
                    <p className="text-sm text-muted-foreground">
                      Aguardando liberação da plataforma. Quando abrir, é um toque: entrar,
                      autorizar e voltar conectado.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3 min-h-11 w-full sm:w-auto sm:px-6"
                      disabled
                      aria-label={`Conectar ${connector.name}`}
                    >
                      Conectar
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
