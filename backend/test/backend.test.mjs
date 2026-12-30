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
    ADMIN_API_KEY: "admin-test-key-com-mais-de-32-caracteres",
    VIEWER_API_KEYS: "viewer-key-com-mais-de-32-caracteres:micheleto-growth",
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
  await store.saveConnection({ accessToken: "token-secreto", memberName: "Guilherme" });
  const loaded = await store.loadConnection();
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
      headers: { "x-api-key": "viewer-key-com-mais-de-32-caracteres" },
    });
    assert.equal(viewerOk.status, 200);
    assert.equal(viewerOk.headers.get("x-frame-options"), "DENY");

    const viewerForbidden = await fetch(`${base}/api/metrics/linkedin?brand=sinal`, {
      headers: { "x-api-key": "viewer-key-com-mais-de-32-caracteres" },
    });
    assert.equal(viewerForbidden.status, 403);

    const viewerAdminRoute = await fetch(`${base}/auth/linkedin/start`, {
      method: "POST",
      headers: { "x-api-key": "viewer-key-com-mais-de-32-caracteres" },
    });
    assert.equal(viewerAdminRoute.status, 403);

    const unknownBrand = await fetch(`${base}/api/metrics/linkedin?brand=../etc`, {
      headers: { "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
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
      headers: { "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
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
    assert.equal((await store.loadConnection()).accessToken, "tok");

    // state é de uso único
    const replay = await fetch(
      `${base}/auth/linkedin/callback?code=abc&state=${encodeURIComponent(state)}`,
      { redirect: "manual" },
    );
    assert.equal(replay.status, 400);

    const sync = await fetch(`${base}/api/sync/linkedin`, {
      method: "POST",
      headers: { "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
    });
    assert.equal(sync.status, 200);

    const metrics = await fetch(`${base}/api/metrics/linkedin?brand=micheleto-growth`, {
      headers: { "x-api-key": "viewer-key-com-mais-de-32-caracteres" },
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
  const config = makeConfig({ SESSION_SECRET: "segredo-de-sessao-de-teste-com-32-mais" });
  await withServer(config, fetch, async (base, store) => {
    const post = (path, body, cookie) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
    const semChave = await post("/auth/holding", { holdingName: "Micheleto Company", name: "Guilherme Micheleto", email: "guilherme@empresa.com", password: "senha-admin-forte-123", role: "owner" });
    assert.equal(semChave.status, 403);
    const holding = await fetch(`${base}/auth/holding`, { method: "POST", headers: { "content-type": "application/json", "x-api-key": "admin-test-key-com-mais-de-32-caracteres" }, body: JSON.stringify({ holdingName: "Micheleto Company", name: "Guilherme Micheleto", email: "guilherme@empresa.com", password: "senha-admin-forte-123", role: "owner" }) });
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

    const coAdmin = await post("/api/accounts", { name: "Diretor", email: "diretor@empresa.com", password: "frase-forte-do-time-42", role: "marketing-director", accessLevel: "co-admin", brands: ["*"], channels: ["*"] }, adminCookie);
    assert.equal(coAdmin.status, 201);
    const coLogin = await post("/auth/login", { email: "diretor@empresa.com", password: "frase-forte-do-time-42" });
    assert.equal(coLogin.status, 200);
    const coCookie = coLogin.headers.get("set-cookie").split(";")[0];
    const forbidden = await post("/api/accounts", { name: "Novo Admin", email: "novo@empresa.com", password: "frase-forte-de-entrada-7", role: "ceo", accessLevel: "admin", brands: ["*"], channels: ["*"] }, coCookie);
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
    assert.ok((await store.loadAccounts()).length >= 5);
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
  const config = makeConfig({ SESSION_SECRET: "segredo-de-sessao-de-teste-com-32-mais" });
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
    assert.equal(status.primaryOwnerEmail, undefined);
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
  const config = makeConfig({ CRON_SECRET: "cron-segredo-de-teste-com-32-mais-caracteres" });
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

test("segurança operacional: origem externa não muta e conta desativada perde sessão", async () => {
  const { createSessionToken, verifySessionToken } = await import("../src/users.mjs");
  const inactive = normalizeCorporateUser({ id: "inativo", name: "Inativo", email: "inativo@empresa.com", role: "viewer", active: false });
  const token = createSessionToken(inactive, "segredo-teste");
  assert.equal(verifySessionToken(token, "segredo-teste", [inactive]), null);

  const config = makeConfig({ SESSION_SECRET: "segredo-de-sessao-de-teste-com-32-mais", FRONTEND_ORIGIN: "https://sinal-tawny.vercel.app" });
  await withServer(config, fetch, async (base) => {
    const blocked = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ email: "a@b.com", password: "x" }),
    });
    assert.equal(blocked.status, 403);
    assert.equal((await blocked.json()).error, "origin_not_allowed");
    const status = await (await fetch(`${base}/api/auth/status`)).json();
    assert.equal(status.persistence, undefined);
    assert.equal(status.primaryOwnerEmail, undefined);
    const detailed = await (await fetch(`${base}/api/auth/status`, { headers: { "x-api-key": "admin-test-key-com-mais-de-32-caracteres" } })).json();
    assert.equal(detailed.persistence, "local-file");
    assert.equal(typeof detailed.linkedinConfigured, "boolean");
  });
});


test("KV permanente opcional guarda contas e token criptografado", async () => {
  const { KvStore, createStore } = await import("../src/store.mjs");
  const memory = new Map();
  const fetchImpl = async (_url, init) => {
    const [cmd, key, value] = JSON.parse(init.body);
    if (cmd === "SET") memory.set(key, value);
    return new Response(JSON.stringify({ result: cmd === "GET" ? memory.get(key) ?? null : "OK" }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const kv = new KvStore({ url: "https://kv.example", token: "kv-token", encryptionKeyB64: encryptionKey, fetchImpl });
  await kv.saveAccounts([{ id: "dono", email: PRIMARY_OWNER_EMAIL }]);
  assert.equal((await kv.loadAccounts())[0].id, "dono");
  await kv.saveConnection({ accessToken: "token-kv-secreto", memberName: "Guilherme" });
  assert.equal((await kv.loadConnection()).accessToken, "token-kv-secreto");
  assert.ok(![...memory.values()].join(" ").includes("token-kv-secreto"));
  const config = loadConfig({ KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "x", TOKEN_ENCRYPTION_KEY: encryptionKey });
  assert.equal(config.persistence, "kv-permanent");
  assert.ok(createStore(config, fetchImpl) instanceof KvStore);
});

test("co-admin não escala para Dono nem concede escopo além do seu", async () => {
  const { validateAccountInput } = await import("../src/users.mjs");
  const coAdmin = normalizeCorporateUser({ id: "co", name: "Co", email: "co@empresa.com", role: "marketing-director", accessLevel: "co-admin", brands: ["sinal"], channels: ["midias"] });
  const base = { name: "Pessoa X", password: "senha-forte-12345", accessLevel: "viewer", brands: ["sinal"], channels: ["midias"] };
  assert.equal(validateAccountInput({ ...base, email: "micheleto.mkt@outlook.com", role: "channel-manager" }, { actor: coAdmin, knownBrands: ["sinal"] }), "owner_email_reserved");
  assert.equal(validateAccountInput({ ...base, email: "x@empresa.com", role: "owner" }, { actor: coAdmin, knownBrands: ["sinal"] }), "forbidden_role");
  assert.equal(validateAccountInput({ ...base, email: "x@empresa.com", role: "channel-manager", brands: ["*"] }, { actor: coAdmin, knownBrands: ["sinal"] }), "forbidden_scope");
  assert.equal(validateAccountInput({ ...base, email: "x@empresa.com", role: "channel-manager", channels: ["*"] }, { actor: coAdmin, knownBrands: ["sinal"] }), "forbidden_scope");
  assert.equal(validateAccountInput({ ...base, email: "x@empresa.com", role: "channel-manager" }, { actor: coAdmin, knownBrands: ["sinal"] }), null);
});

test("desativado no store vence ativo do ambiente e rate limiter não zera", () => {
  const hash = hashPassword("senha-forte-12345");
  const envUser = { id: "u1", name: "U", email: "u@empresa.com", role: "channel-manager", accessLevel: "viewer", brands: ["sinal"], channels: ["midias"], active: true, passwordHash: hash };
  const storedOff = { ...envUser, active: false };
  const users = dedupeCorporateUsers([envUser, storedOff]);
  assert.equal(users[0].active, false);
  assert.equal(authenticateCorporateUser(users, "u@empresa.com", "senha-forte-12345"), null);
  const limiter = new RateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 5 });
  assert.equal(limiter.check("login", 0).ok, true);
  assert.equal(limiter.check("login", 1).ok, false);
  for (let i = 0; i < 20; i++) limiter.check(`outra-${i}`, 2);
  assert.ok(limiter.hits.size <= 5);
});

test("segredo curto não configura login e KV http não vira permanente", () => {
  const weak = loadConfig({ SESSION_SECRET: "x", ADMIN_API_KEY: "curta", PERSISTENCE_MODE: "kv-permanent" });
  assert.equal(weak.sessionSecret, "");
  assert.equal(weak.adminApiKey, "");
  assert.notEqual(weak.persistence, "kv-permanent");
  const httpKv = loadConfig({ KV_REST_API_URL: "http://kv.example", KV_REST_API_TOKEN: "x" });
  assert.equal(httpKv.kv.url, "");
  assert.notEqual(httpKv.persistence, "kv-permanent");
});

test("bootstrap do Dono não reabre em KV permanente sem chave admin forte", async () => {
  const config = makeConfig({
    ADMIN_API_KEY: "curta",
    SESSION_SECRET: "sessao-teste-com-mais-de-32-caracteres",
    KV_REST_API_URL: "https://kv.example.com",
    KV_REST_API_TOKEN: "token-kv-teste",
  });
  assert.equal(config.persistence, "kv-permanent");
  assert.equal(config.adminApiKey, "");
  await withServer(config, fetch, async (base) => {
    const res = await fetch(`${base}/auth/holding`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Invasor", email: "invasor@example.com",
        password: "senha-longa-de-teste-123", holdingName: "Holding Invasora",
      }),
    });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, "bootstrap_key_required");
  });
  // Chave de leitura fraca também não configura acesso.
  const { parseViewerKeys } = await import("../src/config.mjs");
  assert.deepEqual(parseViewerKeys("fraca:sinal"), []);
  assert.equal(parseViewerKeys("viewer-key-com-mais-de-32-caracteres:sinal").length, 1);
});

test("contas corrompidas fecham com 503 e não reabrem bootstrap", async () => {
  const config = makeConfig({ SESSION_SECRET: "sessao-teste-com-mais-de-32-caracteres" });
  const { writeFileSync } = await import("node:fs");
  writeFileSync(join(config.dataDir, "accounts.json"), JSON.stringify({ dono: true }));
  await withServer(config, fetch, async (base) => {
    const status = await fetch(`${base}/auth/status`);
    assert.equal(status.status, 503);
    assert.equal((await status.json()).error, "store_corrupt");
  });
  writeFileSync(join(config.dataDir, "accounts.json"), JSON.stringify([null]));
  await withServer(config, fetch, async (base) => {
    assert.equal((await fetch(`${base}/auth/status`)).status, 503);
  });
});

test("criações concorrentes de conta não se apagam (mutex por instância)", async () => {
  const config = makeConfig({ SESSION_SECRET: "sessao-teste-com-mais-de-32-caracteres" });
  const inner = new Store(config.dataDir, config.tokenEncryptionKey);
  const slowStore = {
    loadConnection: () => inner.loadConnection(),
    saveConnection: (c) => inner.saveConnection(c),
    clearConnection: () => inner.clearConnection(),
    appendSnapshot: (b, s) => inner.appendSnapshot(b, s),
    latestSnapshot: (b) => inner.latestSnapshot(b),
    snapshotHistory: (b, l) => inner.snapshotHistory(b, l),
    loadAccounts: async () => {
      const list = await inner.loadAccounts();
      await new Promise((r) => setTimeout(r, 40));
      return list;
    },
    saveAccounts: (a) => inner.saveAccounts(a),
  };
  const server = createApp({ config, store: slowStore, fetchImpl: fetch });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const holding = await fetch(`${base}/auth/holding`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": "admin-test-key-com-mais-de-32-caracteres" },
      body: JSON.stringify({
        name: "Guilherme Micheleto", email: PRIMARY_OWNER_EMAIL,
        password: "senha-longa-de-teste-123", holdingName: "Micheleto Company",
      }),
    });
    assert.equal(holding.status, 201);
    const cookie = holding.headers.get("set-cookie").split(";")[0];
    const create = (email) =>
      fetch(`${base}/api/accounts`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          name: email, email, password: "senha-longa-de-teste-123",
          role: "channel-manager", accessLevel: "viewer", brands: ["sinal"], channels: ["email"],
        }),
      });
    const [a, b] = await Promise.all([create("a@empresa.com"), create("b@empresa.com")]);
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    const emails = (await inner.loadAccounts()).map((u) => u.email).sort();
    assert.deepEqual(emails, ["a@empresa.com", "b@empresa.com", PRIMARY_OWNER_EMAIL].sort());
  } finally {
    server.close();
  }
});

