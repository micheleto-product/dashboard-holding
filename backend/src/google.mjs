/**
 * Conexões oficiais e gratuitas do Google: Analytics 4, Search Console e
 * YouTube em um único OAuth (somente leitura). Google Ads entra no mesmo
 * OAuth só quando há token de desenvolvedor aprovado configurado no
 * servidor, porque a API do Ads exige esse token além do OAuth.
 *
 * Leitura frequente, não tempo real instantâneo: cada leitura guarda fonte
 * e hora. Ausência de dado é null (Sem dado), nunca zero inventado.
 * Senha, token e segredo do cliente nunca são pedidos: só a tela oficial
 * do Google, e os tokens ficam criptografados no servidor.
 */

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

export function googleScopes(config) {
  const scopes = [...GOOGLE_SCOPES];
  // Escopo do Ads só com token de desenvolvedor: pedir sem ele gera
  // consentimento inútil e verificação sensível à toa.
  if (config.google?.adsDeveloperToken) scopes.push("https://www.googleapis.com/auth/adwords");
  return scopes.join(" ");
}

export function buildGoogleAuthorizeUrl(config, state) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    state,
    scope: googleScopes(config),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function requestJson(fetchImpl, url, options = {}) {
  const res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  if (text.length > 2_000_000) throw new Error("google_response_too_large");
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok) {
    const err = new Error(`Google respondeu ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

const form = (obj) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(obj),
});

export async function exchangeGoogleCode(config, code, fetchImpl = fetch) {
  return requestJson(fetchImpl, "https://oauth2.googleapis.com/token", form({
    grant_type: "authorization_code",
    code,
    client_id: config.google.clientId,
    client_secret: config.google.clientSecret,
    redirect_uri: config.google.redirectUri,
  }));
}

export async function refreshGoogleToken(config, refreshToken, fetchImpl = fetch) {
  return requestJson(fetchImpl, "https://oauth2.googleapis.com/token", form({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: config.google.clientId,
    client_secret: config.google.clientSecret,
  }));
}

export async function revokeGoogleToken(token, fetchImpl = fetch) {
  if (!token) return false;
  const res = await fetchImpl("https://oauth2.googleapis.com/revoke", {
    ...form({ token }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}

const bearer = (accessToken, extra = {}) => ({ authorization: `Bearer ${accessToken}`, ...extra });

export async function fetchGoogleUserInfo(accessToken, fetchImpl = fetch) {
  return requestJson(fetchImpl, "https://openidconnect.googleapis.com/v1/userinfo", {
    headers: bearer(accessToken),
  });
}

/** Propriedades GA4 que a conta enxerga, para escolher a da empresa. */
export async function listGa4Properties(accessToken, fetchImpl = fetch) {
  const body = await requestJson(
    fetchImpl,
    "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200",
    { headers: bearer(accessToken) },
  );
  return normalizeGa4Properties(body);
}

export function normalizeGa4Properties(body) {
  const out = [];
  for (const account of body?.accountSummaries || []) {
    for (const prop of account?.propertySummaries || []) {
      const id = String(prop?.property || "").replace(/^properties\//, "");
      if (!/^\d+$/.test(id)) continue;
      out.push({ id, name: prop.displayName || `Propriedade ${id}`, account: account.displayName || null });
    }
  }
  return out;
}

export async function listSearchConsoleSites(accessToken, fetchImpl = fetch) {
  const body = await requestJson(fetchImpl, "https://searchconsole.googleapis.com/webmasters/v3/sites", {
    headers: bearer(accessToken),
  });
  return (body?.siteEntry || [])
    .filter((s) => typeof s?.siteUrl === "string" && s.permissionLevel !== "siteUnverifiedUser")
    .map((s) => ({ id: s.siteUrl, name: s.siteUrl.replace(/^sc-domain:/, ""), permission: s.permissionLevel || null }));
}

export async function listYoutubeChannels(accessToken, fetchImpl = fetch) {
  const body = await requestJson(
    fetchImpl,
    "https://youtube.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    { headers: bearer(accessToken) },
  );
  return normalizeYoutubeChannels(body);
}

export function normalizeYoutubeChannels(body) {
  return (body?.items || [])
    .filter((c) => typeof c?.id === "string")
    .map((c) => ({
      id: c.id,
      name: c.snippet?.title || c.id,
      subscribers: num(c.statistics?.subscriberCount),
      totalViews: num(c.statistics?.viewCount),
      videos: num(c.statistics?.videoCount),
    }));
}

const num = (v) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

const day = (offsetDays, now = new Date()) => {
  const d = new Date(now.getTime() - offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
};

/** Últimos 28 dias do GA4. Métrica que a API não entregar fica null. */
export async function fetchGa4Metrics(accessToken, propertyId, fetchImpl = fetch) {
  const body = await requestJson(
    fetchImpl,
    `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
    {
      method: "POST",
      headers: bearer(accessToken, { "content-type": "application/json" }),
      body: JSON.stringify({
        dateRanges: [{ startDate: "28daysAgo", endDate: "today" }],
        metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "screenPageViews" }, { name: "keyEvents" }],
      }),
    },
  );
  const values = body?.rows?.[0]?.metricValues || [];
  return {
    sessions: num(values[0]?.value),
    users: num(values[1]?.value),
    pageViews: num(values[2]?.value),
    conversions: num(values[3]?.value),
  };
}

