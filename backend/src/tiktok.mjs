/**
 * TikTok gratuito em um toque: Login Kit v2 oficial, somente leitura,
 * por empresa. Senha, token e segredo do cliente nunca são pedidos: só a
 * tela oficial do TikTok, e os tokens ficam criptografados no servidor.
 *
 * Leitura frequente, não tempo real instantâneo: cada leitura guarda fonte
 * e hora. Ausência de dado é null (Sem dado), nunca zero inventado; zero
 * explícito da API continua zero. A soma de vídeos vale só para os vídeos
 * retornados na leitura, nunca como total da conta. Revisão do app pode
 * ser pedida pelo TikTok para valer para outras pessoas; até lá a tela
 * mostra o estado real, sem fingir conectado.
 */

export const TIKTOK_SCOPES = ["user.info.basic", "user.info.stats", "video.list"];

export function buildTikTokAuthorizeUrl(config, state) {
  const params = new URLSearchParams({
    client_key: config.tiktok.clientKey,
    scope: TIKTOK_SCOPES.join(","),
    response_type: "code",
    redirect_uri: config.tiktok.redirectUri,
    state,
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params}`;
}

async function requestJson(fetchImpl, url, options = {}) {
  const res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  if (text.length > 2_000_000) throw new Error("tiktok_response_too_large");
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  // Display API responde { data, error: { code: "ok" } }; o endpoint de
  // token responde plano, com error em texto quando falha.
  const apiError =
    (body?.error &&
      typeof body.error === "object" &&
      body.error.code &&
      body.error.code !== "ok") ||
    (typeof body?.error === "string" && body.error);
  if (!res.ok || apiError) {
    const err = new Error(`TikTok respondeu ${res.status}`);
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

/** O código volta codificado na URL de retorno: decodifica antes de trocar. */
function decodeCode(code) {
  try {
    return decodeURIComponent(code);
  } catch {
    return code;
  }
}

export async function exchangeTikTokCode(config, code, fetchImpl = fetch) {
  const token = await requestJson(
    fetchImpl,
    "https://open.tiktokapis.com/v2/oauth/token/",
    form({
      client_key: config.tiktok.clientKey,
      client_secret: config.tiktok.clientSecret,
      code: decodeCode(code),
      grant_type: "authorization_code",
      redirect_uri: config.tiktok.redirectUri,
    }),
  );
  if (!token?.access_token) throw new Error("tiktok_token_missing");
  return token;
}

/** Access token vale 24h; refresh token vale 365 dias e renova sem novo login. */
export async function refreshTikTokToken(config, refreshToken, fetchImpl = fetch) {
  const token = await requestJson(
    fetchImpl,
    "https://open.tiktokapis.com/v2/oauth/token/",
    form({
      client_key: config.tiktok.clientKey,
      client_secret: config.tiktok.clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  );
  if (!token?.access_token) throw new Error("tiktok_token_missing");
  return token;
}

/** Desconectar revoga o acesso no TikTok, quando possível. */
export async function revokeTikTokToken(config, accessToken, fetchImpl = fetch) {
  if (!accessToken) return false;
  try {
    const res = await fetchImpl("https://open.tiktokapis.com/v2/oauth/revoke/", {
      ...form({
        client_key: config.tiktok.clientKey,
        client_secret: config.tiktok.clientSecret,
        access_token: accessToken,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const bearer = (accessToken, extra = {}) => ({ authorization: `Bearer ${accessToken}`, ...extra });

const num = (v) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

export async function fetchTikTokUser(accessToken, fetchImpl = fetch) {
  const fields = "open_id,display_name,follower_count,following_count,likes_count,video_count";
  const body = await requestJson(
    fetchImpl,
    `https://open.tiktokapis.com/v2/user/info/?fields=${fields}`,
    { headers: bearer(accessToken) },
  );
  return normalizeTikTokUser(body);
}

export function normalizeTikTokUser(body) {
  const user = body?.data?.user || body?.user || null;
  if (!user) {
    return {
      openId: null,
      displayName: null,
      followers: null,
      following: null,
      likes: null,
      videos: null,
    };
  }
  return {
    openId: typeof user.open_id === "string" && user.open_id ? user.open_id : null,
    displayName:
      typeof user.display_name === "string" && user.display_name ? user.display_name : null,
    followers: num(user.follower_count),
    following: num(user.following_count),
    likes: num(user.likes_count),
    videos: num(user.video_count),
  };
}

export async function fetchTikTokVideos(accessToken, fetchImpl = fetch) {
  const fields = "id,view_count,like_count,comment_count,share_count";
  const body = await requestJson(
    fetchImpl,
    `https://open.tiktokapis.com/v2/video/list/?fields=${fields}`,
    {
      method: "POST",
      headers: bearer(accessToken, { "content-type": "application/json" }),
      body: JSON.stringify({ max_count: 20 }),
    },
  );
  return normalizeTikTokVideos(body);
}

/**
 * Soma só dos vídeos retornados nesta leitura. Se algum vídeo retornado
 * não traz o campo, a soma daquele campo fica Sem dado: somar o resto
 * trataria o campo ausente como zero e mostraria total menor que o real.
 */
export function normalizeTikTokVideos(body) {
  const videos = body?.data?.videos;
  if (!Array.isArray(videos)) {
    return { videosRead: null, views: null, likes: null, comments: null, shares: null };
  }
  const sum = (key) => {
    if (!videos.length) return null;
    let total = 0;
    for (const video of videos) {
      const value = num(video?.[key]);
      if (value === null) return null;
      total += value;
    }
    return total;
  };
  return {
    videosRead: videos.length,
    views: sum("view_count"),
    likes: sum("like_count"),
    comments: sum("comment_count"),
    shares: sum("share_count"),
  };
}