test("fetch externo leva timeout para não travar sync nem KV", async () => {
  const { fetchUserInfo } = await import("../src/linkedin.mjs");
  let seenSignal = null;
  await fetchUserInfo("token", async (_url, options) => {
    seenSignal = options.signal;
    return { ok: true, status: 200, text: async () => JSON.stringify({ name: "Guilherme" }) };
  });
  assert.ok(seenSignal instanceof AbortSignal);
  const { KvStore } = await import("../src/store.mjs");
  let kvSignal = null;
  const kv = new KvStore({
    url: "https://kv.example.com", token: "t", encryptionKeyB64: encryptionKey,
    fetchImpl: async (_url, options) => {
      kvSignal = options.signal;
      return { ok: true, status: 200, text: async () => JSON.stringify({ result: null }) };
    },
  });
  assert.deepEqual(await kv.loadAccounts(), []);
  assert.ok(kvSignal instanceof AbortSignal);
});

test("login guard bloqueia força bruta por conta+IP e sucesso limpa", async () => {
  const { LoginGuard } = await import("../src/security.mjs");
  const guard = new LoginGuard({ pairLimit: 3, accountLimit: 5, lockMs: 60_000 });
  const t = 1_000_000;
  assert.equal(guard.check("a@empresa.com", "1.2.3.4", t).ok, true);
  guard.recordFailure("a@empresa.com", "1.2.3.4", t);
  guard.recordFailure("A@empresa.com", "1.2.3.4", t);
  const locked = guard.recordFailure("a@empresa.com", "1.2.3.4", t);
  assert.equal(locked.ok, false);
  assert.ok(locked.retryAfterSeconds > 0);
  // Outro IP da mesma conta ainda entra (sem DoS fácil contra o dono),
  // até o teto por conta fechar ataque distribuído.
  assert.equal(guard.check("a@empresa.com", "5.6.7.8", t).ok, true);
  guard.recordFailure("a@empresa.com", "5.6.7.8", t);
  guard.recordFailure("a@empresa.com", "9.9.9.9", t);
  assert.equal(guard.check("a@empresa.com", "5.6.7.8", t).ok, false);
  assert.equal(guard.check("a@empresa.com", "1.2.3.4", t + 61_000).ok, true);
});

