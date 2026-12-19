import { createServer } from "node:http";
import { KNOWN_BRANDS } from "./config.mjs";
import {
  buildAuthorizeUrl,
  exchangeCodeForToken,
  fetchUserInfo,
} from "./linkedin.mjs";
import {
  RateLimiter,
  SECURITY_HEADERS,
  authenticate,
  canAccessBrand,
  clientIp,
  log,
  safeEqual,
  signedState,
  verifySignedState,
} from "./security.mjs";
import { LINKEDIN_BRAND, syncLinkedIn } from "./sync.mjs";
import { authenticateCorporateUser, buildCorporateAccount, canManageAccounts, clearSessionCookie, cookieValue, createSessionToken, dedupeCorporateUsers, isOwnerEmail, normalizeCorporateUser, publicUser, sessionCookie, validateAccountInput, verifySessionToken } from "./users.mjs";

const MAX_BODY_BYTES = 16_384;
const STATE_TTL_MS = 10 * 60_000;

// Na Vercel a API vive em /api/* na mesma origem do front; fora dela as
// rotas históricas são /auth/* e /api/*. Canonicaliza os dois formatos.
export function canonicalPath(path) {
  if (path === "/api/health") return "/health";
  if (path.startsWith("/api/auth/")) return path.slice(4);
  if (path.startsWith("/api/cron/")) return path.slice(4);
  for (const alias of ["/accounts", "/status", "/metrics/", "/sync/", "/disconnect/"]) {
    if (path === alias.replace(/\/$/, "") || path.startsWith(alias)) return `/api${path}`;
  }
  return path;
}

