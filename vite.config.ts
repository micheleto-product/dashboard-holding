// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// GitHub Pages is opt-in so the Lovable build keeps its default root path and
// Nitro/Cloudflare target. The Pages workflow sets GITHUB_PAGES=true.
const isGitHubPages = process.env["GITHUB_PAGES"] === "true";
const pagesBase = "/dashboard-holding/";

export default defineConfig({
  ...(isGitHubPages ? { vite: { base: pagesBase }, nitro: false as const } : {}),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    ...(isGitHubPages
      ? {
          router: { basepath: "/dashboard-holding" },
          spa: {
            enabled: true,
            prerender: {
              enabled: true,
              outputPath: "/index",
              crawlLinks: false,
            },
          },
        }
      : {}),
  },
});
