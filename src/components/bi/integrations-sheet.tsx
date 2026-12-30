import type { ReactNode } from "react";
import {
  BarChart3,
  Facebook,
  Linkedin,
  MessageCircle,
  Music2,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ONE_TOUCH_CONNECTORS } from "@/lib/bi/one-touch-connectors";
import { LinkedInConnect } from "./linkedin-connect";

const ICONS: Record<string, LucideIcon> = {
  linkedin: Linkedin,
  meta: Facebook,
  google: BarChart3,
  tiktok: Music2,
  whatsapp: MessageCircle,
};

/**
 * Conectar contas em um toque.
 *
 * Nenhum campo técnico aqui: nada de token, chave ou senha. Cada canal tem
 * uma ação clara, Conectar, que abre a tela oficial do canal para a pessoa
 * entrar na própria conta e autorizar. Canal ainda sem liberação da
 * plataforma aparece em preparação, nunca como conectado.
 */
export function IntegrationsSheet({ trigger }: { trigger: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Conectar contas</SheetTitle>
          <SheetDescription>
            Um toque por canal: você entra na sua conta, autoriza na tela oficial e volta já
            conectado. Sem senha compartilhada e sem configuração técnica.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-3">
          {ONE_TOUCH_CONNECTORS.map((connector) => {
            const Icon = ICONS[connector.id] ?? BarChart3;
            if (connector.id === "linkedin") {
              return <LinkedInConnect key={connector.id} />;
            }
            return (
              <div key={connector.id} className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Icon className="size-4" />
                  </span>
                  <span className="text-sm font-medium">{connector.name}</span>
                  <Badge variant="warning">Em preparação</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{connector.benefit}</p>
                <p className="text-xs text-muted-foreground">{connector.permission}</p>
                <p className="text-xs font-medium">{connector.preparedNote}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    toast(`${connector.name} ainda em preparação`, {
                      description:
                        "Quando a plataforma liberar, este botão abre a tela oficial para você entrar e autorizar. Nenhum dado é lido antes disso.",
                    })
                  }
                >
                  Conectar {connector.name}
                </Button>
              </div>
            );
          })}
          <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            Enquanto uma conta não estiver conectada, ela fica sem número no Sinal. Demonstração
            continua identificada como demonstração e nunca vira resultado real.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
