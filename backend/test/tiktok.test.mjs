import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import {
  buildTikTokAuthorizeUrl,
  normalizeTikTokUser,
  normalizeTikTokVideos,
} from "../src/tiktok.mjs";
import { Store } from "../src/store.mjs";

const encryptionKey = randomBytes(32).toString("base64");
const ADMIN = "admin-key-com-mais-de-32-caracteres-ok";

function makeConfig(overrides = {}) {
  return loadConfig({
    ADMIN_API_KEY: ADMIN,
    TOKEN_ENCRYPTION_KEY: encryptionKey,
    TIKTOK_CLIENT_KEY: "tiktok-client-key",
    TIKTOK_CLIENT_SECRET: "tiktok-client-secret",
    TIKTOK_REDIRECT_URI: "https://sinal-tawny.vercel.app/api/auth/tiktok/callback",
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-tiktok-")),
    ...overrides,
  });
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeTikTok() {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const u = String(url);
    calls.push({ url: u, options });
    if (u.includes("/v2/oauth/token/")) {
      const body = new URLSearchParams(String(options.body));
      if (body.get("grant_type") === "refresh_token") {
        assert.equal(body.get("refresh_token"), "refresh-token-456");
        return json({
          access_token: "access-token-novo",
          expires_in: 86400,
          refresh_token: "refresh-token-novo",
          refresh_expires_in: 31536000,
          open_id: "open-123",
          scope: "user.info.basic,user.info.stats,video.list",
          token_type: "Bearer",
        });
      }
      // Código decodificado antes da troca, credenciais só no servidor.
      assert.equal(body.get("code"), "abc*xyz");
      assert.equal(body.get("client_key"), "tiktok-client-key");
      assert.equal(
        body.get("redirect_uri"),
        "https://sinal-tawny.vercel.app/api/auth/tiktok/callback",
      );
      return json({
        access_token: "access-token-123",
        expires_in: 86400,
        refresh_token: "refresh-token-456",
        refresh_expires_in: 31536000,
        open_id: "open-123",
        scope: "user.info.basic,user.info.stats,video.list",
        token_type: "Bearer",
      });
    }
    if (u.includes("/v2/oauth/revoke/")) {
      const body = new URLSearchParams(String(options.body));
      assert.ok(["access-token-123", "access-token-novo"].includes(body.get("access_token")));
      return json({ error: { code: "ok", message: "", log_id: "1" } });
    }
    if (u.includes("/v2/user/info/")) {
      assert.ok(
        u.includes(
          "fields=open_id,display_name,follower_count,following_count,likes_count,video_count",
        ),
      );
      assert.match(options.headers.authorization, /^Bearer access-token-/);
      return json({
        data: {
          user: {
            open_id: "open-123",
            display_name: "Sinal no TikTok",
            follower_count: 0,
            // following_count ausente de propósito: Sem dado, nunca zero.
            likes_count: 50,
            video_count: 2,
          },
        },
        error: { code: "ok", message: "", log_id: "2" },
      });
    }
    if (u.includes("/v2/video/list/")) {
      assert.ok(u.includes("fields=id,view_count,like_count,comment_count,share_count"));
      assert.deepEqual(JSON.parse(options.body), { max_count: 20 });
      assert.match(options.headers.authorization, /^Bearer access-token-/);
      return json({
        data: {
          videos: [
            { id: "v1", view_count: 100, like_count: 10, comment_count: 3, share_count: 1 },
            { id: "v2", view_count: 0, like_count: 5, comment_count: 0, share_count: 2 },
          ],
          cursor: 0,
          has_more: false,
        },
        error: { code: "ok", message: "", log_id: "3" },
      });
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
  try {
    await run(base, store);
  } finally {
    server.close();
  }
}

const adminHeaders = { "x-api-key": ADMIN, "content-type": "application/json" };

async function connectBrand(base, brand) {
  const start = await (
    await fetch(`${base}/auth/tiktok/start`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ brand }),
    })
  ).json();
  const state = new URL(start.authorizeUrl).searchParams.get("state");
  // Código volta codificado duas vezes na URL; a troca decodifica.
  const callback = await fetch(
    `${base}/auth/tiktok/callback?code=abc%252Axyz&state=${encodeURIComponent(state)}`,
    { redirect: "manual" },
  );
  assert.equal(callback.status, 302);
  assert.ok(callback.headers.get("location").includes("tiktok=conectado"));
}

test("URL oficial do TikTok e normalização sem zero inventado", () => {
  const url = new URL(buildTikTokAuthorizeUrl(makeConfig(), "state-abc"));
  assert.equal(url.hostname, "www.tiktok.com");
  assert.equal(url.pathname, "/v2/auth/authorize/");
  assert.equal(url.searchParams.get("client_key"), "tiktok-client-key");
  assert.equal(url.searchParams.get("scope"), "user.info.basic,user.info.stats,video.list");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(
    url.searchParams.get("redirect_uri"),
    "https://sinal-tawny.vercel.app/api/auth/tiktok/callback",
  );
  assert.equal(url.searchParams.get("state"), "state-abc");

  const user = normalizeTikTokUser({ data: { user: { follower_count: 0 } } });
  assert.equal(user.followers, 0); // zero explícito fica zero
  assert.equal(user.following, null); // ausente é Sem dado
  assert.deepEqual(normalizeTikTokUser({}), {
    openId: null,
    displayName: null,
    followers: null,
    following: null,
    likes: null,
    videos: null,
  });

  // Soma só dos vídeos retornados; campo ausente em um vídeo zera a soma
  // daquele campo para Sem dado, sem tratar ausência como zero.
  assert.deepEqual(
    normalizeTikTokVideos({
      data: {
        videos: [
          { view_count: 10, like_count: 1, comment_count: 0, share_count: 2 },
          { view_count: 5, comment_count: 1, share_count: 0 },
        ],
      },
    }),
    { videosRead: 2, views: 15, likes: null, comments: 1, shares: 2 },
  );
  assert.deepEqual(normalizeTikTokVideos({ data: { videos: [] } }), {
    videosRead: 0,
    views: null,
    likes: null,
    comments: null,
    shares: null,
  });
  assert.deepEqual(normalizeTikTokVideos({}), {
    videosRead: null,
    views: null,
    likes: null,
    comments: null,
    shares: null,
  });
});

