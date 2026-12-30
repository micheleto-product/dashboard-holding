import type { ReactNode } from "react";
import {
  BarChart3,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ONE_TOUCH_CONNECTORS } from "@/lib/bi/one-touch-connectors";
import { LinkedInConnect } from "./linkedin-connect";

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
 * Conectar contas, design sucinto: nome, informação curta, estado e
 * botão Conectar. Sem benefício, permissão longa ou texto de venda.
 * Plataforma em preparação fica com o botão desativado, sem fingir conexão.
 */
export function IntegrationsSheet({ trigger }: { trigger: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Conectar contas</SheetTitle>
          <SheetDescription className="sr-only">
            Toque em Conectar e autorize na plataforma.
          </SheetDescription>
        </SheetHeader>
        <ul className="mt-6 space-y-2">
          {ONE_TOUCH_CONNECTORS.map((connector) => {
            const Icon = ICONS[connector.id] ?? BarChart3;
            if (connector.id === "linkedin") {
              return (
                <li key={connector.id}>
                  <LinkedInConnect />
                </li>
              );
            }
            return (
              <li
                key={connector.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-card p-3"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{connector.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {connector.info}
                  </span>
                </span>
                <Badge variant="warning">Em preparação</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  disabled
                  aria-label={`Conectar ${connector.name}`}
                >
                  Conectar
                </Button>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
