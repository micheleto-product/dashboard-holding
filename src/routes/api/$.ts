import { createFileRoute } from "@tanstack/react-router";

// API do Sinal na mesma origem do front (Vercel Hobby, gratuito):
// /api/health, /api/auth/login, /api/accounts, /api/metrics/linkedin,
// /api/auth/linkedin/callback, /api/cron/linkedin.
// A lógica vive em backend/ e só roda no servidor; segredos vêm das
// variáveis de ambiente da Vercel, nunca do repositório ou do chat.
async function handle(request: Request) {
  // @ts-expect-error módulo .mjs do back-end sem tipos TS
  const { handleFetch } = await import("../../../backend/src/fetch-adapter.mjs");
  return handleFetch(request);
}

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
      PATCH: ({ request }) => handle(request),
      DELETE: ({ request }) => handle(request),
      OPTIONS: ({ request }) => handle(request),
    },
  },
});
