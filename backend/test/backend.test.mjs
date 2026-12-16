import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.mjs";
import { loadConfig } from "../src/config.mjs";
import { buildAuthorizeUrl, normalizeOrganizationMetrics } from "../src/linkedin.mjs";
import { RateLimiter, redact, safeEqual } from "../src/security.mjs";
import { Store } from "../src/store.mjs";
import { PRIMARY_OWNER_EMAIL, authenticateCorporateUser, dedupeCorporateUsers, hashPassword, normalizeCorporateUser, canViewChannel } from "../src/users.mjs";

const encryptionKey = randomBytes(32).toString("base64");

function makeConfig(overrides = {}) {
  return loadConfig({
    ADMIN_API_KEY: "admin-test-key",
    VIEWER_API_KEYS: "viewer-key:micheleto-growth",
    TOKEN_ENCRYPTION_KEY: encryptionKey,
    LINKEDIN_CLIENT_ID: "client-id",
    LINKEDIN_CLIENT_SECRET: "client-secret",
    LINKEDIN_REDIRECT_URI: "https://api.example.com/auth/linkedin/callback",
    DATA_DIR: mkdtempSync(join(tmpdir(), "sinal-backend-")),
    ...overrides,
  });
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

test("safeEqual e redact protegem segredos", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("", ""), false);
  const logged = redact("access_token=segredo123 Bearer abc.def client_secret: xyz");
  assert.ok(!logged.includes("segredo123"));
  assert.ok(!logged.includes("abc.def"));
  assert.ok(!logged.includes("xyz"));
});

test("rate limiter bloqueia excesso", () => {
  const limiter = new RateLimiter({ limit: 2, windowMs: 60_000 });
  assert.equal(limiter.check("ip", 0).ok, true);
  assert.equal(limiter.check("ip", 1).ok, true);
  assert.equal(limiter.check("ip", 2).ok, false);
  assert.equal(limiter.check("ip", 61_000).ok, true);
});

test("tokens são criptografados em repouso", async () => {
  const config = makeConfig();
  const store = new Store(config.dataDir, config.tokenEncryptionKey);
  store.saveConnection({ accessToken: "token-secreto", memberName: "Guilherme" });
  const loaded = store.loadConnection();
  assert.equal(loaded.accessToken, "token-secreto");
  const { readFileSync } = await import("node:fs");
  const rawFile = readFileSync(join(config.dataDir, "connection.json"), "utf8");
  assert.ok(!rawFile.includes("token-secreto"));
  assert.ok(rawFile.includes("Guilherme"));
});

test("authorize URL usa OAuth oficial com state e escopos", () => {
  const url = new URL(buildAuthorizeUrl(makeConfig(), "estado-aleatorio"));
  assert.equal(url.origin + url.pathname, "https://www.linkedin.com/oauth/v2/authorization");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("state"), "estado-aleatorio");
  assert.equal(url.searchParams.get("scope"), "openid profile email");
});

test("normalização mantém ausência como null, nunca zero inventado", () => {
  const metrics = normalizeOrganizationMetrics({});
  assert.equal(metrics.impressions, null);
  assert.equal(metrics.followers, null);
  const filled = normalizeOrganizationMetrics({
    shareStatistics: { elements: [{ totalShareStatistics: { impressionCount: 188, likeCount: 0 } }] },
  });
  assert.equal(filled.impressions, 188);
  assert.equal(filled.likes, 0);
});

test("API exige autenticação e autorização por empresa", async () => {
  await withServer(makeConfig(), fetch, async (base) => {
    const anon = await fetch(`${base}/api/metrics/linkedin`);
    assert.equal(anon.status, 401);

    const viewerOk = await fetch(`${base}/api/metrics/linkedin?brand=micheleto-growth`, {
      headers: { "x-api-key": "viewer-key" },
    });
    assert.equal(viewerOk.status, 200);
    assert.equal(viewerOk.headers.get("x-frame-options"), "DENY");

    const viewerForbidden = await fetch(`${base}/api/metrics/linkedin?brand=sinal`, {
      headers: { "x-api-key": "viewer-key" },
    });
    assert.equal(viewerForbidden.status, 403);

    const viewerAdminRoute = await fetch(`${base}/auth/linkedin/start`, {
      method: "POST",
      headers: { "x-api-key": "viewer-key" },
    });
    assert.equal(viewerAdminRoute.status, 403);

    const unknownBrand = await fetch(`${base}/api/metrics/linkedin?brand=../etc`, {
      headers: { "x-api-key": "admin-test-key" },
    });
    assert.equal(unknownBrand.status, 400);
  });
});

