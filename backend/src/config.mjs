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

/** Segredo curto não configura nada: fail-closed em vez de sessão forjável. */
const strongSecret = (v) => (typeof v === "string" && v.length >= 32 ? v : "");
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
    // WhatsApp Business Platform oficial (Meta Cloud API). Sem conta/número
    // aprovados por Guilherme e sem estas variáveis, nada conecta nem envia.
    // Nunca o WhatsApp pessoal. Auto-resposta desligada até aprovação de custo.
    whatsapp: {
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || "",
      businessAccountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
      accessToken: env.WHATSAPP_ACCESS_TOKEN || "",
      verifyToken: env.WHATSAPP_VERIFY_TOKEN || "",
      appSecret: env.WHATSAPP_APP_SECRET || "",
      apiVersion: env.WHATSAPP_API_VERSION || "v21.0",
      autoReply: env.WHATSAPP_AUTO_REPLY === "true",
    },
    // Google gratuito em um OAuth: Analytics 4, Search Console e YouTube.
    // Google Ads exige ainda o token de desenvolvedor aprovado (grátis,
    // mas com aprovação do Google); sem ele o Ads fica aguardando token.
    google: {
      clientId: env.GOOGLE_CLIENT_ID || "",
      clientSecret: env.GOOGLE_CLIENT_SECRET || "",
      redirectUri:
        env.GOOGLE_REDIRECT_URI ||
        (productionOrigin ? `${productionOrigin}/api/auth/google/callback` : ""),
      adsDeveloperToken: env.GOOGLE_ADS_DEVELOPER_TOKEN || "",
      adsApiVersion: env.GOOGLE_ADS_API_VERSION || "v18",
    },
    // Meta gratuita em um login: Instagram, Facebook e Meta Ads somente
    // leitura. Permissões além do básico podem pedir revisão do app.
    meta: {
      appId: (env.META_APP_ID || "").trim(),
      appSecret: (env.META_APP_SECRET || "").trim(),
      // App novo (Instagram + Página) usa Facebook Login for Business:
      // as permissões vivem numa configuração do painel Meta e o diálogo
      // recebe config_id em vez de scope. Sem esta variável, o fluxo
      // clássico por scope continua valendo para app antigo compatível.
      loginConfigId:
        (env.META_LOGIN_CONFIG_ID ||
          env.META_LOGIN_CONFING_ID ||
          env.META_LOGING_CONFIG_ID ||
          "").trim(),
      redirectUri:
        env.META_REDIRECT_URI ||
        (productionOrigin ? `${productionOrigin}/api/auth/meta/callback` : ""),
      apiVersion: env.META_API_VERSION || "v21.0",
    },
    // TikTok gratuito em um toque: Login Kit v2 somente leitura (perfil,
    // estatísticas e lista de vídeos). Revisão do app pode ser pedida
    // para valer para outras pessoas.
    tiktok: {
      clientKey: env.TIKTOK_CLIENT_KEY || "",
      clientSecret: env.TIKTOK_CLIENT_SECRET || "",
      redirectUri:
        env.TIKTOK_REDIRECT_URI ||
        (productionOrigin ? `${productionOrigin}/api/auth/tiktok/callback` : ""),
    },
    tokenEncryptionKey: env.TOKEN_ENCRYPTION_KEY || "",
    adminApiKey: strongSecret(env.ADMIN_API_KEY),
    // Chaves de leitura por empresa: "chave:empresa1,empresa2;outra:empresa3"
    // Admin usa ADMIN_API_KEY e enxerga todas. Segredos só via ambiente.
    viewerKeys: parseViewerKeys(env.VIEWER_API_KEYS || ""),
    syncIntervalMinutes: int(env.SYNC_INTERVAL_MINUTES, 15),
    // Serverless: só /tmp é gravável e é efêmero por instância. Contas do
    // dono via CORPORATE_USERS_JSON persistem; o resto é cache de apresentação
    // até ligar um banco gratuito. Nunca fingir persistência que não existe.
    dataDir: env.DATA_DIR || (onVercel ? "/tmp/sinal-data" : "./data"),
    trustProxy: env.TRUST_PROXY === "true" || onVercel,
    cronSecret: strongSecret(env.CRON_SECRET),
    sessionSecret: strongSecret(env.SESSION_SECRET),
    corporateUsers: parseCorporateUsers(env.CORPORATE_USERS_JSON || ""),
    kv: (() => {
      const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || "";
      const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || "";
      // Token do KV nunca trafega em http claro (localhost de teste é exceção).
      const safe = /^https:\/\//.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(url);
      return safe && token ? { url, token } : { url: "", token: "" };
    })(),
    // Persistência derivada só da presença real do KV, nunca de rótulo manual.
    persistence:
      (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL) &&
      (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN) &&
      (/^https:\/\//.test(env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || "") ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || ""))
        ? "kv-permanent"
        : onVercel
          ? "serverless-ephemeral"
          : "local-file",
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
  config.missingForGoogle = [
    ["GOOGLE_CLIENT_ID", config.google.clientId],
    ["GOOGLE_CLIENT_SECRET", config.google.clientSecret],
    ["GOOGLE_REDIRECT_URI", config.google.redirectUri],
    ["TOKEN_ENCRYPTION_KEY", config.tokenEncryptionKey],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  config.missingForMeta = [
    ["META_APP_ID", config.meta.appId],
    ["META_APP_SECRET", config.meta.appSecret],
    ["META_REDIRECT_URI", config.meta.redirectUri],
    ["TOKEN_ENCRYPTION_KEY", config.tokenEncryptionKey],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  config.missingForTikTok = [
    ["TIKTOK_CLIENT_KEY", config.tiktok.clientKey],
    ["TIKTOK_CLIENT_SECRET", config.tiktok.clientSecret],
    ["TIKTOK_REDIRECT_URI", config.tiktok.redirectUri],
    ["TOKEN_ENCRYPTION_KEY", config.tokenEncryptionKey],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  config.missingForWhatsApp = [
    ["WHATSAPP_PHONE_NUMBER_ID", config.whatsapp.phoneNumberId],
    ["WHATSAPP_ACCESS_TOKEN", config.whatsapp.accessToken],
    // Verify token curto não verifica webhook: mesmo piso de segredo.
    ["WHATSAPP_VERIFY_TOKEN", config.whatsapp.verifyToken.length >= 16 ? config.whatsapp.verifyToken : ""],
    ["WHATSAPP_APP_SECRET", config.whatsapp.appSecret],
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
      // Chave de leitura fraca não configura acesso: mesmo piso dos segredos.
      if (idx < 32) return null;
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
