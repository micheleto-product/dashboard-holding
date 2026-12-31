/**
 * Conexões oficiais e gratuitas da Meta: Instagram, Facebook e Meta Ads
 * em um único Facebook Login (somente leitura). Senha, token e segredo do
 * cliente nunca são pedidos: só a tela oficial da Meta, e o token fica
 * criptografado no servidor. Token de página nunca é guardado nem vai ao
 * navegador: é buscado na hora da leitura com o token do usuário.
 *
 * Leitura frequente, não tempo real instantâneo: cada leitura guarda fonte
 * e hora. Ausência de dado é null (Sem dado), nunca zero inventado.
 * Permissões além do básico podem pedir revisão do app na Meta; até lá a
 * tela mostra o estado real, sem fingir conectado.
 */

export const META_SCOPES = [
  "public_profile",
  "email",
  "pages_show_list",
  "pages_read_engagement",
  "instagram_basic",
  "instagram_manage_insights",
  "ads_read",
];

export function buildMetaAuthorizeUrl(config, state) {
  const params = new URLSearchParams({
    client_id: config.meta.appId,
    redirect_uri: config.meta.redirectUri,
    state,
    response_type: "code",
  });
  if (config.meta.loginConfigId) {
    // Facebook Login for Business: permissões e ativos vêm da configuração
    // criada no painel Meta. Enviar scope junto pode derrubar permissões;
    // override_default_response_type garante retorno com code no callback.
    params.set("config_id", config.meta.loginConfigId);
    params.set("override_default_response_type", "true");
  } else {
    params.set("scope", META_SCOPES.join(","));
  }
  return `https://www.facebook.com/${config.meta.apiVersion}/dialog/oauth?${params}`;
}

async function requestJson(fetchImpl, url) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  if (text.length > 2_000_000) throw new Error("meta_response_too_large");
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok || body?.error) {
    const detail = body?.error
      ? [body.error.type, body.error.code, body.error.error_subcode, body.error.message]
          .filter((part) => part !== undefined && part !== null && part !== "")
          .join(" · ")
          .slice(0, 300)
      : "";
    const err = new Error(`Meta respondeu ${res.status}${detail ? `: ${detail}` : ""}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

const graph = (config, path, params) =>
  `https://graph.facebook.com/${config.meta.apiVersion}${path}?${new URLSearchParams(params)}`;

/** Código -> token curto -> token longo (~60 dias), tudo no servidor. */
export async function exchangeMetaCode(config, code, fetchImpl = fetch) {
  const short = await requestJson(fetchImpl, graph(config, "/oauth/access_token", {
    client_id: config.meta.appId,
    client_secret: config.meta.appSecret,
    redirect_uri: config.meta.redirectUri,
    code,
  }));
  if (!short?.access_token) throw new Error("meta_token_missing");
  try {
    const long = await requestJson(fetchImpl, graph(config, "/oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: config.meta.appId,
      client_secret: config.meta.appSecret,
      fb_exchange_token: short.access_token,
    }));
    if (long?.access_token) return long;
  } catch { /* token curto ainda vale; reconectar renova */ }
  return short;
}

export async function fetchMetaUser(config, accessToken, fetchImpl = fetch) {
  return requestJson(fetchImpl, graph(config, "/me", {
    fields: "id,name,email",
    access_token: accessToken,
  }));
}

/** Páginas que a conta enxerga, com o Instagram ligado a cada uma. Sem token na saída. */
export async function listMetaPages(config, accessToken, fetchImpl = fetch) {
  const body = await requestJson(fetchImpl, graph(config, "/me/accounts", {
    fields: "id,name,instagram_business_account{id,username}",
    limit: "100",
    access_token: accessToken,
  }));
  return normalizeMetaPages(body);
}

export function normalizeMetaPages(body) {
  return (body?.data || [])
    .filter((p) => typeof p?.id === "string" && /^\d+$/.test(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name || `Página ${p.id}`,
      instagram: p.instagram_business_account?.id
        ? {
            id: String(p.instagram_business_account.id),
            name: p.instagram_business_account.username
              ? `@${p.instagram_business_account.username}`
              : "Instagram",
          }
        : null,
    }));
}

