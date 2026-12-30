import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BRANDS, getBrand, HOLDING_NAME } from "@/lib/bi/brands";
import { DEFAULT_BRAND_SECTION, navigationGroups, type NavigationItem } from "@/lib/bi/navigation";
import { useAppState } from "./app-state";
import { cn } from "@/lib/utils";
import { useAuth } from "./auth-state";
import { SinalMark } from "./sinal-logo";
import {
  canManageAccounts,
  canUseAssistant,
  canUseReports,
  canViewBrand,
  canViewSection,
  hasFullAccess,
  permissionLabel,
} from "@/lib/bi/auth";

export function BrandMark({
  initials,
  brandId,
  className,
}: {
  initials: string;
  brandId?: string;
  className?: string;
}) {
  // O Sinal usa a logo própria; as demais empresas seguem com iniciais,
  // porque são marcas da holding dentro do produto, não a logo do app.
  if (brandId === "sinal") {
    return <SinalMark className={cn("size-7 rounded-md", className)} label="Sinal" />;
  }
  return (
    <span
      className={cn(
        "bg-brand-gradient flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-[#07182e]",
        className,
      )}
    >
      {initials}
    </span>
  );
}

function useCurrentBrandSection() {
  const rawPathname = useRouterState({ select: (s) => s.location.pathname });
  const basepath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const pathname =
    basepath && rawPathname.startsWith(basepath)
      ? rawPathname.slice(basepath.length) || "/"
      : rawPathname;
  const m = pathname.match(/^\/marca\/([^/]+)\/([^/]+)/);
  return { pathname, brandId: m?.[1], sectionId: m?.[2] };
}

function BrandSwitcher() {
  const { brandId, setBrandId } = useAppState();
  const { sectionId } = useCurrentBrandSection();
  const navigate = useNavigate();
  const { state } = useSidebar();
  const brand = getBrand(brandId) ?? BRANDS[0]!;

  const { user } = useAuth();
  const visibleBrands = BRANDS.filter((b) => canViewBrand(user, b.id));
  const select = (id: string) => {
    setBrandId(id);
    navigate({
      to: "/marca/$brandId/$section",
      params: { brandId: id, section: sectionId ?? DEFAULT_BRAND_SECTION },
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          className="border bg-sidebar-accent/40 data-[state=open]:bg-sidebar-accent"
          tooltip={brand.name}
        >
          <BrandMark initials={brand.initials} brandId={brand.id} />
          {state === "expanded" && (
            <>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">{brand.name}</span>
                <span className="truncate text-[11px] text-muted-foreground">{brand.segment}</span>
              </div>
              <ChevronsUpDown className="size-4 text-muted-foreground" />
            </>
          )}
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="eyebrow">Empresas da {HOLDING_NAME}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {visibleBrands.map((b) => (
          <DropdownMenuItem key={b.id} onSelect={() => select(b.id)} className="gap-2.5">
            <BrandMark initials={b.initials} brandId={b.id} className="size-6 text-[10px]" />
            <div className="grid flex-1 leading-tight">
              <span className="text-sm">{b.name}</span>
              <span className="text-[11px] text-muted-foreground">{b.segment}</span>
            </div>
            {b.id === brand.id && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppSidebar() {
  const { brandId } = useAppState();
  const { pathname, brandId: routeBrand, sectionId } = useCurrentBrandSection();
  const brand = getBrand(routeBrand ?? brandId) ?? BRANDS[0]!;
  const { user } = useAuth();
  // Gestor/coordenador de canal: só o canal dele, em todas as empresas.
  const groups = navigationGroups(brand.name)
    .map((g) => ({
      ...g,
      items: g.items.filter((item) => {
        if (item.target.kind === "accounts") return true; // todos cuidam da própria senha/MFA; gestão segue restrita na tela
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
    .filter((g) => g.items.length > 0);

  const isActive = (item: NavigationItem) => {
    switch (item.target.kind) {
      case "home":
        return pathname === "/";
      case "assistant":
        return pathname === "/assistente";
      case "accounts":
        return pathname === "/contas";
      case "growth":
        return pathname === `/growth/${item.target.view}`;
      case "brand-section":
        return routeBrand === brand.id && sectionId === item.target.section;
    }
  };

  const renderLink = (item: NavigationItem) => {
    const Icon = item.icon;
    const content = (
      <>
        <Icon />
        <span>{item.title}</span>
      </>
    );

    switch (item.target.kind) {
      case "home":
        return <Link to="/">{content}</Link>;
      case "assistant":
        return <Link to="/assistente">{content}</Link>;
      case "accounts":
        return <Link to="/contas">{content}</Link>;
      case "growth":
        return (
          <Link to="/growth/$view" params={{ view: item.target.view }}>
            {content}
          </Link>
        );
      case "brand-section":
        return (
          <Link
            to="/marca/$brandId/$section"
            params={{ brandId: brand.id, section: item.target.section }}
          >
            {content}
          </Link>
        );
    }
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-3 p-3">
        <div className="flex items-center gap-2.5 px-1 pt-1">
          <SinalMark className="size-9 rounded-[9px]" label="Sinal" />
          <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
            <span className="font-display text-base font-bold tracking-tight">Sinal</span>
            <span className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Growth Intelligence
            </span>
          </div>
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <BrandSwitcher />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.id}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(item)}
                      tooltip={`${item.title} · ${item.description}`}
                    >
                      {renderLink(item)}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-3">
        <div className="flex items-center gap-2.5 rounded-md px-1 py-1">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
            {(user?.name ?? "Sinal").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
          </span>
          <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-xs font-medium">{user?.name ?? "Sinal"}</span>
            <span className="text-[11px] text-muted-foreground">
              {user ? `${user.roleLabel} · ${permissionLabel(user)}` : "Sem sessão"}
            </span>
          </div>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
