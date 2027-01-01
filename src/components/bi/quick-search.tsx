import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  canManageAccounts,
  canUseAssistant,
  canUseReports,
  canViewSection,
  hasFullAccess,
} from "@/lib/bi/auth";
import { BRANDS, getBrand } from "@/lib/bi/brands";
import { navigationGroups, type NavigationItem } from "@/lib/bi/navigation";
import {
  addRecentScreen,
  parseRecentScreens,
  quickSearch,
  recentScreenResults,
} from "@/lib/bi/quick-search";

const RECENT_KEY = "sinal:recent-screens";
import { useAppState } from "./app-state";
import { useAuth } from "./auth-state";

/** Busca rápida de telas: botão no topo ou Ctrl/Cmd+K, sem acento. */
export function QuickSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    typeof window === "undefined" ? [] : parseRecentScreens(window.localStorage.getItem(RECENT_KEY)),
  );
  const { brandId } = useAppState();
  const { user } = useAuth();
  const brand = getBrand(brandId) ?? BRANDS[0]!;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Mesmas permissões da barra lateral: a busca nunca mostra tela proibida.
  const groups = useMemo(
    () =>
      navigationGroups(brand.name)
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            if (item.target.kind === "accounts") return true;
            if (item.target.kind === "assistant") return canUseAssistant(user);
            if (item.target.kind === "growth" && item.target.view === "relatorios")
              return canUseReports(user);
            if (item.target.kind === "growth" && item.target.view === "importar")
              return canManageAccounts(user);
            if (hasFullAccess(user)) return true;
            return item.target.kind === "brand-section"
              ? canViewSection(user, item.target.section)
              : false;
          }),
        }))
        .filter((group) => group.items.length > 0),
    [brand.name, user],
  );

  const results = quickSearch(groups, query);
  const recents = query.trim() ? [] : recentScreenResults(groups, recentIds);
  const recentIdSet = new Set(recents.map((result) => result.item.id));
  const rest = query.trim() ? results : results.filter((result) => !recentIdSet.has(result.item.id));

  const renderLink = (item: NavigationItem) => {
    const Icon = item.icon;
    const className =
      "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";
    const content = (
      <>
        <Icon className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{item.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {item.description}
          </span>
        </span>
      </>
    );
    const close = () => {
      const next = addRecentScreen(recentIds, item.id);
      setRecentIds(next);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Aparelho sem armazenamento: a busca segue funcionando sem recentes.
      }
      setOpen(false);
      setQuery("");
    };
    switch (item.target.kind) {
      case "home":
        return (
          <Link to="/" className={className} onClick={close}>
            {content}
          </Link>
        );
      case "assistant":
        return (
          <Link to="/assistente" className={className} onClick={close}>
            {content}
          </Link>
        );
      case "accounts":
        return (
          <Link to="/contas" className={className} onClick={close}>
            {content}
          </Link>
        );
      case "growth":
        return (
          <Link
            to="/growth/$view"
            params={{ view: item.target.view }}
            className={className}
            onClick={close}
          >
            {content}
          </Link>
        );
      case "brand-section":
        return (
          <Link
            to="/marca/$brandId/$section"
            params={{ brandId: brand.id, section: item.target.section }}
            className={className}
            onClick={close}
          >
            {content}
          </Link>
        );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="bg-card px-2 sm:px-3"
          aria-label="Buscar tela do Sinal"
        >
          <Search className="text-primary" />
          <span className="hidden lg:inline">Buscar tela</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Buscar tela</DialogTitle>
          <DialogDescription>
            Digite o nome da tela, com ou sem acento. Ex.: relatórios, Instagram,
            experimentos.
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar tela do Sinal"
          aria-label="Buscar tela do Sinal"
          className="min-h-11"
        />
        {results.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhuma tela com esse nome. Tente outra palavra.
          </p>
        ) : (
          <>
            {recents.length > 0 && (
              <>
                <p className="px-3 pt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Recentes neste aparelho
                </p>
                <ul className="grid gap-1" aria-label="Telas recentes">
                  {recents.map(({ groupLabel, item }) => (
                    <li key={item.id}>
                      {renderLink(item)}
                      <span className="sr-only">{groupLabel}</span>
                    </li>
                  ))}
                </ul>
                <p className="px-3 pt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Todas as telas
                </p>
              </>
            )}
            <ul className="grid gap-1" aria-label="Telas encontradas">
              {rest.map(({ groupLabel, item }) => (
                <li key={item.id}>
                  {renderLink(item)}
                  <span className="sr-only">{groupLabel}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
