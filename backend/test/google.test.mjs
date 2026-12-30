import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { buildGoogleAuthorizeUrl, googleScopes, normalizeGoogleAdsMetrics } from "../src/google.mjs";
import { Store } from "../src/store.mjs";

const encryptionKey = randomBytes(32).toString("base64");
const ADMIN = "admin-key-com-mais-de-32-caracteres-ok";

function makeConfig(overrides = {}) {
  return loadConfig({
    ADMIN_API_KEY: ADMIN,
    TOKEN_ENCRYPTION_KEY: encryptionKey,
    GOOGLE_CLIENT_ID: "google-client-id",
    GOOGLE_CLIENT_SECRET: "google-client-secret",
    GOOGLE_REDIRECT_URI: "https://sinal-tawny.vercel.app/api/auth/google/callback",
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-google-")),
    ...overrides,
  });
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeGoogle() {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const u = String(url);
    calls.push(u);
    if (u === "https://oauth2.googleapis.com/token") {
      return json({ access_token: "access-123", refresh_token: "refresh-456", expires_in: 3600, scope: "openid" });
    }
    if (u === "https://oauth2.googleapis.com/revoke") return json({});
    if (u.includes("openidconnect.googleapis.com")) return json({ email: "dono@exemplo.com", name: "Dono" });
    if (u.includes("analyticsadmin.googleapis.com")) {
      return json({ accountSummaries: [{ displayName: "Micheleto", propertySummaries: [{ property: "properties/123", displayName: "Sinal site" }] }] });
    }
    if (u.includes("analyticsdata.googleapis.com")) {
      return json({ rows: [{ metricValues: [{ value: "42" }, { value: "30" }, { value: "99" }, { value: "3" }] }] });
    }
    if (u.endsWith("/webmasters/v3/sites")) {
      return json({ siteEntry: [{ siteUrl: "sc-domain:sinal.example", permissionLevel: "siteOwner" }] });
    }
    if (u.includes("searchAnalytics/query")) {
      return json({ rows: [{ clicks: 10, impressions: 200, ctr: 0.05, position: 4.2 }] });
    }
    if (u.includes("youtube/v3/channels")) {
      return json({ items: [{ id: "UC123", snippet: { title: "Canal Sinal" }, statistics: { subscriberCount: "55", viewCount: "1000", videoCount: "7" } }] });
    }
    if (u.includes("youtubeanalytics.googleapis.com")) {
      return json({ rows: [[321, 456, 9]] });
    }
    throw new Error(`fetch inesperado: ${u}`);
  };
  return { fetchImpl, calls };
}

async function withServer(config, fetchImpl, run) {
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  const server = createApp({ config, store, fetchImpl });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await run(base, store); } finally { server.close(); }
}

const adminHeaders = { "x-api-key": ADMIN, "content-type": "application/json" };

test("escopo do Google Ads só entra com token de desenvolvedor", () => {
  assert.ok(!googleScopes(makeConfig()).includes("adwords"));
  assert.ok(googleScopes(makeConfig({ GOOGLE_ADS_DEVELOPER_TOKEN: "dev-token" })).includes("adwords"));
  const url = new URL(buildGoogleAuthorizeUrl(makeConfig(), "state-abc"));
  assert.equal(url.hostname, "accounts.google.com");
  assert.equal(url.searchParams.get("access_type"), "offline");
});

test("sem ativação do Google, Conectar responde ativação pendente, nunca conectado", async () => {
  const config = makeConfig({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" });
  assert.ok(config.missingForGoogle.includes("GOOGLE_CLIENT_ID"));
  await withServer(config, fakeGoogle().fetchImpl, async (base) => {
    const res = await fetch(`${base}/auth/google/start`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "sinal" }),
    });
    assert.equal(res.status, 503);
    const status = await (await fetch(`${base}/api/google/status?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(status.google.configured, false);
    assert.equal(status.google.connected, false);
  });
});

test("fluxo completo: conectar, escolher contas, dado real e desconectar zerando", async () => {
  const config = makeConfig();
  const { fetchImpl } = fakeGoogle();
  await withServer(config, fetchImpl, async (base, store) => {
    const start = await (await fetch(`${base}/auth/google/start`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "sinal" }),
    })).json();
    const state = new URL(start.authorizeUrl).searchParams.get("state");
    const callback = await fetch(`${base}/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`, { redirect: "manual" });
    assert.equal(callback.status, 302);
    assert.ok(callback.headers.get("location").includes("google=conectado"));

    // Token nunca em texto puro no disco.
    const raw = readFileSync(join(config.dataDir, "provider-connections.json"), "utf8");
    assert.ok(!raw.includes("access-123") && !raw.includes("refresh-456"));

    const options = await (await fetch(`${base}/api/google/options?brand=sinal`, { headers: adminHeaders })).json();
    assert.deepEqual(options.options.ga4, [{ id: "123", name: "Sinal site", account: "Micheleto" }]);
    assert.equal(options.options.searchConsole[0].id, "sc-domain:sinal.example");
    assert.equal(options.options.youtube[0].name, "Canal Sinal");

    // Escolha fora do que a conta enxerga é recusada.
    const bad = await fetch(`${base}/api/google/select`, {
      method: "POST", headers: adminHeaders,
      body: JSON.stringify({ brand: "sinal", ga4PropertyId: "999" }),
    });
    assert.equal(bad.status, 400);

    const select = await (await fetch(`${base}/api/google/select`, {
      method: "POST", headers: adminHeaders,
      body: JSON.stringify({ brand: "sinal", ga4PropertyId: "123", searchConsoleSite: "sc-domain:sinal.example", youtubeChannelId: "UC123" }),
    })).json();
    assert.equal(select.snapshot.metrics.ga4.sessions, 42);
    assert.equal(select.snapshot.metrics.searchConsole.clicks, 10);
    assert.equal(select.snapshot.metrics.youtube.views28d, 321);
    assert.equal(select.snapshot.metrics.googleAds, null);
    assert.ok(select.snapshot.fetchedAt);

    // Isolamento: outra empresa segue sem conexão nem dado.
    const other = await (await fetch(`${base}/api/google/status?brand=binah`, { headers: adminHeaders })).json();
    assert.equal(other.google.connected, false);

    const disconnect = await (await fetch(`${base}/api/disconnect/google`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "sinal" }),
    })).json();
    assert.equal(disconnect.connected, false);
    assert.equal(await store.loadProviderConnection("google", "sinal"), null);
    assert.equal(await store.latestSnapshot("google:sinal"), null);
  });
});

test("Google Ads: investimento sai de cost_micros; sem linha é Sem dado", () => {
  assert.deepEqual(
    normalizeGoogleAdsMetrics([{ results: [{ metrics: { costMicros: "1500000", clicks: "3", impressions: "40", conversions: 1 } }] }]),
    { spend: 1.5, clicks: 3, impressions: 40, conversions: 1 },
  );
  assert.deepEqual(normalizeGoogleAdsMetrics([]), { spend: null, clicks: null, impressions: null, conversions: null });
});
