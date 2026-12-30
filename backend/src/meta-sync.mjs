import {
  fetchFacebookMetrics,
  fetchInstagramMetrics,
  fetchMetaAdsMetrics,
} from "./meta.mjs";

/**
 * Leitura frequente da Meta por empresa. Cada fonte falha sozinha: erro
 * vira campo de erro no snapshot e a métrica fica Sem dado, sem derrubar
 * as outras nem inventar zero. Fonte e hora vão no snapshot.
 */
export async function syncMeta({ config, store, brand, fetchImpl = fetch }) {
  const connection = await store.loadProviderConnection("meta", brand);
  if (!connection?.accessToken) return { ok: false, reason: "not_connected" };
  const selection = connection.selection || {};
  const errors = {};
  const read = async (name, fn) => {
    try { return await fn(); } catch (err) { errors[name] = err.status ? `http_${err.status}` : "network_error"; return null; }
  };
  const [facebook, instagram, metaAds] = await Promise.all([
    selection.pageId
      ? read("facebook", () => fetchFacebookMetrics(config, connection.accessToken, selection.pageId, fetchImpl))
      : null,
    selection.pageId && selection.instagramId
      ? read("instagram", () => fetchInstagramMetrics(config, connection.accessToken, selection.pageId, selection.instagramId, fetchImpl))
      : null,
    selection.adAccountId
      ? read("metaAds", () => fetchMetaAdsMetrics(config, connection.accessToken, selection.adAccountId, fetchImpl))
      : null,
  ]);
  const snapshot = {
    fetchedAt: new Date().toISOString(),
    brand,
    source: "API oficial da Meta",
    period: "Instagram últimos 28 dias · Meta Ads últimos 30 dias",
    selection,
    metrics: { facebook, instagram, metaAds },
    errors,
  };
  await store.appendSnapshot(`meta:${brand}`, snapshot);
  return { ok: true, snapshot };
}
