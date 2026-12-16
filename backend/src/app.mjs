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
  randomState,
  safeEqual,
} from "./security.mjs";
import { LINKEDIN_BRAND, syncLinkedIn } from "./sync.mjs";
import { authenticateCorporateUser, clearSessionCookie, cookieValue, createSessionToken, publicUser, sessionCookie, verifySessionToken } from "./users.mjs";

const MAX_BODY_BYTES = 16_384;
const STATE_TTL_MS = 10 * 60_000;

export function createApp({ config, store, fetchImpl = fetch }) {
  const limiter = new RateLimiter({ limit: 60, windowMs: 60_000 });
  const authLimiter = new RateLimiter({ limit: 10, windowMs: 60_000 });
  const pendingStates = new Map();
  let syncInFlight = null;

  function send(req, res, status, body, extraHeaders = {}) {
    const headers = { ...SECURITY_HEADERS, ...extraHeaders };
    const origin = req.headers.origin;
    if (origin && origin === config.frontendOrigin) {
      headers["access-control-allow-origin"] = origin;
      headers["access-control-allow-headers"] = "content-type, x-api-key, authorization";
      headers["access-control-allow-credentials"] = "true";
      headers["access-control-allow-methods"] = "GET, POST, OPTIONS";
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

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const path = url.pathname;
    const ip = clientIp(req, config.trustProxy);

    try {
      const isAuthRoute = path.startsWith("/auth/");
      const limit = (isAuthRoute ? authLimiter : limiter).check(`${ip}:${path}`);
      if (!limit.ok) return fail(req, res, 429, "rate_limited");

      if (req.method === "OPTIONS") { const origin=req.headers.origin; if(origin && origin!==config.frontendOrigin) return fail(req,res,403,"origin_not_allowed"); return send(req,res,204,{}); }

      if (req.method === "GET" && path === "/health") {
        return send(req, res, 200, { ok: true, service: "sinal-backend" });
      }

      if (req.method === "GET" && path === "/api/status") {
        if (!requireAuth(req, res)) return;
        const connection = store.loadConnection();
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

      // Login corporativo individual (dono e C-Levels). Fail-closed sem SESSION_SECRET/usuários.
      if (req.method === "POST" && path === "/auth/login") {
        if (!config.sessionSecret || !config.corporateUsers.length) return fail(req, res, 503, "login_not_configured");
        const body = await readBody(req).catch(() => null);
        if (!body?.email || !body?.password) return fail(req, res, 400, "email_password_required");
        const user = authenticateCorporateUser(config.corporateUsers, body.email, body.password);
        if (!user) { log("warn", "login corporativo recusado", { ip }); return fail(req, res, 401, "invalid_credentials"); }
        const token = createSessionToken(user, config.sessionSecret);
        log("info", "login corporativo", { user: user.id, role: user.role });
        return send(req, res, 200, { ok: true, user: publicUser(user) }, { "set-cookie": sessionCookie(token) });
      }
      if (req.method === "POST" && path === "/auth/logout") {
        return send(req, res, 200, { ok: true }, { "set-cookie": clearSessionCookie });
      }
      if (req.method === "GET" && path === "/auth/me") {
        const user = verifySessionToken(cookieValue(req, "sinal_session"), config.sessionSecret, config.corporateUsers);
        if (!user) return fail(req, res, 401, "unauthorized");
        return send(req, res, 200, { ok: true, user: publicUser(user) });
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
        for (const [old,exp] of pendingStates) if(exp<=Date.now()) pendingStates.delete(old);
        const state = randomState();
        pendingStates.set(state, Date.now() + STATE_TTL_MS);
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
        const expiresAt = pendingStates.get(state);
        pendingStates.delete(state);
        const validState = Boolean(expiresAt) && expiresAt > Date.now() && state.length >= 32;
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
        store.saveConnection({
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

      if (req.method === "POST" && path === "/api/sync/linkedin") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        await readBody(req).catch(() => ({}));
        const result = await runSync();
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "POST" && path === "/api/disconnect/linkedin") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        store.clearConnection();
        log("info", "linkedin desconectado pelo admin", {});
        return send(req, res, 200, { ok: true, connected: false });
      }

      if (req.method === "GET" && path === "/api/metrics/linkedin") {
        const brand = url.searchParams.get("brand") || LINKEDIN_BRAND;
        if (!KNOWN_BRANDS.includes(brand)) return fail(req, res, 400, "unknown_brand");
        if (!requireAuth(req, res, { brand })) return;
        const latest = store.latestSnapshot(brand);
        const staleAfterMs = config.syncIntervalMinutes * 60_000;
        const stale =
          !latest || Date.now() - new Date(latest.fetchedAt).getTime() > staleAfterMs;
        if (stale && brand === LINKEDIN_BRAND) runSync().catch(() => {});
        return send(req, res, 200, {
          ok: true,
          brand,
          connected: Boolean(store.loadConnection()?.accessToken),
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
          snapshots: store.snapshotHistory(brand, limit),
        });
      }

      return fail(req, res, 404, "not_found");
    } catch (err) {
      log("error", "erro na requisição", { path, error: err.message });
      if (!res.headersSent) fail(req, res, 500, "internal_error");
    }
  });

  return server;
}

function redirect(res, base, query) {
  const target = `${base}${base.includes("?") ? "&" : "?"}${query}`;
  res.writeHead(302, { ...SECURITY_HEADERS, location: target });
  res.end(JSON.stringify({ ok: true }));
}

// Reexportado para testes de comparação segura de state.
export { safeEqual };
