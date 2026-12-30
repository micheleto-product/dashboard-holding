import { Link, useRouterState } from "@tanstack/react-router";
import { Check, Download, Home, Menu, Network, Sparkles } from "lucide-react";

import { useSidebar } from "@/components/ui/sidebar";
import { canUseAssistant, hasFullAccess } from "@/lib/bi/auth";
import { cn } from "@/lib/utils";
import { useAuth } from "./auth-state";
import { InstallInstructionsDialog, useInstallApp } from "./install-app";

/**
 * Navegação inferior do celular, com o Baixar app em destaque no centro.
 *
 * O Baixar app instala o PWA do próprio Sinal (ver install-app.tsx);
 * já instalado, o item vira "Instalado" e não pede de novo.
 * Alvos de toque de 56px de altura, rótulos que truncam sem estourar a
 * largura e respiro para a área segura do aparelho.
 */

const itemClass =
  "flex min-h-14 min-w-12 flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] leading-none font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export function MobileBottomNav() {
  const rawPathname = useRouterState({ select: (s) => s.location.pathname });
  const basepath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const pathname =
    basepath && rawPathname.startsWith(basepath)
      ? rawPathname.slice(basepath.length) || "/"
      : rawPathname;
  const { toggleSidebar } = useSidebar();
  const { user } = useAuth();
  const { canInstall, installed, platform, instructionsOpen, setInstructionsOpen, baixarApp } =
    useInstallApp();

  return (
    <>
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(7_24_46/18%)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex w-full max-w-xl items-stretch">
          <Link
            to="/"
            aria-label="Início, Resumo Executivo"
            aria-current={pathname === "/" ? "page" : undefined}
            className={cn(itemClass, pathname === "/" && "text-primary")}
          >
            <Home className="size-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Início</span>
          </Link>

          {hasFullAccess(user) && (
            <Link
              to="/growth/$view"
              params={{ view: "canais" }}
              aria-label="Growth por canal"
              aria-current={pathname === "/growth/canais" ? "page" : undefined}
              className={cn(itemClass, pathname === "/growth/canais" && "text-primary")}
            >
              <Network className="size-5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">Canais</span>
            </Link>
          )}

          <button
            type="button"
            onClick={baixarApp}
            aria-label={installed ? "Sinal já instalado neste aparelho" : "Baixar app do Sinal"}
            aria-haspopup={installed || !canInstall ? "dialog" : undefined}
            data-install-state={installed ? "installed" : canInstall ? "prompt" : "instructions"}
            className="flex min-h-14 min-w-16 flex-[1.25] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] leading-none font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full shadow-sm",
                installed ? "bg-success-soft text-success" : "bg-brand-gradient text-[#07182e]",
              )}
            >
              {installed ? (
                <Check className="size-5" aria-hidden="true" />
              ) : (
                <Download className="size-5" aria-hidden="true" />
              )}
            </span>
            <span className="max-w-full truncate">{installed ? "Instalado" : "Baixar app"}</span>
          </button>

          {canUseAssistant(user) && (
            <Link
              to="/assistente"
              aria-label="Assistente IA Executivo"
              aria-current={pathname === "/assistente" ? "page" : undefined}
              className={cn(itemClass, pathname === "/assistente" && "text-primary")}
            >
              <Sparkles className="size-5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">Assistente</span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Abrir menu completo"
            className={itemClass}
          >
            <Menu className="size-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Menu</span>
          </button>
        </div>
      </nav>

      <InstallInstructionsDialog
        installed={installed}
        platform={platform}
        open={instructionsOpen}
        onOpenChange={setInstructionsOpen}
      />
    </>
  );
}
