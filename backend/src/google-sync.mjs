import {
  fetchGa4Metrics,
  fetchGoogleAdsMetrics,
  fetchSearchConsoleMetrics,
  fetchYoutubeMetrics,
  listYoutubeChannels,
  refreshGoogleToken,
} from "./google.mjs";

/**
 * Leitura frequente do Google por empresa. Cada fonte falha sozinha:
 * erro vira campo de erro no snapshot e a métrica fica Sem dado, sem
 * derrubar as outras nem inventar zero. Fonte e hora vão no snapshot.
 */
export async function freshGoogleConnection({ config, store, brand, fetchImpl = fetch }) {
  const connection = await store.loadProviderConnection("google", brand);
  if (!connection?.accessToken && !connection?.refreshToken) return null;
  if (connection.expiresAt && connection.expiresAt - Date.now() > 60_000 && connection.accessToken) {
    return connection;
  }
  if (!connection.refreshToken) return connection.accessToken ? connection : null;
  const token = await refreshGoogleToken(config, connection.refreshToken, fetchImpl);
  const next = {
    ...connection,
    accessToken: token.access_token,
    refreshToken: token.refresh_token || connection.refreshToken,
    scope: token.scope || connection.scope,
    expiresAt: Date.now() + (token.expires_in || 3600) * 1000,
  };
  await store.saveProviderConnection("google", brand, next);
  return next;
}

export async function syncGoogle({ config, store, brand, fetchImpl = fetch }) {
  const connection = await freshGoogleConnection({ config, store, brand, fetchImpl }).catch(() => null);
  if (!connection?.accessToken) return { ok: false, reason: "not_connected" };
  const selection = connection.selection || {};
  const errors = {};
  const read = async (name, fn) => {
    try { return await fn(); } catch (err) { errors[name] = err.status ? `http_${err.status}` : "network_error"; return null; }
  };
  const [ga4, searchConsole, youtube, googleAds] = await Promise.all([
    selection.ga4PropertyId
      ? read("ga4", () => fetchGa4Metrics(connection.accessToken, selection.ga4PropertyId, fetchImpl))
      : null,
    selection.searchConsoleSite
      ? read("searchConsole", () => fetchSearchConsoleMetrics(connection.accessToken, selection.searchConsoleSite, fetchImpl))
      : null,
    selection.youtubeChannelId
      ? read("youtube", async () => {
          const channels = await listYoutubeChannels(connection.accessToken, fetchImpl);
          const channel = channels.find((c) => c.id === selection.youtubeChannelId) || null;
          return fetchYoutubeMetrics(connection.accessToken, channel, fetchImpl);
        })
      : null,
    selection.googleAdsCustomerId && config.google?.adsDeveloperToken
      ? read("googleAds", () => fetchGoogleAdsMetrics(config, connection.accessToken, selection.googleAdsCustomerId, fetchImpl))
      : null,
  ]);
  const snapshot = {
    fetchedAt: new Date().toISOString(),
    brand,
    source: "API oficial do Google",
    period: "Últimos 28 dias (Search Console com atraso da fonte)",
    selection,
    metrics: { ga4, searchConsole, youtube, googleAds },
    errors,
  };
  await store.appendSnapshot(`google:${brand}`, snapshot);
  return { ok: true, snapshot };
}