export function createHandler({ config, store, fetchImpl = fetch }) {
  const limiter = new RateLimiter({ limit: 60, windowMs: 60_000 });
  const authLimiter = new RateLimiter({ limit: 10, windowMs: 60_000 });
  let syncInFlight = null;
  // Segredo do state OAuth: reusa segredos do ambiente, nunca valor no código.
  const stateSecret = config.sessionSecret || config.adminApiKey; // nunca reusar chave de criptografia de token
  // Defesa extra contra replay na mesma instância; entre instâncias quem
  // garante uso único é o próprio código OAuth do LinkedIn.
  const usedStates = new Set();

  function send(req, res, status, body, extraHeaders = {}) {
    const headers = { ...SECURITY_HEADERS, ...extraHeaders };
    const origin = req.headers.origin;
    if (origin && origin === config.frontendOrigin) {
      headers["access-control-allow-origin"] = origin;
      headers["access-control-allow-headers"] = "content-type, x-api-key, authorization";
      headers["access-control-allow-credentials"] = "true";
      headers["access-control-allow-methods"] = "GET, POST, PATCH, OPTIONS";
      headers["vary"] = "Origin";
    }
    res.writeHead(status, headers);
    res.end(JSON.stringify(body));
  }

  const fail = (req, res, status, error) => send(req, res, status, { ok: false, error });

  async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw new Error("body_too_large");
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }

  function requireAuth(req, res, { adminOnly = false, brand = null } = {}) {
    const auth = authenticate(req, config);
    if (!auth) {
      fail(req, res, 401, "unauthorized");
      return null;
    }
    if (adminOnly && auth.role !== "admin") {
      fail(req, res, 403, "forbidden");
      return null;
    }
    if (brand && !canAccessBrand(auth, brand)) {
      fail(req, res, 403, "forbidden_brand");
      return null;
    }
    return auth;
  }

  async function runSync() {
    if (!syncInFlight) {
      syncInFlight = syncLinkedIn({ config, store, fetchImpl }).finally(() => {
        syncInFlight = null;
      });
    }
    return syncInFlight;
  }

  const allCorporateUsers = async () => {
    const stored = store.loadAccounts ? await store.loadAccounts() : [];
    return dedupeCorporateUsers([...config.corporateUsers, ...stored]);
  };
  const sessionUser = async (req) => verifySessionToken(cookieValue(req, "sinal_session"), config.sessionSecret, await allCorporateUsers());
  const saveStoredAccount = async (account) => {
    const stored = store.loadAccounts ? await store.loadAccounts() : [];
    const canonical = normalizeCorporateUser(account);
    const next = dedupeCorporateUsers([
      ...stored.filter((u) => u.id !== canonical.id && !(isOwnerEmail(canonical.email) && isOwnerEmail(u.email))),
      canonical,
    ]);
    if (store.saveAccounts) await store.saveAccounts(next);
    return canonical;
  };

  // Fila por instância: validar + salvar conta é seção atômica aqui, para
  // dois POSTs concorrentes não apagarem um ao outro no read-modify-write.
  // Entre instâncias serverless, o fechamento completo pede CAS no KV.
  let accountsQueue = Promise.resolve();
  const withAccountsLock = (fn) => {
    const run = accountsQueue.then(fn, fn);
    accountsQueue = run.catch(() => {});
    return run;
  };

  const handle = async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const path = canonicalPath(url.pathname);
    const ip = clientIp(req, config.trustProxy);

    try {
      const isAuthRoute = path.startsWith("/auth/");
      const limit = (isAuthRoute ? authLimiter : limiter).check(`${ip}:${path}`);
      if (!limit.ok) return fail(req, res, 429, "rate_limited");

      // CSRF defesa em profundidade: mutação com Origin diferente da origem
      // oficial é recusada, mesmo com cookie SameSite=Lax.
      if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
        const origin = req.headers.origin;
        if (origin && origin !== config.frontendOrigin) return fail(req, res, 403, "origin_not_allowed");
      }

      if (req.method === "OPTIONS") { const origin=req.headers.origin; if(origin && origin!==config.frontendOrigin) return fail(req,res,403,"origin_not_allowed"); return send(req,res,204,{}); }

      if (req.method === "GET" && path === "/health") {
        return send(req, res, 200, { ok: true, service: "sinal-backend" });
      }

      if (req.method === "GET" && path === "/api/status") {
        if (!requireAuth(req, res)) return;
        const connection = await store.loadConnection();
        return send(req, res, 200, {
          ok: true,
          linkedin: {
            configured: config.missingForOAuth.length === 0,
            missingConfig: config.missingForOAuth,
            connected: Boolean(connection?.accessToken),
            memberName: connection?.memberName || null,
            organizationUrn: connection?.organizationUrn || null,
            tokenExpiresAt: connection?.expiresAt
              ? new Date(connection.expiresAt).toISOString()
              : null,
            scopes: config.linkedin.scopes,
          },
          syncIntervalMinutes: config.syncIntervalMinutes,
        });
      }

      if (req.method === "GET" && path === "/auth/status") {
        const users = await allCorporateUsers();
        const base = {
          ok: true,
          loginConfigured: Boolean(config.sessionSecret),
          ownerAccountExists: users.some((u) => u.role === "owner" && u.active !== false),
          needsOwnerAccount: Boolean(config.sessionSecret) && !users.length,
        };
        // Detalhe operacional só para quem já está dentro (admin/co-admin ou
        // chave admin). Anônimo não recebe e-mail do Dono nem config faltante.
        const actor = await sessionUser(req);
        const detailed = authenticate(req, config)?.role === "admin" || canManageAccounts(actor);
        if (!detailed) return send(req, res, 200, base);
        return send(req, res, 200, {
          ...base,
          persistence: config.persistence || "local-file",
          linkedinConfigured: config.missingForOAuth.length === 0,
          linkedinMissingConfig: config.missingForOAuth,
          redirectUri: config.linkedin.redirectUri || null,
        });
      }

      // Login corporativo individual (dono e C-Levels). Fail-closed sem SESSION_SECRET/usuários.
      if (req.method === "POST" && path === "/auth/login") {
        if (!config.sessionSecret) return fail(req, res, 503, "login_not_configured");
        if (!(await allCorporateUsers()).length) return fail(req, res, 409, "owner_account_required");
        const body = await readBody(req).catch(() => null);
        if (!body?.email || !body?.password) return fail(req, res, 400, "email_password_required");
        const user = authenticateCorporateUser(await allCorporateUsers(), body.email, body.password);
        if (!user) { log("warn", "login corporativo recusado", { ip }); return fail(req, res, 401, "invalid_credentials"); }
        const token = createSessionToken(user, config.sessionSecret);
        log("info", "login corporativo", { user: user.id, role: user.role });
        return send(req, res, 200, { ok: true, user: publicUser(user) }, { "set-cookie": sessionCookie(token) });
      }
      if (req.method === "POST" && path === "/auth/logout") {
        return send(req, res, 200, { ok: true }, { "set-cookie": clearSessionCookie });
      }
      if (req.method === "GET" && path === "/auth/me") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        return send(req, res, 200, { ok: true, user: publicUser(user) });
      }

      // Criar conta da holding: primeira conta (administrador) só quando ainda
      // não existe usuário, ou com chave admin fora do app. Depois disso,
      // administrador/coadministrador cria as outras dentro do Sinal.
      if (req.method === "POST" && path === "/auth/holding") {
        if (!config.sessionSecret) return fail(req, res, 503, "login_not_configured");
        const body = await readBody(req).catch(() => null);
        if (!body || String(body.password || "").length < 12) return fail(req, res, 400, "password_too_short");
        const existing = await allCorporateUsers();
        const apiAuth = authenticate(req, config);
        if (existing.length && apiAuth?.role !== "admin") return fail(req, res, 409, "holding_already_exists");
        // Bootstrap fechado: criar o Dono exige a chave admin do servidor
        // (x-api-key), sempre. Sem chave configurada, só arquivo local de
        // desenvolvimento; serverless efêmero nunca reabre a janela em
        // cold start para quem chegar primeiro virar Dono.
        if (!existing.length && apiAuth?.role !== "admin") {
          // Só arquivo local de desenvolvimento dispensa a chave. KV
          // permanente sem ADMIN_API_KEY forte NÃO reabre o bootstrap:
          // quem chegar primeiro não vira Dono.
          if (config.adminApiKey || config.persistence !== "local-file")
            return fail(req, res, 403, "bootstrap_key_required");
        }
        const input = { ...body, role: body.role || "owner", accessLevel: "admin", brands: ["*"], channels: ["*"] };
        const invalid = validateAccountInput(input, { existing, knownBrands: KNOWN_BRANDS });
        if (invalid) return fail(req, res, 400, invalid);
        if (String(body.holdingName || "").trim().length < 2) return fail(req, res, 400, "holding_required");
        const account = await saveStoredAccount(buildCorporateAccount(input, { holdingName: body.holdingName }));
        const token = createSessionToken(account, config.sessionSecret);
        log("info", "holding criada com administrador", { holding: account.holdingId, user: account.id });
        return send(req, res, 201, { ok: true, user: publicUser(account) }, { "set-cookie": sessionCookie(token) });
      }
      if (req.method === "GET" && path === "/api/accounts") {
        const actor = await sessionUser(req);
        if (!actor) return fail(req, res, 401, "unauthorized");
        if (!canManageAccounts(actor)) return fail(req, res, 403, "forbidden");
        const accounts = (await allCorporateUsers()).filter((u) => u.holdingId === actor.holdingId).map(publicUser);
        return send(req, res, 200, { ok: true, holdingId: actor.holdingId, holdingName: actor.holdingName, accounts });
      }
      if (req.method === "POST" && path === "/api/accounts") {
        const actor = await sessionUser(req);
        if (!actor) return fail(req, res, 401, "unauthorized");
        if (!canManageAccounts(actor)) return fail(req, res, 403, "forbidden");
        const body = await readBody(req).catch(() => null);
        if (!body || String(body.password || "").length < 12) return fail(req, res, 400, "password_too_short");
        const invalid = validateAccountInput(body, { actor, existing: await allCorporateUsers(), knownBrands: KNOWN_BRANDS });
        if (invalid) return fail(req, res, invalid === "forbidden_access_level" ? 403 : 400, invalid);
        const account = await saveStoredAccount(buildCorporateAccount(body, { actor }));
        log("info", "conta corporativa criada", { holding: actor.holdingId, user: account.id, accessLevel: account.accessLevel, by: actor.id });
        return send(req, res, 201, { ok: true, account: publicUser(account) });
      }
      const accountMatch = path.match(/^\/api\/accounts\/([^/]+)$/);
      if (req.method === "PATCH" && accountMatch) {
        const actor = await sessionUser(req);
        if (!actor) return fail(req, res, 401, "unauthorized");
        if (!canManageAccounts(actor)) return fail(req, res, 403, "forbidden");
        const target = (await allCorporateUsers()).find((u) => u.id === decodeURIComponent(accountMatch[1]) && u.holdingId === actor.holdingId);
        if (!target) return fail(req, res, 404, "account_not_found");
        if (actor.accessLevel !== "admin" && ["admin","co-admin"].includes(target.accessLevel)) return fail(req, res, 403, "forbidden");
        const body = await readBody(req).catch(() => null);
        if (!body) return fail(req, res, 400, "invalid_body");
        const next = normalizeCorporateUser({ ...target, ...("active" in body ? { active: body.active !== false } : {}), ...(body.accessLevel ? { accessLevel: body.accessLevel } : {}), ...(Array.isArray(body.brands) ? { brands: body.brands } : {}), ...(Array.isArray(body.channels) ? { channels: body.channels } : {}) });
        if (next.id === actor.id && (next.active === false || next.accessLevel !== actor.accessLevel)) return fail(req, res, 400, "cannot_change_self_access");
        const invalid = validateAccountInput({ ...next, email: next.email }, { actor, existing: (await allCorporateUsers()).filter((u) => u.id !== next.id), knownBrands: KNOWN_BRANDS, allowOwnerEmail: isOwnerEmail(target.email) });
        if (invalid) return fail(req, res, invalid === "forbidden_access_level" ? 403 : 400, invalid);
        const adminsLeft = (await allCorporateUsers()).filter((u) => u.holdingId === actor.holdingId && u.id !== next.id && u.accessLevel === "admin" && u.active !== false).length + (next.accessLevel === "admin" && next.active !== false ? 1 : 0);
        if (!adminsLeft) return fail(req, res, 400, "last_admin_required");
        await saveStoredAccount({ ...target, ...next, passwordHash: target.passwordHash });
        log("info", "conta corporativa atualizada", { holding: actor.holdingId, user: next.id, by: actor.id });
        return send(req, res, 200, { ok: true, account: publicUser(next) });
      }

      // Início do OAuth: só admin gera a URL (state aleatório, uso único).
      if (req.method === "POST" && path === "/auth/linkedin/start") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        if (config.missingForOAuth.length) {
          return send(req, res, 503, {
            ok: false,
            error: "oauth_not_configured",
            missingConfig: config.missingForOAuth,
          });
        }
        const state = signedState(stateSecret, STATE_TTL_MS);
        return send(req, res, 200, {
          ok: true,
          authorizeUrl: buildAuthorizeUrl(config, state),
          expiresInSeconds: STATE_TTL_MS / 1000,
        });
      }

      if (req.method === "GET" && path === "/auth/linkedin/callback") {
        const code = url.searchParams.get("code") || "";
        const state = url.searchParams.get("state") || "";
        const oauthError = url.searchParams.get("error");
        const validState = verifySignedState(state, stateSecret) && !usedStates.has(state);
        if (validState) { usedStates.add(state); if (usedStates.size > 1000) usedStates.clear(); }
        if (oauthError) {
          log("warn", "oauth linkedin recusado pelo usuário", { error: oauthError });
          return redirect(res, config.frontendRedirectUrl, "linkedin=recusado");
        }
        if (!code || !validState) {
          log("warn", "oauth linkedin callback inválido", { ip });
          return fail(req, res, 400, "invalid_oauth_callback");
        }
        const token = await exchangeCodeForToken(config, code, fetchImpl);
        const user = await fetchUserInfo(token.access_token, fetchImpl).catch(() => ({}));
        await store.saveConnection({
          accessToken: token.access_token,
          refreshToken: token.refresh_token || null,
          scope: token.scope || config.linkedin.scopes,
          expiresAt: Date.now() + (token.expires_in || 0) * 1000,
          memberSub: user.sub || null,
          memberName: user.name || null,
          connectedAt: new Date().toISOString(),
        });
        log("info", "linkedin conectado via oauth", { member: user.name || "sem nome" });
        runSync().catch(() => {});
        return redirect(res, config.frontendRedirectUrl, "linkedin=conectado");
      }

      // Cron da Vercel (Hobby: 1x/dia). Fail-closed: exige CRON_SECRET
      // (a Vercel envia Authorization: Bearer <CRON_SECRET>) ou chave admin.
      if (req.method === "GET" && path === "/cron/linkedin") {
        const bearer = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
        const cronOk = config.cronSecret && safeEqual(bearer, config.cronSecret);
        if (!cronOk && !requireAuth(req, res, { adminOnly: true })) return;
        const result = await runSync();
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "POST" && path === "/api/sync/linkedin") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        await readBody(req).catch(() => ({}));
        const result = await runSync();
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "POST" && path === "/api/disconnect/linkedin") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        await store.clearConnection();
        log("info", "linkedin desconectado pelo admin", {});
        return send(req, res, 200, { ok: true, connected: false });
      }

      if (req.method === "GET" && path === "/api/metrics/linkedin") {
        const brand = url.searchParams.get("brand") || LINKEDIN_BRAND;
        if (!KNOWN_BRANDS.includes(brand)) return fail(req, res, 400, "unknown_brand");
        if (!requireAuth(req, res, { brand })) return;
        const latest = await store.latestSnapshot(brand);
        const staleAfterMs = config.syncIntervalMinutes * 60_000;
        const stale =
          !latest || Date.now() - new Date(latest.fetchedAt).getTime() > staleAfterMs;
        if (stale && brand === LINKEDIN_BRAND) runSync().catch(() => {});
        return send(req, res, 200, {
          ok: true,
          brand,
          connected: Boolean((await store.loadConnection())?.accessToken),
          stale,
          snapshot: latest,
        });
      }

      if (req.method === "GET" && path === "/api/metrics/linkedin/history") {
        const brand = url.searchParams.get("brand") || LINKEDIN_BRAND;
        if (!KNOWN_BRANDS.includes(brand)) return fail(req, res, 400, "unknown_brand");
        if (!requireAuth(req, res, { brand })) return;
        const limit = Math.min(
          Math.max(Number.parseInt(url.searchParams.get("limit") || "50", 10) || 50, 1),
          500,
        );
        return send(req, res, 200, {
          ok: true,
          brand,
          snapshots: await store.snapshotHistory(brand, limit),
        });
      }

      return fail(req, res, 404, "not_found");
    } catch (err) {
      log("error", "erro na requisição", { path, error: err.message });
      if (!res.headersSent) fail(req, res, err.code === "store_corrupt" ? 503 : 500, err.code === "store_corrupt" ? "store_corrupt" : "internal_error");
    }
  };

  return async (req, res) => {
    const path = canonicalPath(new URL(req.url || "/", "http://localhost").pathname);
    const isAccountMutation =
      ["POST", "PATCH"].includes(req.method) &&
      (path === "/auth/holding" || path === "/api/accounts" || path.startsWith("/api/accounts/"));
    return isAccountMutation ? withAccountsLock(() => handle(req, res)) : handle(req, res);
  };
}

export function createApp(options) {
  return createServer(createHandler(options));
}

function redirect(res, base, query) {
  const target = `${base}${base.includes("?") ? "&" : "?"}${query}`;
  res.writeHead(302, { ...SECURITY_HEADERS, location: target });
  res.end(JSON.stringify({ ok: true }));
}

// Reexportado para testes de comparação segura de state.
export { safeEqual };
