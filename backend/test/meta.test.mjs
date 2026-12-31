import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { buildMetaAuthorizeUrl, normalizeMetaAdsMetrics, normalizeMetaPages } from "../src/meta.mjs";
import { Store } from "../src/store.mjs";

const encryptionKey = randomBytes(32).toString("base64");
const ADMIN = "admin-key-com-mais-de-32-caracteres-ok";

function makeConfig(overrides = {}) {
  return loadConfig({
    ADMIN_API_KEY: ADMIN,
    TOKEN_ENCRYPTION_KEY: encryptionKey,
    META_APP_ID: "meta-app-id",
    META_APP_SECRET: "meta-app-secret",
    META_REDIRECT_URI: "https://sinal-tawny.vercel.app/api/auth/meta/callback",
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-meta-")),
    ...overrides,
  });
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeMeta() {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.includes("/oauth/access_token") && u.includes("fb_exchange_token")) {
      return json({ access_token: "long-token-789", expires_in: 5184000 });
    }
    if (u.includes("/oauth/access_token")) return json({ access_token: "short-token-123", expires_in: 3600 });
    if (u.includes("/me/permissions")) return json({ success: true });
    if (u.includes("/me/accounts")) {
      return json({ data: [{ id: "111", name: "Sinal Página", instagram_business_account: { id: "222", username: "sinal.app" } }] });
    }
    if (u.includes("/me/businesses") || u.includes("/debug_token")) return json({ data: [] });
    if (u.includes("/me/adaccounts")) return json({ data: [{ id: "act_333", name: "Sinal Ads", currency: "BRL" }] });
    if (u.includes("/me?")) return json({ id: "999", name: "Dono", email: "dono@exemplo.com" });
    if (u.includes("/111?") && u.includes("access_token=long-token-789") && u.includes("fields=access_token")) {
      return json({ access_token: "page-token-456" });
    }
    if (u.includes("/111?")) return json({ followers_count: 120, fan_count: 100 });
    if (u.includes("/222/insights")) return json({ data: [{ values: [{ value: 10 }, { value: 15 }] }] });
    if (u.includes("/222?")) return json({ followers_count: 80, media_count: 12 });
    if (u.includes("/act_333/insights")) {
      return json({ data: [{ spend: "150.50", clicks: "30", impressions: "1000", actions: [{ action_type: "lead", value: "4" }] }] });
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

test("URL oficial da Meta e normalização sem zero inventado", () => {
  const url = new URL(buildMetaAuthorizeUrl(makeConfig(), "state-abc"));
  assert.equal(url.hostname, "www.facebook.com");
  assert.ok(url.searchParams.get("scope").includes("instagram_manage_insights"));
  assert.equal(url.searchParams.get("config_id"), null);

  const businessUrl = new URL(buildMetaAuthorizeUrl(
    makeConfig({ META_LOGIN_CONFIG_ID: "config-123" }), "state-abc",
  ));
  assert.equal(businessUrl.searchParams.get("config_id"), "config-123");
  assert.equal(businessUrl.searchParams.get("override_default_response_type"), "true");
  assert.equal(businessUrl.searchParams.get("response_type"), "code");
  assert.equal(businessUrl.searchParams.get("scope"), null);
  // Insights vazio com sucesso = nenhuma entrega no período, zero real.
  assert.deepEqual(normalizeMetaAdsMetrics({ data: [] }), {
    spend: 0, clicks: 0, impressions: 0, conversions: 0,
  });
  assert.equal(normalizeMetaPages({ data: [{ id: "x" }] }).length, 0);
});

test("sem ativação da Meta, Conectar responde ativação pendente, nunca conectado", async () => {
  const config = makeConfig({ META_APP_ID: "", META_APP_SECRET: "" });
  assert.ok(config.missingForMeta.includes("META_APP_ID"));
  await withServer(config, fakeMeta().fetchImpl, async (base) => {
    const res = await fetch(`${base}/auth/meta/start`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "sinal" }),
    });
    assert.equal(res.status, 503);
    const status = await (await fetch(`${base}/api/meta/status?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(status.meta.configured, false);
    assert.equal(status.meta.connected, false);
  });
});

test("fluxo completo: conectar, escolher contas, dado real e desconectar zerando", async () => {
  const config = makeConfig();
  const { fetchImpl } = fakeMeta();
  await withServer(config, fetchImpl, async (base) => {
    const start = await (await fetch(`${base}/auth/meta/start`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "sinal" }),
    })).json();
    const state = new URL(start.authorizeUrl).searchParams.get("state");
    const callback = await fetch(`${base}/auth/meta/callback?code=abc&state=${encodeURIComponent(state)}`, { redirect: "manual" });
    assert.equal(callback.status, 302);
    assert.ok(callback.headers.get("location").includes("meta=conectado"));

    // Token nunca em texto puro no disco, e token de página nunca guardado.
    const raw = readFileSync(join(config.dataDir, "provider-connections.json"), "utf8");
    assert.ok(!raw.includes("long-token-789") && !raw.includes("page-token-456"));

    const options = await (await fetch(`${base}/api/meta/options?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(options.options.facebook[0].name, "Sinal Página");
    assert.equal(options.options.instagram[0].name, "@sinal.app");
    assert.equal(options.options.metaAds[0].id, "act_333");
    assert.ok(!JSON.stringify(options).includes("page-token"));

    const bad = await fetch(`${base}/api/meta/select`, {
      method: "POST", headers: adminHeaders,
      body: JSON.stringify({ brand: "sinal", pageId: "999" }),
    });
    assert.equal(bad.status, 400);

    const selected = await (await fetch(`${base}/api/meta/select`, {
      method: "POST", headers: adminHeaders,
      body: JSON.stringify({ brand: "sinal", instagramId: "222", adAccountId: "act_333" }),
    })).json();
    assert.equal(selected.selection.pageId, "111");
    assert.equal(selected.snapshot.metrics.facebook.followers, 120);
    assert.equal(selected.snapshot.metrics.instagram.reach28d, 25);
    assert.equal(selected.snapshot.metrics.metaAds.spend, 150.5);
    assert.equal(selected.snapshot.metrics.metaAds.conversions, 4);
    assert.equal(selected.snapshot.source, "API oficial da Meta");

    // Isolamento: outra empresa segue sem conexão e sem número.
    const other = await (await fetch(`${base}/api/meta/status?brand=binah`, { headers: adminHeaders })).json();
    assert.equal(other.meta.connected, false);

    const disconnected = await (await fetch(`${base}/api/disconnect/meta`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "sinal" }),
    })).json();
    assert.equal(disconnected.connected, false);
    assert.equal(disconnected.revoked, true);
    const after = await (await fetch(`${base}/api/metrics/meta?brand=sinal`, { headers: adminHeaders })).json();
    assert.equal(after.connected, false);
    assert.equal(after.snapshot, null);
  });
});

