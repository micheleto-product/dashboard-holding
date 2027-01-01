import { Link, useRouterState } from "@tanstack/react-router";
import { Check, Link2, Moon, PlugZap, Sun } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { getBrand } from "@/lib/bi/brands";
import { SinalMark } from "./sinal-logo";
import { getSection } from "@/lib/bi/sections.meta";
import { PeriodFilter } from "./period-filter";
import { IntegrationsSheet } from "./integrations-sheet";
import { QuickSearch } from "./quick-search";
import { useAppState } from "./app-state";
import { UserMenu, useAuth } from "./auth-state";
import { canEditData } from "@/lib/bi/auth";
import { buildViewUrl } from "@/lib/bi/view-link";

function useCrumbs(): { label: string; to?: "/" }[] {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/") return [{ label: "Sinal" }, { label: "Resumo Executivo" }];
  if (pathname === "/contas")
    return [{ label: "Sinal", to: "/" }, { label: "Contas e permissões" }];
  if (pathname === "/assistente")
    return [{ label: "Sinal", to: "/" }, { label: "Assistente IA Executivo" }];
  const m = pathname.match(/^\/marca\/([^/]+)\/([^/]+)/);
  if (m) {
    return [
      { label: "Sinal", to: "/" },
      { label: getBrand(m[1]!)?.name ?? "Marca" },
      { label: getSection(m[2]!)?.title ?? "" },
    ];
  }
  return [{ label: "Sinal", to: "/" }];
}

/** Copia o link desta visão (empresa e período) para abrir no mesmo recorte. */
function CopyViewLinkButton() {
  const { period, brandId } = useAppState();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    const url = buildViewUrl(window.location.href, { brandId, period });
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      area.remove();
    }
    setState(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2500);
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="bg-card px-2 sm:px-3"
      onClick={copy}
      aria-label="Copiar link desta visão, com empresa e período"
      title="Copiar link desta visão (empresa e período). O link não carrega dado nem senha; quem abrir precisa estar logado."
    >
      {state === "copied" ? <Check className="text-primary" /> : <Link2 className="text-primary" />}
      <span className="hidden lg:inline" aria-live="polite">
        {state === "copied" ? "Link copiado" : state === "failed" ? "Não consegui copiar" : "Copiar link"}
      </span>
    </Button>
  );
}

export function AppHeader() {
  const crumbs = useCrumbs();
  const { theme, toggleTheme } = useAppState();
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-md sm:gap-3 sm:px-4">
      <SidebarTrigger className="-ml-1" />
      <Link to="/" aria-label="Sinal, voltar ao início" className="shrink-0">
        <SinalMark className="size-8 rounded-lg" />
      </Link>
      <Separator orientation="vertical" className="hidden h-5 sm:block" />
      <nav aria-label="Navegação" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => (
          <Fragment key={i}>
            {i > 0 && <span className="text-muted-foreground/50">/</span>}
            {c.to ? (
              <Link
                to={c.to}
                className="truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {c.label}
              </Link>
            ) : (
              <span
                className={
                  i === crumbs.length - 1
                    ? "truncate font-medium"
                    : "truncate text-muted-foreground"
                }
              >
                {c.label}
              </span>
            )}
          </Fragment>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        <QuickSearch />
        <CopyViewLinkButton />
        <PeriodFilter />
        {canEditData(user) && (
          <IntegrationsSheet
            trigger={
              <Button
                variant="outline"
                size="sm"
                className="bg-card px-2 sm:px-3"
                aria-label="Conectar contas"
              >
                <PlugZap className="text-primary" />
                <span className="hidden lg:inline">Conectar contas</span>
                <span className="hidden sm:inline lg:hidden">Conectar</span>
              </Button>
            }
          />
        )}
        <UserMenu />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </div>
    </header>
  );
}
