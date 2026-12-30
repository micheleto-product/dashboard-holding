import { useState, type ReactNode } from "react";
import {
  BarChart3,
  ChevronDown,
  Database,
  Eye,
  EyeOff,
  Facebook,
  Instagram,
  Linkedin,
  Megaphone,
  MessageCircle,
  Music2,
  Search,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { BRANDS } from "@/lib/bi/brands";
import { LINKEDIN_CONNECTOR } from "@/lib/bi/media-connectors";
import { WHATSAPP_CONNECTOR } from "@/lib/bi/whatsapp";
import type { Tone } from "@/lib/bi/types";
import { cn } from "@/lib/utils";
import { useAppState } from "./app-state";
import { useAuth } from "./auth-state";
import { canViewBrand } from "@/lib/bi/auth";

type Field = { key: string; label: string; placeholder: string; secret?: boolean };
type IntegrationDef = {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  fields: Field[];
  prepared?: boolean;
  notice?: string;
};

const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "crm",
    name: "CRM",
    description: "HubSpot, RD Station ou Salesforce — funil e receita",
    icon: Database,
    fields: [
      { key: "provider", label: "Plataforma", placeholder: "HubSpot" },
      { key: "token", label: "Token de API", placeholder: "pat-na1-••••", secret: true },
    ],
  },
  {
    id: "ga4",
    name: "Google Analytics 4",
    description: "Sessões, usuários e conversões do site",
    icon: BarChart3,
    fields: [
      { key: "property", label: "ID da Propriedade", placeholder: "properties/123456789" },
      {
        key: "key",
        label: "Chave da conta de serviço",
        placeholder: '{ "type": "service_account" … }',
        secret: true,
      },
    ],
  },
  {
    id: "gsc",
    name: "Google Search Console",
    description: "Impressões, cliques e posição orgânica",
    icon: Search,
    fields: [{ key: "site", label: "URL do site", placeholder: "sc-domain:empresa.com.br" }],
  },
  {
    id: "meta",
    name: "Meta Ads",
    description: "Campanhas, investimento e ROAS",
    icon: Megaphone,
    fields: [
      { key: "account", label: "ID da Conta de Anúncios", placeholder: "act_1234567890" },
      { key: "token", label: "Token de acesso", placeholder: "EAAB••••", secret: true },
    ],
  },
  {
    id: "instagram",
    name: "Instagram Graph API",
    description: "Seguidores, alcance e engajamento",
    icon: Instagram,
    fields: [
      { key: "account", label: "ID da conta Business", placeholder: "17841400000000000" },
      { key: "token", label: "Token de acesso", placeholder: "IGQV••••", secret: true },
    ],
  },
  {
    id: "facebook",
    name: "Facebook Pages",
    description: "Alcance e engajamento da página",
    icon: Facebook,
    fields: [
      { key: "page", label: "ID da Página", placeholder: "1029384756" },
      { key: "token", label: "Token da página", placeholder: "EAAB••••", secret: true },
    ],
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    description: "Perfil e página separados em Mídias",
    icon: Linkedin,
    prepared: true,
    notice: `${LINKEDIN_CONNECTOR.statusDetail}. Fonte atual: ${LINKEDIN_CONNECTOR.currentSource}. ${LINKEDIN_CONNECTOR.nextStep} ${LINKEDIN_CONNECTOR.safeguards.join(". ")}.`,
    fields: [
      {
        key: "profile",
        label: "URL pública do perfil ou página",
        placeholder: "https://www.linkedin.com/in/…",
      },
    ],
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    description: "Resumo e IA do Sinal no WhatsApp, só com opt-in",
    icon: MessageCircle,
    prepared: true,
    notice: `${WHATSAPP_CONNECTOR.statusDetail}. Fonte atual: ${WHATSAPP_CONNECTOR.currentSource}. ${WHATSAPP_CONNECTOR.nextStep} ${WHATSAPP_CONNECTOR.safeguards.join(". ")}.`,
    fields: [
      {
        key: "number",
        label: "Número WhatsApp Business (quando aprovado na Meta)",
        placeholder: "+55 11 90000-0000",
      },
    ],
  },
  {
    id: "tiktok",
    name: "TikTok",
    description: "Vídeos, alcance e engajamento",
    icon: Music2,
    fields: [
      { key: "account", label: "Conta TikTok", placeholder: "@empresa" },
      { key: "token", label: "Token de acesso", placeholder: "••••", secret: true },
    ],
  },
  {
    id: "webhook",
    name: "Webhooks",
    description: "Receba eventos de outras ferramentas",
    icon: Webhook,
    fields: [
      { key: "url", label: "URL de destino", placeholder: "https://…" },
      { key: "secret", label: "Segredo de assinatura", placeholder: "whsec_••••", secret: true },
    ],
  },
];

