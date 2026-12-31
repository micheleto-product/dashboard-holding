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

const PAGE_FIELDS = "id,name,instagram_business_account{id,username}";

/**
 * Páginas que a conta enxerga, com o Instagram ligado a cada uma. Sem token
 * na saída. `/me/accounts` só lista Páginas com papel direto no perfil:
 * Página administrada pelo portefólio do negócio (Business Suite, o caso da
 * Micheleto Growth) volta como lista vazia com HTTP 200. Por isso a
 * descoberta também lê os ativos do negócio (`/me/businesses` ->
 * `owned_pages`/`client_pages`, quando a permissão alcança) e os IDs que a
 * pessoa autorizou na tela da Meta (granular_scopes do debug_token),
 * consultando cada Página direto pelo ID. Falha numa fonte não derruba as
 * outras; nada é conectado automaticamente, só listado para escolha.
 */
export async function listMetaPages(config, accessToken, fetchImpl = fetch) {
  const found = new Map();
  const add = (pages) => {
    for (const page of pages) {
      const previous = found.get(page.id);
      if (!previous || (!previous.instagram && page.instagram)) found.set(page.id, page);
    }
  };
  const read = async (path, params) => {
    try {
      return await requestJson(fetchImpl, graph(config, path, { ...params, access_token: accessToken }));
    } catch { return null; }
  };

  add(normalizeMetaPages(await read("/me/accounts", { fields: PAGE_FIELDS, limit: "100" })));

  const businesses = await read("/me/businesses", { fields: "id,name", limit: "100" });
  for (const business of businesses?.data || []) {
    if (!/^\d+$/.test(String(business?.id || ""))) continue;
    for (const edge of ["owned_pages", "client_pages"]) {
      add(normalizeMetaPages(await read(`/${business.id}/${edge}`, { fields: PAGE_FIELDS, limit: "100" })));
    }
  }

  if (config.meta.appId && config.meta.appSecret) {
    try {
      const debug = await requestJson(fetchImpl, graph(config, "/debug_token", {
        input_token: accessToken,
        access_token: `${config.meta.appId}|${config.meta.appSecret}`,
      }));
      const targetIds = new Set();
      for (const scope of debug?.data?.granular_scopes || []) {
        if (!/^(pages_|instagram_)/.test(String(scope?.scope || ""))) continue;
        for (const id of scope?.target_ids || []) {
          if (/^\d+$/.test(String(id)) && !found.has(String(id))) targetIds.add(String(id));
        }
      }
      for (const id of targetIds) {
        const page = await read(`/${id}`, { fields: PAGE_FIELDS });
        if (page?.id) add(normalizeMetaPages({ data: [page] }));
      }
    } catch { /* sem debug_token: valem as fontes acima */ }
  }

  return [...found.values()];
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

const AD_ACCOUNT_FIELDS = "id,name,account_status,currency";

export function normalizeMetaAdAccounts(body, authorized = false) {
  return (body?.data || [])
    .map((a) => {
      const raw = String(a?.id || "");
      const id = /^act_\d+$/.test(raw) ? raw : /^\d+$/.test(raw) ? `act_${raw}` : null;
      return id ? { id, name: a.name || id, currency: a.currency || null, authorized } : null;
    })
    .filter(Boolean);
}

/**
 * Contas de anúncios que a conta enxerga. Igual às Páginas: conta criada no
 * portefólio do negócio pode não vir em `/me/adaccounts`, então a descoberta
 * também lê os ativos do negócio (`owned_ad_accounts`/`client_ad_accounts`)
 * e os IDs autorizados na tela da Meta (granular_scopes `ads_*` do
 * debug_token), marcando esses como `authorized`. Falha numa fonte não
 * derruba as outras; nada é conectado sozinho aqui, só listado.
 */
export async function listMetaAdAccounts(config, accessToken, fetchImpl = fetch) {
  const found = new Map();
  const add = (accounts) => {
    for (const account of accounts) {
      const previous = found.get(account.id);
      if (!previous) found.set(account.id, account);
      else if (account.authorized && !previous.authorized) found.set(account.id, { ...previous, authorized: true });
      else if (previous.name === previous.id && account.name !== account.id) found.set(account.id, { ...account, authorized: previous.authorized });
    }
  };
  const read = async (path, params) => {
    try {
      return await requestJson(fetchImpl, graph(config, path, { ...params, access_token: accessToken }));
    } catch { return null; }
  };

  add(normalizeMetaAdAccounts(await read("/me/adaccounts", { fields: AD_ACCOUNT_FIELDS, limit: "100" })));

  const businesses = await read("/me/businesses", { fields: "id,name", limit: "100" });
  for (const business of businesses?.data || []) {
    if (!/^\d+$/.test(String(business?.id || ""))) continue;
    for (const edge of ["owned_ad_accounts", "client_ad_accounts"]) {
      add(normalizeMetaAdAccounts(await read(`/${business.id}/${edge}`, { fields: AD_ACCOUNT_FIELDS, limit: "100" })));
    }
  }

  if (config.meta.appId && config.meta.appSecret) {
    try {
      const debug = await requestJson(fetchImpl, graph(config, "/debug_token", {
        input_token: accessToken,
        access_token: `${config.meta.appId}|${config.meta.appSecret}`,
      }));
      const targetIds = new Set();
      for (const scope of debug?.data?.granular_scopes || []) {
        if (!/^ads_/.test(String(scope?.scope || ""))) continue;
        for (const id of scope?.target_ids || []) {
          const raw = String(id);
          const normalized = /^act_\d+$/.test(raw) ? raw : /^\d+$/.test(raw) ? `act_${raw}` : null;
          if (normalized) targetIds.add(normalized);
        }
      }
      for (const id of targetIds) {
        const known = found.get(id);
        if (known) { found.set(id, { ...known, authorized: true }); continue; }
        const account = await read(`/${id}`, { fields: AD_ACCOUNT_FIELDS });
        if (account?.id) add(normalizeMetaAdAccounts({ data: [account] }, true));
        else add([{ id, name: id, currency: null, authorized: true }]);
      }
    } catch { /* sem debug_token: valem as fontes acima */ }
  }

  return [...found.values()];
}

/**
 * Escolha automática só quando não há ambiguidade: uma única conta
 * autorizada na tela da Meta, ou uma única conta enxergada no total.
 * Com várias autorizadas, quem escolhe é a pessoa, no seletor.
 */
export function pickAutoAdAccount(accounts) {
  const authorized = (accounts || []).filter((a) => a.authorized);
  if (authorized.length === 1) return authorized[0];
  if (authorized.length === 0 && accounts?.length === 1) return accounts[0];
  return null;
}

const num = (v) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/**
 * Token da página buscado na hora; nunca guardado nem exposto. Página de
 * portefólio pode não entregar token de página ao token do usuário: nesse
 * caso a leitura usa o próprio token do usuário, que a Meta aceita para os
 * campos somente leitura autorizados.
 */
async function pageAccessToken(config, accessToken, pageId, fetchImpl) {
  try {
    const body = await requestJson(fetchImpl, graph(config, `/${encodeURIComponent(pageId)}`, {
      fields: "access_token",
      access_token: accessToken,
    }));
    if (body?.access_token) return body.access_token;
  } catch { /* cai para o token do usuário abaixo */ }
  return accessToken;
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
  // Insights respondeu com sucesso e sem linha: nenhuma entrega no período,
  // zero real da conta escolhida, não ausência de dado.
  if (!row) return { spend: 0, clicks: 0, impressions: 0, conversions: 0 };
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