/** Últimos 28 dias do Search Console (a fonte atrasa alguns dias). */
export async function fetchSearchConsoleMetrics(accessToken, siteUrl, fetchImpl = fetch, now = new Date()) {
  const body = await requestJson(
    fetchImpl,
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: bearer(accessToken, { "content-type": "application/json" }),
      body: JSON.stringify({ startDate: day(30, now), endDate: day(3, now), rowLimit: 1 }),
    },
  );
  const row = body?.rows?.[0] || {};
  return {
    clicks: num(row.clicks),
    impressions: num(row.impressions),
    ctr: num(row.ctr),
    position: num(row.position),
  };
}

/** Canal + últimos 28 dias do YouTube Analytics. */
export async function fetchYoutubeMetrics(accessToken, channel, fetchImpl = fetch, now = new Date()) {
  const params = new URLSearchParams({
    ids: "channel==MINE",
    startDate: day(28, now),
    endDate: day(1, now),
    metrics: "views,estimatedMinutesWatched,subscribersGained",
  });
  let analytics = { views28d: null, minutesWatched28d: null, subscribersGained28d: null };
  try {
    const body = await requestJson(fetchImpl, `https://youtubeanalytics.googleapis.com/v2/reports?${params}`, {
      headers: bearer(accessToken),
    });
    const row = body?.rows?.[0] || [];
    analytics = { views28d: num(row[0]), minutesWatched28d: num(row[1]), subscribersGained28d: num(row[2]) };
  } catch { /* canal sem analytics ainda: fica Sem dado, sem derrubar o resto */ }
  return {
    subscribers: num(channel?.subscribers),
    totalViews: num(channel?.totalViews),
    videos: num(channel?.videos),
    ...analytics,
  };
}

/**
 * Google Ads: só com token de desenvolvedor aprovado. Sem ele, o estado é
 * "aguardando token", nunca conectado. Investimento sai em reais a partir
 * de cost_micros; sem conta escolhida, lista as contas acessíveis.
 */
export async function listGoogleAdsCustomers(config, accessToken, fetchImpl = fetch) {
  const version = config.google?.adsApiVersion || "v18";
  const body = await requestJson(
    fetchImpl,
    `https://googleads.googleapis.com/${version}/customers:listAccessibleCustomers`,
    { headers: bearer(accessToken, { "developer-token": config.google.adsDeveloperToken }) },
  );
  return (body?.resourceNames || [])
    .map((r) => String(r).replace(/^customers\//, ""))
    .filter((id) => /^\d+$/.test(id))
    .map((id) => ({ id, name: `Conta ${id}` }));
}

export async function fetchGoogleAdsMetrics(config, accessToken, customerId, fetchImpl = fetch) {
  const version = config.google?.adsApiVersion || "v18";
  const query =
    "SELECT metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions " +
    "FROM customer WHERE segments.date DURING LAST_30_DAYS";
  const body = await requestJson(
    fetchImpl,
    `https://googleads.googleapis.com/${version}/customers/${encodeURIComponent(customerId)}/googleAds:searchStream`,
    {
      method: "POST",
      headers: bearer(accessToken, {
        "content-type": "application/json",
        "developer-token": config.google.adsDeveloperToken,
      }),
      body: JSON.stringify({ query }),
    },
  );
  return normalizeGoogleAdsMetrics(body);
}

export function normalizeGoogleAdsMetrics(body) {
  const totals = { costMicros: 0, clicks: 0, impressions: 0, conversions: 0, seen: false };
  for (const chunk of Array.isArray(body) ? body : []) {
    for (const row of chunk?.results || []) {
      totals.seen = true;
      totals.costMicros += num(row.metrics?.costMicros) || 0;
      totals.clicks += num(row.metrics?.clicks) || 0;
      totals.impressions += num(row.metrics?.impressions) || 0;
      totals.conversions += num(row.metrics?.conversions) || 0;
    }
  }
  if (!totals.seen) return { spend: null, clicks: null, impressions: null, conversions: null };
  return {
    spend: totals.costMicros / 1_000_000,
    clicks: totals.clicks,
    impressions: totals.impressions,
    conversions: totals.conversions,
  };
}