test("fluxo OAuth completo com LinkedIn simulado grava snapshot real da API", async () => {
  const fetchImpl = async (url) => {
    const json = (body) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    if (String(url).includes("/oauth/v2/accessToken")) {
      return json({ access_token: "tok", expires_in: 3600, scope: "openid profile email" });
    }
    if (String(url).includes("/v2/userinfo")) {
      return json({ sub: "123", name: "Guilherme Micheleto", email: "g@example.com" });
    }
    if (String(url).includes("organizationAcls")) {
      return json({ elements: [{ organization: "urn:li:organization:106947991" }] });
    }
    if (String(url).includes("organizationalEntityShareStatistics")) {
      return json({
        elements: [{ totalShareStatistics: { impressionCount: 188, likeCount: 3, commentCount: 1 } }],
      });
    }
    return json({ elements: [] });
  };

  await withServer(makeConfig(), fetchImpl, async (base, store) => {
    const start = await fetch(`${base}/auth/linkedin/start`, {
      method: "POST",
      headers: { "x-api-key": "admin-test-key" },
    });
    assert.equal(start.status, 200);
    const { authorizeUrl } = await start.json();
    const state = new URL(authorizeUrl).searchParams.get("state");

    const badCallback = await fetch(`${base}/auth/linkedin/callback?code=x&state=errado`, {
      redirect: "manual",
    });
    assert.equal(badCallback.status, 400);

    const callback = await fetch(
      `${base}/auth/linkedin/callback?code=abc&state=${encodeURIComponent(state)}`,
      { redirect: "manual" },
    );
    assert.equal(callback.status, 302);
    assert.equal(store.loadConnection().accessToken, "tok");

    // state é de uso único
    const replay = await fetch(
      `${base}/auth/linkedin/callback?code=abc&state=${encodeURIComponent(state)}`,
      { redirect: "manual" },
    );
    assert.equal(replay.status, 400);

    const sync = await fetch(`${base}/api/sync/linkedin`, {
      method: "POST",
      headers: { "x-api-key": "admin-test-key" },
    });
    assert.equal(sync.status, 200);

    const metrics = await fetch(`${base}/api/metrics/linkedin?brand=micheleto-growth`, {
      headers: { "x-api-key": "viewer-key" },
    });
    const body = await metrics.json();
    assert.equal(body.snapshot.source, "linkedin_api_official");
    assert.equal(body.snapshot.metrics.impressions, 188);
    assert.equal(body.snapshot.metrics.likes, 3);
  });
});