test("sem ativação do TikTok, Conectar responde ativação pendente, nunca conectado", async () => {
  const config = makeConfig({ TIKTOK_CLIENT_KEY: "", TIKTOK_CLIENT_SECRET: "" });
  assert.ok(config.missingForTikTok.includes("TIKTOK_CLIENT_KEY"));
  await withServer(config, fakeTikTok().fetchImpl, async (base) => {
    const res = await fetch(`${base}/auth/tiktok/start`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ brand: "sinal" }),
    });
    assert.equal(res.status, 503);
    const status = await (
      await fetch(`${base}/api/tiktok/status?brand=sinal`, { headers: adminHeaders })
    ).json();
    assert.equal(status.tiktok.configured, false);
    assert.equal(status.tiktok.connected, false);
    const metrics = await (
      await fetch(`${base}/api/metrics/tiktok?brand=sinal`, { headers: adminHeaders })
    ).json();
    assert.equal(metrics.connected, false);
    assert.equal(metrics.snapshot, null);
  });
});

test("fluxo completo: conectar, ler dado real, renovar, cron e desconectar zerando só a empresa", async () => {
  const config = makeConfig();
  const { fetchImpl, calls } = fakeTikTok();
  await withServer(config, fetchImpl, async (base, store) => {
    await connectBrand(base, "sinal");
    await connectBrand(base, "binah");

    // Tokens nunca em texto puro no disco.
    const raw = readFileSync(join(config.dataDir, "provider-connections.json"), "utf8");
    assert.ok(!raw.includes("access-token-123") && !raw.includes("refresh-token-456"));

    const status = await (
      await fetch(`${base}/api/tiktok/status?brand=sinal`, { headers: adminHeaders })
    ).json();
    assert.equal(status.tiktok.configured, true);
    assert.equal(status.tiktok.connected, true);
    assert.equal(status.tiktok.accountName, "Sinal no TikTok");
    assert.ok(!JSON.stringify(status).includes("access-token"));

    // Primeira leitura já veio no retorno da conexão, com fonte e hora.
    const metrics = await (
      await fetch(`${base}/api/metrics/tiktok?brand=sinal`, { headers: adminHeaders })
    ).json();
    assert.equal(metrics.connected, true);
    assert.equal(metrics.snapshot.source, "API oficial do TikTok");
    assert.ok(metrics.snapshot.fetchedAt);
    assert.equal(metrics.snapshot.metrics.tiktok.followers, 0);
    assert.equal(metrics.snapshot.metrics.tiktok.following, null);
    assert.equal(metrics.snapshot.metrics.tiktok.likes, 50);
    assert.equal(metrics.snapshot.metrics.tiktok.videosRead, 2);
    assert.equal(metrics.snapshot.metrics.tiktok.recentViews, 100);
    assert.equal(metrics.snapshot.metrics.tiktok.recentLikes, 15);
    assert.equal(metrics.snapshot.metrics.tiktok.recentComments, 3);
    assert.equal(metrics.snapshot.metrics.tiktok.recentShares, 3);

    // Isolamento: empresa sem conexão segue sem número.
    const other = await (
      await fetch(`${base}/api/tiktok/status?brand=nexo`, { headers: adminHeaders })
    ).json();
    assert.equal(other.tiktok.connected, false);

    // Access token vencido renova pelo refresh antes de ler.
    const connection = await store.loadProviderConnection("tiktok", "sinal");
    await store.saveProviderConnection("tiktok", "sinal", {
      ...connection,
      expiresAt: Date.now() - 1000,
    });
    const synced = await (
      await fetch(`${base}/api/sync/tiktok`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ brand: "sinal" }),
      })
    ).json();
    assert.equal(synced.ok, true);
    assert.equal(synced.snapshot.metrics.tiktok.recentViews, 100);
    const refreshed = await store.loadProviderConnection("tiktok", "sinal");
    assert.equal(refreshed.accessToken, "access-token-novo");
    assert.equal(refreshed.refreshToken, "refresh-token-novo");

    // Cron diário existente inclui o TikTok das empresas conectadas.
    const cron = await (await fetch(`${base}/cron/google`, { headers: adminHeaders })).json();
    assert.equal(cron.results["tiktok:sinal"], "ok");
    assert.equal(cron.results["tiktok:binah"], "ok");
    assert.equal(cron.results["tiktok:nexo"], "not_connected");

    // Desconectar revoga no TikTok e zera só esta empresa.
    const disconnected = await (
      await fetch(`${base}/api/disconnect/tiktok`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ brand: "sinal" }),
      })
    ).json();
    assert.equal(disconnected.connected, false);
    assert.equal(disconnected.revoked, true);
    assert.ok(calls.some((c) => c.url.includes("/v2/oauth/revoke/")));
    const after = await (
      await fetch(`${base}/api/metrics/tiktok?brand=sinal`, { headers: adminHeaders })
    ).json();
    assert.equal(after.connected, false);
    assert.equal(after.snapshot, null);
    const binah = await (
      await fetch(`${base}/api/tiktok/status?brand=binah`, { headers: adminHeaders })
    ).json();
    assert.equal(binah.tiktok.connected, true);
  });
});
