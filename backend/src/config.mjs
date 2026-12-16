import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseCorporateUsers } from "./users.mjs";

/** Carrega .env local (sem dependências). Variáveis reais do ambiente vencem. */
export function loadDotEnv(dir = process.cwd()) {
  const path = join(dir, ".env");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m || line.trim().startsWith("#")) continue;
    const value = m[2].replace(/^["']|["']$/g, "");
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}

const int = (v, fallback) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function loadConfig(env = process.env) {
  // Na Vercel (Hobby, gratuito) front e API vivem na mesma origem HTTPS:
  // https://sinal-tawny.vercel.app e API em /api/*. Sem segredo no código:
  // só o domínio público de produção entra como padrão.
  const onVercel = env.VERCEL === "1" || Boolean(env.VERCEL_URL);
  const productionHost = env.VERCEL_PROJECT_PRODUCTION_URL || (onVercel ? "sinal-tawny.vercel.app" : "");
  const productionOrigin = productionHost ? `https://${productionHost}` : "";
  const config = {
    port: int(env.PORT, 8787),
    onVercel,
    frontendOrigin: env.FRONTEND_ORIGIN || productionOrigin || "https://micheleto-product.github.io",
    frontendRedirectUrl:
      env.FRONTEND_REDIRECT_URL ||
      (productionOrigin ? `${productionOrigin}/` : "https://micheleto-product.github.io/dashboard-holding/"),
    linkedin: {
      clientId: env.LINKEDIN_CLIENT_ID || "",
      clientSecret: env.LINKEDIN_CLIENT_SECRET || "",
      redirectUri:
        env.LINKEDIN_REDIRECT_URI ||
        (productionOrigin ? `${productionOrigin}/api/auth/linkedin/callback` : ""),
      scopes: (env.LINKEDIN_SCOPES || "openid profile email").trim(),
      apiVersion: env.LINKEDIN_API_VERSION || "202512",
      organizationId: env.LINKEDIN_ORGANIZATION_ID || "",
    },
    tokenEncryptionKey: env.TOKEN_ENCRYPTION_KEY || "",
    adminApiKey: env.ADMIN_API_KEY || "",
    // Chaves de leitura por empresa: "chave:empresa1,empresa2;outra:empresa3"
    // Admin usa ADMIN_API_KEY e enxerga todas. Segredos só via ambiente.
    viewerKeys: parseViewerKeys(env.VIEWER_API_KEYS || ""),
    syncIntervalMinutes: int(env.SYNC_INTERVAL_MINUTES, 15),
    // Serverless: só /tmp é gravável e é efêmero por instância. Contas do
    // dono via CORPORATE_USERS_JSON persistem; o resto é cache de apresentação
    // até ligar um banco gratuito. Nunca fingir persistência que não existe.
    dataDir: env.DATA_DIR || (onVercel ? "/tmp/sinal-data" : "./data"),
    trustProxy: env.TRUST_PROXY === "true" || onVercel,
    cronSecret: env.CRON_SECRET || "",
    sessionSecret: env.SESSION_SECRET || "",
    corporateUsers: parseCorporateUsers(env.CORPORATE_USERS_JSON || ""),
  };
  config.missingForOAuth = [
    ["LINKEDIN_CLIENT_ID", config.linkedin.clientId],
    ["LINKEDIN_CLIENT_SECRET", config.linkedin.clientSecret],
    ["LINKEDIN_REDIRECT_URI", config.linkedin.redirectUri],
    ["TOKEN_ENCRYPTION_KEY", config.tokenEncryptionKey],
    ["ADMIN_API_KEY", config.adminApiKey],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  return config;
}

export function parseViewerKeys(raw) {
  return raw
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf(":");
      if (idx < 1) return null;
      return {
        key: part.slice(0, idx),
        brands: part
          .slice(idx + 1)
          .split(",")
          .map((b) => b.trim())
          .filter(Boolean),
      };
    })
    .filter(Boolean);
}

export const KNOWN_BRANDS = [
  "sinal",
  "consullex",
  "abrigo",
  "binah",
  "nexo",
  "micheleto-growth",
];