test("sessão revogada por versão morre mesmo assinada e válida", async () => {
  const { createSessionToken, verifySessionToken, validatePassword } = await import("../src/users.mjs");
  const secret = "segredo-de-teste-com-mais-de-32-caracteres";
  const user = normalizeCorporateUser({ id: "u1", name: "Ana", email: "ana@empresa.com", role: "ceo", sessionVersion: 2 });
  const token = createSessionToken(user, secret);
  assert.equal(verifySessionToken(token, secret, [user])?.id, "u1");
  const revoked = { ...user, sessionVersion: 3 };
  assert.equal(verifySessionToken(token, secret, [revoked]), null);
  assert.equal(validatePassword("curta", {}), "password_too_short");
  assert.equal(validatePassword("123456789012", {}), "password_too_common");
  assert.equal(validatePassword("ana@empresa.com-2026", { email: "ana@empresa.com" }), null);
  assert.equal(validatePassword("diretor-silva-frase-longa", { email: "diretor@empresa.com" }), "password_contains_email");
  assert.equal(validatePassword("frase longa que so eu sei 2026", { email: "ana@empresa.com", name: "Ana Silva" }), null);
});

test("conectar LinkedIn em um toque pela sessão do Sinal, retorno vinculado", async () => {
  const users = [
    { id: "dono", name: "Guilherme Micheleto", email: "guilherme@empresa.com", role: "owner", brands: ["*"], channels: ["*"], holdingId: "micheleto-company", passwordHash: hashPassword("senha-teste-forte-42") },
    { id: "leitor", name: "Leitor", email: "leitor@empresa.com", role: "channel-manager", accessLevel: "viewer", brands: ["micheleto-growth"], channels: ["linkedin"], holdingId: "micheleto-company", passwordHash: hashPassword("senha-leitor-forte-42") },
  ];
  const config = makeConfig({
    SESSION_SECRET: "segredo-de-sessao-de-teste-com-32-mais",
    CORPORATE_USERS_JSON: JSON.stringify(users),
    FRONTEND_ORIGIN: "https://sinal-tawny.vercel.app",
  });
  let revoked = false;
  const fetchImpl = async (url) => {
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    if (String(url).includes("/oauth/v2/accessToken")) return json({ access_token: "tok", expires_in: 3600, scope: "openid profile email" });
    if (String(url).includes("/oauth/v2/revoke")) { revoked = true; return json({}); }
    if (String(url).includes("/v2/userinfo")) return json({ sub: "1", name: "Guilherme Micheleto" });
    return json({ elements: [] });
  };
  await withServer(config, fetchImpl, async (base, store) => {
    const login = async (email, password) => {
      const res = await fetch(`${base}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      assert.equal(res.status, 200);
      return res.headers.get("set-cookie").split(";")[0];
    };
    const dono = await login("guilherme@empresa.com", "senha-teste-forte-42");
    const leitor = await login("leitor@empresa.com", "senha-leitor-forte-42");

    // Sem sessão não conecta; leitor vê status, mas não conecta nem desconecta.
    assert.equal((await fetch(`${base}/auth/linkedin/start`, { method: "POST", body: "{}" })).status, 401);
    assert.equal((await fetch(`${base}/api/status`, { headers: { cookie: leitor } })).status, 200);
    assert.equal((await fetch(`${base}/auth/linkedin/start`, { method: "POST", headers: { cookie: leitor, "content-type": "application/json" }, body: "{}" })).status, 403);

    const start = await fetch(`${base}/auth/linkedin/start`, { method: "POST", headers: { cookie: dono, "content-type": "application/json" }, body: "{}" });
    assert.equal(start.status, 200);
    const { authorizeUrl } = await start.json();
    const auth = new URL(authorizeUrl);
    assert.equal(auth.origin + auth.pathname, "https://www.linkedin.com/oauth/v2/authorization");
    const state = auth.searchParams.get("state");

    // Retorno em outra sessão é recusado e não conecta nada.
    const wrongSession = await fetch(`${base}/auth/linkedin/callback?code=abc&state=${encodeURIComponent(state)}`, { headers: { cookie: leitor }, redirect: "manual" });
    assert.equal(wrongSession.status, 403);

    // Novo clique, retorno na mesma sessão: conecta e volta com confirmação.
    const start2 = await fetch(`${base}/auth/linkedin/start`, { method: "POST", headers: { cookie: dono, "content-type": "application/json" }, body: "{}" });
    const state2 = new URL((await start2.json()).authorizeUrl).searchParams.get("state");
    const callback = await fetch(`${base}/auth/linkedin/callback?code=abc&state=${encodeURIComponent(state2)}`, { headers: { cookie: dono }, redirect: "manual" });
    assert.equal(callback.status, 302);
    assert.ok(callback.headers.get("location").includes("linkedin=conectado"));
    const status = await (await fetch(`${base}/api/status`, { headers: { cookie: dono } })).json();
    assert.equal(status.linkedin.connected, true);
    assert.equal(status.linkedin.memberName, "Guilherme Micheleto");
    assert.equal(status.linkedin.analyticsApproved, false);
    assert.ok(status.linkedin.connectedAt);
    // Primeira leitura já gravada no retorno do OAuth: dado real imediato,
    // sem esperar cron nem outra visita.
    const fresh = await (await fetch(`${base}/api/metrics/linkedin?brand=micheleto-growth`, { headers: { cookie: dono } })).json();
    assert.equal(fresh.connected, true);
    assert.equal(fresh.snapshot.member.name, "Guilherme Micheleto");
    assert.equal(fresh.snapshot.source, "linkedin_api_official");
    assert.equal(fresh.snapshot.analyticsApproved, false);

    // Snapshot salvo da tentativa anterior e de outra empresa (intocável).
    await store.appendSnapshot("micheleto-growth", { fetchedAt: new Date().toISOString(), source: "linkedin_api_official", metrics: { impressions: 188 } });
    await store.appendSnapshot("sinal", { fetchedAt: new Date().toISOString(), source: "outra", metrics: { impressions: 7 } });

    // Desconectar revoga no LinkedIn, limpa a conexão e zera o snapshot da
    // Micheleto Growth, sem tocar em outra empresa nem na conta do Dono.
    const disc = await fetch(`${base}/api/disconnect/linkedin`, { method: "POST", headers: { cookie: dono, "content-type": "application/json" }, body: "{}" });
    assert.equal(disc.status, 200);
    const discBody = await disc.json();
    assert.equal(discBody.revoked, true);
    assert.equal(discBody.connected, false);
    assert.ok(discBody.snapshotsRemoved >= 1);
    assert.equal(discBody.snapshot, null);
    assert.equal(revoked, true);
    const after = await (await fetch(`${base}/api/status`, { headers: { cookie: dono } })).json();
    assert.equal(after.linkedin.connected, false);
    assert.equal(after.linkedin.memberName, null);
    const metrics = await (await fetch(`${base}/api/metrics/linkedin?brand=micheleto-growth`, { headers: { cookie: dono } })).json();
    assert.equal(metrics.connected, false);
    assert.equal(metrics.snapshot, null);
    assert.equal((await store.snapshotHistory("micheleto-growth")).length, 0);
    assert.equal((await store.snapshotHistory("sinal")).length, 1);
    // Dono continua entrando: reset não apaga a conta dele no Sinal.
    await login("guilherme@empresa.com", "senha-teste-forte-42");
  });
});

test("MFA TOTP: ativar, login exige código, recuperação vale uma vez", async () => {
  const { totpCode, verifyTotp, generateTotpSecret } = await import("../src/security.mjs");
  const secret = generateTotpSecret();
  assert.equal(verifyTotp(secret, totpCode(secret)), true);
  assert.equal(verifyTotp(secret, "12345"), false);
  const users = [{ id: "dono-mfa", name: "Dono MFA", email: "dono@empresa.com", role: "owner", brands: ["*"], passwordHash: hashPassword("senha-forte-mfa-123") }];
  const config = makeConfig({ SESSION_SECRET: "segredo-de-sessao-mfa-com-32-mais!!", CORPORATE_USERS_JSON: JSON.stringify(users) });
  await withServer(config, fetch, async (base, store) => {
    const login = (body) => fetch(`${base}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const first = await login({ email: "dono@empresa.com", password: "senha-forte-mfa-123" });
    assert.equal(first.status, 200);
    const cookie = first.headers.get("set-cookie").split(";")[0];
    const setup = await fetch(`${base}/auth/mfa/setup`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ password: "senha-forte-mfa-123" }) });
    assert.equal(setup.status, 200);
    const setupData = await setup.json();
    assert.ok(setupData.otpauthUrl.startsWith("otpauth://totp/"));
    const wrongEnable = await fetch(`${base}/auth/mfa/enable`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ code: "000000" === totpCode(setupData.secret) ? "111111" : "000000" }) });
    assert.equal(wrongEnable.status, 401);
    const enable = await fetch(`${base}/auth/mfa/enable`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ code: totpCode(setupData.secret) }) });
    assert.equal(enable.status, 200);
    const enableData = await enable.json();
    assert.equal(enableData.recoveryCodes.length, 8);
    assert.equal(enableData.user.mfaEnabled, true);
    assert.ok(!JSON.stringify(enableData).includes(setupData.secret));
    const stored = await store.loadAccounts();
    assert.ok(!JSON.stringify(stored).includes(setupData.secret)); // segredo só criptografado
    const noCode = await login({ email: "dono@empresa.com", password: "senha-forte-mfa-123" });
    assert.equal(noCode.status, 401);
    assert.equal((await noCode.json()).error, "mfa_required");
    // Código usado na ativação não replaya no login: próximo passo entra.
    assert.equal((await login({ email: "dono@empresa.com", password: "senha-forte-mfa-123", totp: totpCode(setupData.secret) })).status, 401);
    const withCode = await login({ email: "dono@empresa.com", password: "senha-forte-mfa-123", totp: totpCode(setupData.secret, Date.now() + 30_000) });
    assert.equal(withCode.status, 200);
    const recovery = enableData.recoveryCodes[0];
    assert.equal((await login({ email: "dono@empresa.com", password: "senha-forte-mfa-123", totp: recovery })).status, 200);
    assert.equal((await login({ email: "dono@empresa.com", password: "senha-forte-mfa-123", totp: recovery })).status, 401);
  });
});

test("bloqueio de login compartilhado no armazenamento vale entre instâncias", async () => {
  const config = makeConfig();
  const a = new Store(config.dataDir, config.tokenEncryptionKey);
  const b = new Store(config.dataDir, config.tokenEncryptionKey);
  const opts = { limit: 3, windowMs: 60_000, lockMs: 60_000 };
  await a.loginGuardFailure("chave-anonima", opts, 1000);
  await b.loginGuardFailure("chave-anonima", opts, 2000);
  const third = await a.loginGuardFailure("chave-anonima", opts, 3000);
  assert.ok(third.lockedUntil > 3000);
  assert.equal((await b.loginGuardState("chave-anonima")).failures, 3);
  await b.loginGuardClear("chave-anonima");
  assert.equal(await a.loginGuardState("chave-anonima"), null);
});
