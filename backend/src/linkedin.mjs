/**
 * Cliente da API oficial do LinkedIn.
 *
 * Limites reais da plataforma (importante, sem promessa falsa):
 * - Sign In with LinkedIn (OpenID Connect, self-serve): identidade do membro
 *   (openid, profile, email). NÃO expõe analytics do perfil pessoal
 *   (impressões, visualizações, curtidas dos posts pessoais).
 * - Analytics de página de empresa (seguidores, visitantes, impressões dos
 *   posts da página) exige a Community Management API, com aprovação do
 *   LinkedIn (escopos r_organization_social / rw_organization_admin).
 * - Leitura de posts pessoais (r_member_social) é permissão fechada.
 * - Não há webhook de analytics: atualização é por polling.
 *
 * Por isso o conector guarda o que a API realmente entrega e marca
 * ausência como null (sem dado), nunca zero inventado.
 */

export function buildAuthorizeUrl(config, state) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.linkedin.clientId,
    redirect_uri: config.linkedin.redirectUri,
    state,
    scope: config.linkedin.scopes,
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${params}`;
}

async function requestJson(fetchImpl, url, options = {}) {
  // LinkedIn pendurado não prende o sync (e a promise compartilhada) para sempre.
  const res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  if (text.length > 1_000_000) throw new Error("linkedin_response_too_large");
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = new Error(`LinkedIn respondeu ${res.status}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export async function exchangeCodeForToken(config, code, fetchImpl = fetch) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: config.linkedin.clientId,
    client_secret: config.linkedin.clientSecret,
    redirect_uri: config.linkedin.redirectUri,
  });
  return requestJson(fetchImpl, "https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

function restHeaders(config, accessToken) {
  return {
    authorization: `Bearer ${accessToken}`,
    "linkedin-version": config.linkedin.apiVersion,
    "x-restli-protocol-version": "2.0.0",
  };
}

export async function fetchUserInfo(accessToken, fetchImpl = fetch) {
  return requestJson(fetchImpl, "https://api.linkedin.com/v2/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
}

/** Páginas de empresa que o membro administra (exige escopo de organização). */
export async function fetchAdminOrganizations(config, accessToken, fetchImpl = fetch) {
  const url =
    "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR";
  const body = await requestJson(fetchImpl, url, {
    headers: restHeaders(config, accessToken),
  });
  const elements = Array.isArray(body?.elements) ? body.elements : [];
  return elements
    .map((el) => el.organization)
    .filter((urn) => typeof urn === "string" && urn.startsWith("urn:li:organization:"));
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Métricas da página de empresa. Cada chamada pode falhar por falta de
 * escopo/aprovação: nesse caso o campo fica null e o erro é registrado
 * no snapshot (sem derrubar as outras métricas).
 */
export async function fetchOrganizationMetrics(
  config,
  accessToken,
  organizationUrn,
  fetchImpl = fetch,
) {
  const org = encodeURIComponent(organizationUrn);
  const calls = {
    pageStatistics: `https://api.linkedin.com/rest/organizationPageStatistics?q=organization&organization=${org}`,
    shareStatistics: `https://api.linkedin.com/rest/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${org}`,
    followerStatistics: `https://api.linkedin.com/rest/organizationalEntityFollowerStatistics?q=organizationalEntity&organizationalEntity=${org}`,
  };
  const raw = {};
  const errors = {};
  for (const [name, url] of Object.entries(calls)) {
    try {
      raw[name] = await requestJson(fetchImpl, url, {
        headers: restHeaders(config, accessToken),
      });
    } catch (err) {
      errors[name] = err.status ? `http_${err.status}` : "network_error";
    }
  }
  return { metrics: normalizeOrganizationMetrics(raw), raw, errors };
}

export function normalizeOrganizationMetrics(raw = {}) {
  const page = raw.pageStatistics?.elements?.[0]?.totalPageStatistics || {};
  const share = raw.shareStatistics?.elements?.[0]?.totalShareStatistics || {};
  const followers = raw.followerStatistics?.elements?.[0]?.followerCounts || {};
  return {
    pageViews: num(page.views?.allPageViews?.pageViews),
    uniquePageViews: num(page.views?.allPageViews?.uniquePageViews),
    clicks: num(page.clicks?.totalPageClicks?.clicks),
    impressions: num(share.impressionCount),
    uniqueImpressions: num(share.uniqueImpressionsCount),
    likes: num(share.likeCount),
    comments: num(share.commentCount),
    shares: num(share.shareCount),
    clicksOnShares: num(share.clickCount),
    engagement: num(share.engagement),
    followers: num(followers.organicFollowerCount) !== null &&
      num(followers.paidFollowerCount) !== null
      ? followers.organicFollowerCount + followers.paidFollowerCount
      : num(followers.organicFollowerCount),
  };
}

/** Revoga o token no LinkedIn ao desconectar. Melhor esforço: quem chama
 * apaga a conexão local de qualquer forma e reporta se a revogação confirmou. */
export async function revokeToken(config, accessToken, fetchImpl = fetch) {
  if (!accessToken) return false;
  const body = new URLSearchParams({
    token: accessToken,
    client_id: config.linkedin.clientId,
    client_secret: config.linkedin.clientSecret,
  });
  const res = await fetchImpl("https://www.linkedin.com/oauth/v2/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}
