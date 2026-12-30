import { fetchTikTokUser, fetchTikTokVideos, refreshTikTokToken } from "./tiktok.mjs";

/**
 * Leitura frequente do TikTok por empresa. O access token vale 24h, então
 * a leitura renova pelo refresh token (365 dias) antes de ler, quando ele
 * venceu ou está perto de vencer. Cada fonte falha sozinha: erro vira
 * campo de erro no snapshot e a métrica fica Sem dado, sem inventar zero.
 * Fonte e hora vão no snapshot.
 */
export async function freshTikTokConnection({ config, store, brand, fetchImpl = fetch }) {
  const connection = await store.loadProviderConnection("tiktok", brand);
  if (!connection?.accessToken && !connection?.refreshToken) return null;
  if (
    connection.expiresAt &&
    connection.expiresAt - Date.now() > 60_000 &&
    connection.accessToken
  ) {
    return connection;
  }
  if (!connection.refreshToken) return connection.accessToken ? connection : null;
  const token = await refreshTikTokToken(config, connection.refreshToken, fetchImpl);
  const next = {
    ...connection,
    accessToken: token.access_token,
    // O TikTok pode girar o refresh token na renovação; guarda o novo.
    refreshToken: token.refresh_token || connection.refreshToken,
    scope: token.scope || connection.scope,
    expiresAt: Date.now() + (token.expires_in || 86_400) * 1000,
    refreshExpiresAt: token.refresh_expires_in
      ? Date.now() + token.refresh_expires_in * 1000
      : connection.refreshExpiresAt || null,
  };
  await store.saveProviderConnection("tiktok", brand, next);
  return next;
}

export async function syncTikTok({ config, store, brand, fetchImpl = fetch }) {
  const connection = await freshTikTokConnection({ config, store, brand, fetchImpl }).catch(
    () => null,
  );
  if (!connection?.accessToken) return { ok: false, reason: "not_connected" };
  const errors = {};
  const read = async (name, fn) => {
    try {
      return await fn();
    } catch (err) {
      errors[name] = err.status ? `http_${err.status}` : "network_error";
      return null;
    }
  };
  const [profile, recent] = await Promise.all([
    read("profile", () => fetchTikTokUser(connection.accessToken, fetchImpl)),
    read("videos", () => fetchTikTokVideos(connection.accessToken, fetchImpl)),
  ]);
  const snapshot = {
    fetchedAt: new Date().toISOString(),
    brand,
    source: "API oficial do TikTok",
    period: "Perfil na leitura e soma dos últimos vídeos lidos",
    accountName: profile?.displayName || connection.accountName || null,
    metrics: {
      tiktok: {
        followers: profile?.followers ?? null,
        following: profile?.following ?? null,
        likes: profile?.likes ?? null,
        videos: profile?.videos ?? null,
        videosRead: recent?.videosRead ?? null,
        recentViews: recent?.views ?? null,
        recentLikes: recent?.likes ?? null,
        recentComments: recent?.comments ?? null,
        recentShares: recent?.shares ?? null,
      },
    },
    errors,
  };
  await store.appendSnapshot(`tiktok:${brand}`, snapshot);
  return { ok: true, snapshot };
}