test("login corporativo individual com papéis, sessão e logout", async () => {
  const { hashPassword } = await import("../src/users.mjs");
  const users = [
    { id: "guilherme", name: "Guilherme Micheleto", email: "guilherme@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-teste-forte") },
    { id: "vp", name: "VP Marketing", email: "vp@empresa.com", role: "vp-marketing", brands: ["*"], passwordHash: hashPassword("outra-senha-forte") },
  ];
  const config = makeConfig({ SESSION_SECRET: "segredo-de-teste-com-32-caracteres!!", CORPORATE_USERS_JSON: JSON.stringify(users) });
  await withServer(config, fetch, async (base) => {
    const wrong = await fetch(`${base}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "guilherme@empresa.com", password: "errada" }) });
    assert.equal(wrong.status, 401);
    const ok = await fetch(`${base}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "guilherme@empresa.com", password: "senha-teste-forte" }) });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.equal(data.user.role, "owner");
    assert.equal(data.user.roleLabel, "Dono");
    assert.ok(!JSON.stringify(data).includes("passwordHash"));
    const cookie = ok.headers.get("set-cookie");
    assert.ok(cookie.includes("HttpOnly") && cookie.includes("Secure") && cookie.includes("SameSite=Lax"));
    const me = await fetch(`${base}/auth/me`, { headers: { cookie: cookie.split(";")[0] } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.id, "guilherme");
    const anon = await fetch(`${base}/auth/me`);
    assert.equal(anon.status, 401);
    const out = await fetch(`${base}/auth/logout`, { method: "POST" });
    assert.ok(out.headers.get("set-cookie").includes("Max-Age=0"));
  });
  // Sem SESSION_SECRET/usuários, login fica fechado (fail-closed).
  await withServer(makeConfig(), fetch, async (base) => {
    const res = await fetch(`${base}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "a@b.com", password: "x" }) });
    assert.equal(res.status, 503);
  });
});

test("contas da holding: admin cria produção/exportação, coadmin não cria admin", async () => {
  const config = makeConfig({ SESSION_SECRET: "segredo-de-sessao-teste-123456" });
  await withServer(config, fetch, async (base, store) => {
    const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
    const holding = await post("/auth/holding", { holdingName: "Micheleto Company", name: "Guilherme Micheleto", email: "guilherme@empresa.com", password: "senha-admin-forte-123", role: "owner" });
    assert.equal(holding.status, 201);
    const adminData = await holding.json();
    assert.equal(adminData.user.accessLevel, "admin");
    assert.equal(adminData.user.holdingId, "micheleto-company");
    assert.ok(!JSON.stringify(adminData).includes("passwordHash"));
    const adminCookie = holding.headers.get("set-cookie").split(";")[0];

    const again = await post("/auth/holding", { holdingName: "Outra", name: "Outro", email: "outro@empresa.com", password: "senha-admin-forte-123" });
    assert.equal(again.status, 409);

    const production = await post("/api/accounts", { name: "Ana Produção", email: "ana@empresa.com", password: "senha-producao-123", role: "channel-coordinator", accessLevel: "production", brands: ["*"], channels: ["midias"] }, adminCookie);
    assert.equal(production.status, 201);
    const prod = (await production.json()).account;
    assert.equal(prod.accessLevel, "production");
    assert.equal(prod.holdingId, "micheleto-company");

    const exporter = await post("/api/accounts", { name: "Bia Exporta", email: "bia@empresa.com", password: "senha-exporta-1234", role: "channel-manager", accessLevel: "exporter", brands: ["sinal"], channels: ["midias"] }, adminCookie);
    assert.equal(exporter.status, 201);

    const coAdmin = await post("/api/accounts", { name: "Diretor", email: "diretor@empresa.com", password: "senha-diretor-1234", role: "marketing-director", accessLevel: "co-admin", brands: ["*"], channels: ["*"] }, adminCookie);
    assert.equal(coAdmin.status, 201);
    const coLogin = await post("/auth/login", { email: "diretor@empresa.com", password: "senha-diretor-1234" });
    assert.equal(coLogin.status, 200);
    const coCookie = coLogin.headers.get("set-cookie").split(";")[0];
    const forbidden = await post("/api/accounts", { name: "Novo Admin", email: "novo@empresa.com", password: "senha-novo-admin-12", role: "ceo", accessLevel: "admin", brands: ["*"], channels: ["*"] }, coCookie);
    assert.equal(forbidden.status, 403);
    const viewerByCo = await post("/api/accounts", { name: "Vê Email", email: "ve@empresa.com", password: "senha-visualiza-12", role: "channel-coordinator", accessLevel: "viewer", brands: ["sinal"], channels: ["email"] }, coCookie);
    assert.equal(viewerByCo.status, 201);

    const prodLogin = await post("/auth/login", { email: "ana@empresa.com", password: "senha-producao-123" });
    assert.equal(prodLogin.status, 200);
    const prodCookie = prodLogin.headers.get("set-cookie").split(";")[0];
    const listForbidden = await fetch(`${base}/api/accounts`, { headers: { cookie: prodCookie } });
    assert.equal(listForbidden.status, 403);

    const list = await fetch(`${base}/api/accounts`, { headers: { cookie: adminCookie } });
    assert.equal(list.status, 200);
    const accounts = (await list.json()).accounts;
    assert.equal(accounts.length, 5);
    assert.ok(accounts.every((a) => a.holdingId === "micheleto-company" && !("passwordHash" in a)));

    const deactivate = await fetch(`${base}/api/accounts/${prod.id}`, { method: "PATCH", headers: { "content-type": "application/json", cookie: adminCookie }, body: JSON.stringify({ active: false }) });
    assert.equal(deactivate.status, 200);
    const prodLoginOff = await post("/auth/login", { email: "ana@empresa.com", password: "senha-producao-123" });
    assert.equal(prodLoginOff.status, 401);

    const { readFileSync } = await import("node:fs");
    const raw = readFileSync(join(config.dataDir, "accounts.json"), "utf8");
    assert.ok(!raw.includes("senha-producao-123"));
    assert.ok(raw.includes("scrypt$"));
    assert.ok(store.loadAccounts().length >= 5);
  });
});

test("rotas /api/* da Vercel e aliases funcionam na mesma origem", async () => {
  const { canonicalPath } = await import("../src/app.mjs");
  assert.equal(canonicalPath("/api/auth/login"), "/auth/login");
  assert.equal(canonicalPath("/api/auth/linkedin/callback"), "/auth/linkedin/callback");
  assert.equal(canonicalPath("/api/accounts"), "/api/accounts");
  assert.equal(canonicalPath("/accounts"), "/api/accounts");
  assert.equal(canonicalPath("/api/health"), "/health");
  assert.equal(canonicalPath("/api/cron/linkedin"), "/cron/linkedin");
  const config = makeConfig({ SESSION_SECRET: "segredo-de-teste-longo" });
  await withServer(config, fetch, async (base) => {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    const login = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "a@b.com", password: "x" }),
    });
    assert.equal(login.status, 409); // variáveis ativas, falta conta do Dono
    const status = await (await fetch(`${base}/api/auth/status`)).json();
    assert.equal(status.loginConfigured, true);
    assert.equal(status.needsOwnerAccount, true);
    assert.equal(status.primaryOwnerEmail, "micheleto.ux@outlook.com");
  });
});

test("state OAuth assinado valida entre instâncias e recusa adulteração", async () => {
  const { signedState, verifySignedState } = await import("../src/security.mjs");
  const state = signedState("segredo-do-ambiente", 60_000);
  assert.equal(verifySignedState(state, "segredo-do-ambiente"), true);
  assert.equal(verifySignedState(state, "outro-segredo"), false);
  assert.equal(verifySignedState(`${state}x`, "segredo-do-ambiente"), false);
  assert.equal(verifySignedState(signedState("s", -1), "s"), false);
});

test("cron exige CRON_SECRET ou admin, fail-closed", async () => {
  const config = makeConfig({ CRON_SECRET: "cron-segredo-teste" });
  const fetchImpl = async () => { throw new Error("sem rede no teste"); };
  await withServer(config, fetchImpl, async (base) => {
    const anon = await fetch(`${base}/api/cron/linkedin`);
    assert.equal(anon.status, 401);
    const wrong = await fetch(`${base}/api/cron/linkedin`, { headers: { authorization: "Bearer errado" } });
    assert.equal(wrong.status, 401);
  });
});

test("config Vercel: mesma origem, redirect LinkedIn e /tmp efêmero", () => {
  const config = loadConfig({ VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "sinal-tawny.vercel.app" });
  assert.equal(config.frontendOrigin, "https://sinal-tawny.vercel.app");
  assert.equal(config.linkedin.redirectUri, "https://sinal-tawny.vercel.app/api/auth/linkedin/callback");
  assert.equal(config.dataDir, "/tmp/sinal-data");
  assert.equal(config.trustProxy, true);
});

test("escopo fail-closed: gestor sem canais não vê nada, dono mantém visão total", () => {
  const gestor = normalizeCorporateUser({ id: "g", role: "channel-manager", brands: [], channels: [] });
  assert.deepEqual(gestor.channels, []);
  assert.equal(canViewChannel(gestor, "linkedin"), false);
  const dono = normalizeCorporateUser({ id: "d", role: "owner" });
  assert.deepEqual(dono.channels, ["*"]);
});

test("conta única do Dono: alias antigo vira principal sem duplicar", () => {
  const hash = hashPassword("senha-teste-forte-123");
  const accounts = dedupeCorporateUsers([
    { id: "antiga", name: "Guilherme Micheleto", email: "micheleto.mkt@outlook.com", role: "owner", passwordHash: hashPassword("outra-senha-forte-123") },
    { id: "principal", name: "Guilherme Micheleto", email: PRIMARY_OWNER_EMAIL, role: "owner", passwordHash: hash },
    { id: "seed", name: "Guilherme Micheleto", email: "guilherme@micheleto.company", role: "owner", passwordHash: hashPassword("seed-senha-forte-123") },
  ]);
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].email, PRIMARY_OWNER_EMAIL);
  assert.equal(accounts[0].role, "owner");
  assert.equal(accounts[0].accessLevel, "admin");
  assert.ok(authenticateCorporateUser(accounts, PRIMARY_OWNER_EMAIL, "senha-teste-forte-123"));
});