type Status = { label: string; tone: Tone; sync: string };
const NOT_CONNECTED: Status = { label: "Não conectado", tone: "neutral", sync: "sem fonte real" };

function initialStatus(brandId: string, integrationId: string): Status {
  // Honestidade: nenhuma integração sem fonte real aparece conectada.
  if (integrationId === "linkedin" && brandId === LINKEDIN_CONNECTOR.brandId)
    return {
      label: LINKEDIN_CONNECTOR.statusLabel,
      tone: "warning",
      sync: "leitura real 15/12/2026",
    };
  if (integrationId === "whatsapp")
    return { label: WHATSAPP_CONNECTOR.statusLabel, tone: "warning", sync: "sem conta conectada" };
  return { label: "Não conectado", tone: "neutral", sync: "sem fonte real" };
}

function SecretInput({
  disabled,
  id,
  placeholder,
  value,
  onChange,
}: {
  disabled?: boolean;
  id: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-9 font-mono text-xs"
        autoComplete="off"
        disabled={disabled}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
        aria-label={show ? "Ocultar" : "Mostrar"}
      >
        {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </button>
    </div>
  );
}

function IntegrationRow({
  brandId,
  def,
  status,
  onStatus,
}: {
  brandId: string;
  def: IntegrationDef;
  status: Status;
  onStatus: (s: Status) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const isPersonalLinkedIn = def.id === "linkedin" && brandId === LINKEDIN_CONNECTOR.brandId;
  const isLockedLinkedIn = def.id === "linkedin" && !isPersonalLinkedIn;
  const filled =
    !isLockedLinkedIn &&
    def.fields.filter((f) => !f.secret).every((f) => (values[f.key] ?? "").trim().length > 0);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border bg-card">
      <CollapsibleTrigger className="flex w-full items-center gap-3 p-3 text-left">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <def.icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 text-sm font-medium break-words">{def.name}</span>
            <Badge variant={status.tone}>{status.label}</Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">{def.description}</p>
        </div>
        <span className="hidden text-[11px] text-muted-foreground sm:inline">
          Sinc. {status.sync}
        </span>
        <ChevronDown
          className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-3 border-t p-3">
          {def.fields.map((f) => {
            const id = `${brandId}-${def.id}-${f.key}`;
            return (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={id} className="text-xs">
                  {f.label}
                </Label>
                {f.secret ? (
                  <SecretInput
                    disabled
                    id={id}
                    placeholder="Não cole token real aqui"
                    value={values[f.key] ?? ""}
                    onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
                  />
                ) : (
                  <Input
                    id={id}
                    placeholder={f.placeholder}
                    value={values[f.key] ?? ""}
                    onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}
                    className="text-xs"
                  />
                )}
              </div>
            );
          })}
          <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            Preparado, não conectado: não cole token ou chave real neste formulário. A conexão real
            entra por OAuth ou variável segura no servidor, nunca pelo navegador.
          </p>
          {def.notice ? (
            <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
              {isLockedLinkedIn
                ? "O LinkedIn pessoal de Guilherme conecta na Micheleto Growth, não nesta empresa. Dados reais do perfil pessoal ficam na Micheleto Growth."
                : def.notice}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {status.tone !== "neutral" && !def.prepared ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  onStatus(NOT_CONNECTED);
                  toast(`${def.name}: preparo removido, já não estava conectado`);
                }}
              >
                Desconectar
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!filled}
                onClick={() =>
                  def.prepared
                    ? toast.success(
                        def.id === "whatsapp"
                          ? "WhatsApp preparado, não conectado"
                          : "LinkedIn com dados reais",
                        {
                          description:
                            def.id === "whatsapp"
                              ? "Base oficial pronta no servidor. Falta conta e número aprovados na Meta; nenhum envio acontece antes disso."
                              : "LinkedIn pessoal fica na Micheleto Growth. Leitura real registrada; API oficial ainda não autorizada.",
                        },
                      )
                    : toast(`${def.name} ainda não conectado`, {
                        description:
                          "Preparo registrado nesta sessão. Nenhuma fonte real foi testada.",
                      })
                }
              >
                {def.prepared ? "Verificar preparo" : "Testar conexão"}
              </Button>
              <Button
                size="sm"
                disabled={!filled}
                onClick={() => {
                  onStatus(
                    def.prepared
                      ? def.id === "whatsapp"
                        ? {
                            label: WHATSAPP_CONNECTOR.statusLabel,
                            tone: "warning",
                            sync: "sem conta conectada",
                          }
                        : {
                            label: LINKEDIN_CONNECTOR.statusLabel,
                            tone: "warning",
                            sync: "leitura real 15/12/2026",
                          }
                      : {
                          label: "Preparado · não conectado",
                          tone: "warning",
                          sync: "sem fonte real",
                        },
                  );
                  setOpen(false);
                  toast.success(
                    def.prepared
                      ? def.id === "whatsapp"
                        ? "WhatsApp preparado, não conectado"
                        : "LinkedIn com dados reais"
                      : `${def.name} salvo`,
                    {
                      description: def.prepared
                        ? def.id === "whatsapp"
                          ? "Preparo só nesta sessão. Conta, número e custo na Meta ainda dependem de aprovação."
                          : "Micheleto Growth, sem senha e sem API oficial ainda. Fonte atual: leitura real de 15/12/2026."
                        : "Preparo só nesta sessão. Não é conexão real e nenhum token foi salvo.",
                    },
                  );
                }}
              >
                {def.prepared ? "Salvar preparo" : "Salvar"}
              </Button>
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function IntegrationsSheet({ trigger }: { trigger: ReactNode }) {
  const { brandId } = useAppState();
  const { user } = useAuth();
  const visibleBrands = BRANDS.filter((b) => canViewBrand(user, b.id));
  const [tab, setTab] = useState(brandId);
  const [overrides, setOverrides] = useState<Record<string, Status>>({});

  return (
    <Sheet onOpenChange={(o) => o && setTab(brandId)}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Configurações de API & Integrações</SheetTitle>
          <SheetDescription>
            Gerencie as chaves, webhooks e o status das fontes de dados de cada empresa.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-4">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="flex h-auto w-full flex-wrap">
              {visibleBrands.map((b) => (
                <TabsTrigger key={b.id} value={b.id} className="flex-1">
                  {b.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="space-y-2">
            {INTEGRATIONS.map((def) => {
              const k = `${tab}:${def.id}`;
              return (
                <IntegrationRow
                  key={k}
                  brandId={tab}
                  def={def}
                  status={overrides[k] ?? initialStatus(tab, def.id)}
                  onStatus={(s) => setOverrides((o) => ({ ...o, [k]: s }))}
                />
              );
            })}
          </div>
          <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            Os painéis exibem dados de demonstração identificados até que cada integração esteja
            conectada a uma fonte real. LinkedIn já está separado em Mídias e o perfil pessoal tem
            dados reais lidos na Micheleto Growth em 15/12/2026, sem senha e sem automação de
            engajamento.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
