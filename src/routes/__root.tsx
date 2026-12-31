import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { AppSidebar } from "@/components/bi/app-sidebar";
import { MobileBottomNav } from "@/components/bi/mobile-bottom-nav";
import { AppHeader } from "@/components/bi/app-header";
import { AppStateProvider, THEME_SCRIPT } from "@/components/bi/app-state";
import { GrowthProvider } from "@/components/bi/growth-state";
import { AuthProvider } from "@/components/bi/auth-state";
import { registerServiceWorker } from "@/lib/bi/pwa";
import { SinalMark } from "@/components/bi/sinal-logo";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <SinalMark className="mx-auto mb-5 size-16 rounded-2xl" label="Sinal" />
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <SinalMark className="mx-auto mb-5 size-16 rounded-2xl" label="Sinal" />
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo deu errado do nosso lado. Tente recarregar ou volte ao início.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar de novo
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Sinal em produção aberta: identidade própria em todas as superfícies.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#07182E" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Sinal" },
      { title: "Sinal · Growth Intelligence" },
      {
        name: "description",
        content:
          "Sinal, produto da Micheleto Company em produção aberta: leitura de Growth dos canais de marketing, conta zerada até conectar canais, ausência de dado sem zero fingido.",
      },
      { property: "og:title", content: "Sinal · Growth Intelligence" },
      {
        property: "og:description",
        content:
          "Sinal, produto da Micheleto Company em produção aberta: leitura de Growth dos canais de marketing, conta zerada até conectar canais, ausência de dado sem zero fingido.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Sinal" },
      { property: "og:locale", content: "pt_BR" },
      { property: "og:url", content: "https://sinal-tawny.vercel.app/" },
      { property: "og:image", content: "https://sinal-tawny.vercel.app/og-image.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "Logo do Sinal: barras de sinal ascendentes com linha de decisão e nó no pico",
      },
      { name: "twitter:title", content: "Sinal · Growth Intelligence" },
      { name: "twitter:image", content: "https://sinal-tawny.vercel.app/og-image.png" },
      {
        name: "twitter:image:alt",
        content: "Logo do Sinal: barras de sinal ascendentes com linha de decisão e nó no pico",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "msapplication-TileColor", content: "#07182E" },
      { name: "msapplication-TileImage", content: "icon-192.png" },
    ],
    links: [
      { rel: "canonical", href: "https://sinal-tawny.vercel.app/" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: `${import.meta.env.BASE_URL}icon.svg`, type: "image/svg+xml" },
      {
        rel: "icon",
        href: `${import.meta.env.BASE_URL}icon-192.png`,
        type: "image/png",
        sizes: "192x192",
      },
      {
        rel: "icon",
        href: `${import.meta.env.BASE_URL}icon-512.png`,
        type: "image/png",
        sizes: "512x512",
      },
      { rel: "alternate icon", href: `${import.meta.env.BASE_URL}favicon.ico`, sizes: "any" },
      {
        rel: "apple-touch-icon",
        href: `${import.meta.env.BASE_URL}apple-touch-icon.png`,
        sizes: "180x180",
      },
      { rel: "mask-icon", href: `${import.meta.env.BASE_URL}icon.svg`, color: "#1D6FE0" },
      {
        rel: "apple-touch-startup-image",
        href: `${import.meta.env.BASE_URL}splash-750x1334.png`,
        media:
          "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: `${import.meta.env.BASE_URL}splash-1170x2532.png`,
        media:
          "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: `${import.meta.env.BASE_URL}splash-1290x2796.png`,
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        rel: "apple-touch-startup-image",
        href: `${import.meta.env.BASE_URL}splash-1536x2048.png`,
        media:
          "(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)",
      },
      { rel: "manifest", href: `${import.meta.env.BASE_URL}manifest.webmanifest` },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  name: "Micheleto Company",
                  url: "https://sinal-tawny.vercel.app/",
                  logo: "https://sinal-tawny.vercel.app/icon-512.png",
                },
                {
                  "@type": "WebSite",
                  name: "Sinal",
                  inLanguage: "pt-BR",
                  url: "https://sinal-tawny.vercel.app/",
                  publisher: { "@type": "Organization", name: "Micheleto Company" },
                },
                {
                  "@type": "SoftwareApplication",
                  name: "Sinal",
                  applicationCategory: "BusinessApplication",
                  operatingSystem: "Web",
                  inLanguage: "pt-BR",
                  url: "https://sinal-tawny.vercel.app/",
                  description:
                    "Leitura de Growth dos canais de marketing, em produção aberta, conta zerada até conectar canais, ausência de dado sem zero fingido.",
                },
              ],
            }),
          }}
        />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    registerServiceWorker();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AppStateProvider>
        <AuthProvider>
          <GrowthProvider>
            <TooltipProvider delayDuration={200}>
              <SidebarProvider>
                <div className="flex min-h-screen w-full">
                  <AppSidebar />
                  <SidebarInset className="min-w-0">
                    <AppHeader />
                    <main className="bg-glow min-w-0 flex-1 overflow-x-clip pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
                      {/* Required: nested routes render here. */}
                      <Outlet />
                    </main>
                  </SidebarInset>
                </div>
                <MobileBottomNav />
              </SidebarProvider>
            </TooltipProvider>
            <Toaster position="bottom-right" />
          </GrowthProvider>
        </AuthProvider>
      </AppStateProvider>
    </QueryClientProvider>
  );
}