export async function listMetaAdAccounts(config, accessToken, fetchImpl = fetch) {
  const body = await requestJson(fetchImpl, graph(config, "/me/adaccounts", {
    fields: "id,name,account_status,currency",
    limit: "100",
    access_token: accessToken,
  }));
  return (body?.data || [])
    .filter((a) => typeof a?.id === "string" && /^act_\d+$/.test(a.id))
    .map((a) => ({ id: a.id, name: a.name || a.id, currency: a.currency || null }));
}

const num = (v) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** Token da página buscado na hora; nunca guardado nem exposto. */
async function pageAccessToken(config, accessToken, pageId, fetchImpl) {
  const body = await requestJson(fetchImpl, graph(config, `/${encodeURIComponent(pageId)}`, {
    fields: "access_token",
    access_token: accessToken,
  }));
  if (!body?.access_token) throw new Error("meta_page_token_missing");
  return body.access_token;
}

/** Facebook: seguidores e fãs da página escolhida. */
export async function fetchFacebookMetrics(config, accessToken, pageId, fetchImpl = fetch) {
  const token = await pageAccessToken(config, accessToken, pageId, fetchImpl);
  const body = await requestJson(fetchImpl, graph(config, `/${encodeURIComponent(pageId)}`, {
    fields: "followers_count,fan_count",
    access_token: token,
  }));
  return { followers: num(body?.followers_count), fans: num(body?.fan_count) };
}

/** Instagram: seguidores, publicações e alcance dos últimos 28 dias. */
export async function fetchInstagramMetrics(config, accessToken, pageId, igId, fetchImpl = fetch) {
  const token = await pageAccessToken(config, accessToken, pageId, fetchImpl);
  const profile = await requestJson(fetchImpl, graph(config, `/${encodeURIComponent(igId)}`, {
    fields: "followers_count,media_count",
    access_token: token,
  }));
  let reach28d = null;
  try {
    const until = Math.floor(Date.now() / 1000);
    const since = until - 28 * 86_400;
    const insights = await requestJson(fetchImpl, graph(config, `/${encodeURIComponent(igId)}/insights`, {
      metric: "reach",
      period: "day",
      since: String(since),
      until: String(until),
      access_token: token,
    }));
    const values = insights?.data?.[0]?.values || [];
    if (values.length) reach28d = values.reduce((sum, v) => sum + (num(v?.value) || 0), 0);
  } catch { /* sem insights liberados: fica Sem dado, sem derrubar o resto */ }
  return {
    followers: num(profile?.followers_count),
    posts: num(profile?.media_count),
    reach28d,
  };
}

/** Meta Ads: investimento, cliques e impressões dos últimos 30 dias. */
export async function fetchMetaAdsMetrics(config, accessToken, adAccountId, fetchImpl = fetch) {
  const body = await requestJson(fetchImpl, graph(config, `/${encodeURIComponent(adAccountId)}/insights`, {
    fields: "spend,clicks,impressions,actions",
    date_preset: "last_30d",
    access_token: accessToken,
  }));
  return normalizeMetaAdsMetrics(body);
}

export function normalizeMetaAdsMetrics(body) {
  const row = body?.data?.[0];
  if (!row) return { spend: null, clicks: null, impressions: null, conversions: null };
  const conversions = Array.isArray(row.actions)
    ? row.actions
        .filter((a) => /purchase|lead|complete_registration/.test(String(a?.action_type || "")))
        .reduce((sum, a) => sum + (num(a?.value) || 0), 0)
    : null;
  return {
    spend: num(row.spend),
    clicks: num(row.clicks),
    impressions: num(row.impressions),
    conversions,
  };
}

/** Desconectar revoga as permissões do app na Meta, quando possível. */
export async function revokeMetaToken(config, accessToken, fetchImpl = fetch) {
  if (!accessToken) return false;
  try {
    const res = await fetchImpl(graph(config, "/me/permissions", { access_token: accessToken }), {
      method: "DELETE",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch { return false; }
}