test("Página de portefólio aparece mesmo com /me/accounts vazio", async () => {
  const { listMetaPages } = await import("../src/meta.mjs");
  const config = makeConfig();
  // Caso Micheleto Growth: /me/accounts vazio (sem papel direto), Página só
  // no portefólio; debug_token traz o ID autorizado na tela da Meta.
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes("/me/accounts")) return json({ data: [] });
    if (u.includes("/me/businesses")) return json({ data: [{ id: "777", name: "Micheleto Company" }] });
    if (u.includes("/777/owned_pages")) {
      return json({ data: [{ id: "888", name: "Micheleto Growth", instagram_business_account: { id: "999", username: "micheleto.growth" } }] });
    }
    if (u.includes("/777/client_pages")) return json({ error: { type: "OAuthException", code: 200, message: "sem permissão" } }, 400);
    if (u.includes("/debug_token")) {
      return json({ data: { granular_scopes: [{ scope: "pages_show_list", target_ids: ["888"] }] } });
    }
    throw new Error(`fetch inesperado: ${u}`);
  };
  const pages = await listMetaPages(config, "token-do-usuario", fetchImpl);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].name, "Micheleto Growth");
  assert.equal(pages[0].instagram.name, "@micheleto.growth");
  assert.ok(!JSON.stringify(pages).includes("token-do-usuario"));
});

test("conta de anúncios de portefólio, única autorizada, entra sozinha", async () => {
  const config = makeConfig();
  // Caso Micheleto Growth: /me/adaccounts sem a conta renomeada, conta só no
  // portefólio e autorizada na tela da Meta (granular_scopes ads_read).
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes("/oauth/access_token") && u.includes("fb_exchange_token")) return json({ access_token: "long-token-ads" });
    if (u.includes("/oauth/access_token")) return json({ access_token: "short-token-ads" });
    if (u.includes("/me/adaccounts")) return json({ data: [{ id: "act_111", name: "Outra conta", currency: "BRL" }] });
    if (u.includes("/me/accounts")) return json({ data: [] });
    if (u.includes("/me/businesses")) return json({ data: [{ id: "777", name: "Micheleto Company" }] });
    if (u.includes("/777/owned_ad_accounts")) {
      return json({ data: [{ id: "783279457750826", name: "Micheleto Growth", currency: "BRL" }] });
    }
    if (u.includes("/777/client_ad_accounts") || u.includes("/777/owned_pages") || u.includes("/777/client_pages")) return json({ data: [] });
    if (u.includes("/debug_token")) {
      return json({ data: { granular_scopes: [{ scope: "ads_read", target_ids: ["783279457750826"] }] } });
    }
    if (u.includes("/act_783279457750826/insights")) return json({ data: [] });
    if (u.includes("/me?")) return json({ id: "999", name: "Guilherme Micheleto" });
    throw new Error(`fetch inesperado: ${u}`);
  };
  await withServer(config, fetchImpl, async (base) => {
    const start = await (await fetch(`${base}/auth/meta/start`, {
      method: "POST", headers: adminHeaders, body: JSON.stringify({ brand: "micheleto-growth" }),
    })).json();
    const state = new URL(start.authorizeUrl).searchParams.get("state");
    const callback = await fetch(`${base}/auth/meta/callback?code=abc&state=${encodeURIComponent(state)}`, { redirect: "manual" });
    assert.equal(callback.status, 302);

    // Sem clicar em nada: só a autorizada foi selecionada, outra conta fora.
    const status = await (await fetch(`${base}/api/meta/status?brand=micheleto-growth`, { headers: adminHeaders })).json();
    assert.equal(status.meta.selection.adAccountId, "act_783279457750826");
    assert.equal(status.meta.selection.adAccountName, "Micheleto Growth");

    const options = await (await fetch(`${base}/api/meta/options?brand=micheleto-growth`, { headers: adminHeaders })).json();
    const growth = options.options.metaAds.find((a) => a.name === "Micheleto Growth");
    assert.equal(growth.authorized, true);
    assert.equal(options.selection.adAccountId, "act_783279457750826");

    const metrics = await (await fetch(`${base}/api/metrics/meta?brand=micheleto-growth`, { headers: adminHeaders })).json();
    assert.equal(metrics.snapshot.metrics.metaAds.spend, 0);
    assert.equal(metrics.snapshot.source, "API oficial da Meta");
    assert.ok(metrics.snapshot.fetchedAt);
  });
});
