import { createServer } from "node:http";
import { KNOWN_BRANDS } from "./config.mjs";
import {
  buildAuthorizeUrl,
  exchangeCodeForToken,
  fetchUserInfo,
  revokeToken,
} from "./linkedin.mjs";
import { createHmac } from "node:crypto";
import {
  LoginGuard,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  totpStep,
  RateLimiter,
  SECURITY_HEADERS,
  authenticate,
  canAccessBrand,
  clientIp,
  log,
  parseSignedState,
  safeEqual,
  signedState,
  verifySignedState,
} from "./security.mjs";
import { LINKEDIN_BRAND, syncLinkedIn } from "./sync.mjs";
import {
  buildGoogleAuthorizeUrl,
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  googleScopes,
  listGa4Properties,
  listGoogleAdsCustomers,
  listSearchConsoleSites,
  listYoutubeChannels,
  revokeGoogleToken,
} from "./google.mjs";
import { freshGoogleConnection, syncGoogle } from "./google-sync.mjs";
import {
  buildMetaAuthorizeUrl,
  exchangeMetaCode,
  fetchMetaUser,
  listMetaAdAccounts,
  listMetaPages,
  META_SCOPES,
  pickAutoAdAccount,
  revokeMetaToken,
} from "./meta.mjs";
import { syncMeta } from "./meta-sync.mjs";
import {
  buildTikTokAuthorizeUrl,
  exchangeTikTokCode,
  fetchTikTokUser,
  revokeTikTokToken,
  TIKTOK_SCOPES,
} from "./tiktok.mjs";
import { freshTikTokConnection, syncTikTok } from "./tiktok-sync.mjs";
import { createBackup } from "./backup.mjs";
import { validateExperiments } from "./experiments.mjs";
import { securityAuditEntry } from "./audit.mjs";
import { applyCrmEvent, crmSnapshot, generateCrmSecret, parseCrmEvent, verifyCrmWebhook } from "./crm.mjs";
import {
  auditEntry,
  buildOptIn,
  buildTemplatePayload,
  buildTextPayload,
  canReceive,
  consentKeyword,
  decideWhatsAppReply,
  maskPhone,
  normalizePhone,
  parseInboundMessages,
  sendWhatsAppMessage,
  serviceWindowOpen,
  verifyWebhookSignature,
  verifyWebhookSubscription,
  whatsappStatus,
} from "./whatsapp.mjs";
import { authenticateCorporateUser, buildCorporateAccount, canManageAccounts, canViewChannel, clearSessionCookie, cookieValue, createSessionToken, dedupeCorporateUsers, hashPassword, isOwnerEmail, normalizeCorporateUser, publicUser, sessionCookie, validateAccountInput, validatePassword, verifySessionToken } from "./users.mjs";

const MAX_BODY_BYTES = 16_384;
const STATE_TTL_MS = 10 * 60_000;

// Na Vercel a API vive em /api/* na mesma origem do front; fora dela as
// rotas históricas são /auth/* e /api/*. Canonicaliza os dois formatos.
export function canonicalPath(path) {
  if (path === "/api/health") return "/health";
  if (path.startsWith("/api/auth/")) return path.slice(4);
  if (path.startsWith("/api/cron/")) return path.slice(4);
  for (const alias of ["/accounts", "/status", "/metrics/", "/sync/", "/disconnect/", "/google/", "/meta/", "/tiktok/", "/crm/", "/backup/", "/experiments", "/audit"]) {
    if (path === alias.replace(/\/$/, "") || path.startsWith(alias)) return `/api${path}`;
  }
  return path;
}

export function createHandler({ config, store, fetchImpl = fetch }) {
  const limiter = new RateLimiter({ limit: 60, windowMs: 60_000 });
  const authLimiter = new RateLimiter({ limit: 10, windowMs: 60_000 });
  const loginGuard = new LoginGuard();
  // Contador compartilhado (KV em produção): bloqueio vale entre instâncias.
  // Chave anonimizada por HMAC: e-mail/IP não vão em texto puro ao KV.
  const guardId = (kind, email, ip) => createHmac("sha256", config.sessionSecret || "sinal").update(`${kind}:${String(email||"").trim().toLowerCase()}:${kind==="pair"?ip:""}`).digest("hex");
  async function sharedGuardCheck(email, ip) {
    const local = loginGuard.check(email, ip);
    if (!local.ok || !store.loginGuardState) return local;
    try {
      const now = Date.now();
      const [pair, account] = await Promise.all([store.loginGuardState(guardId("pair", email, ip)), store.loginGuardState(guardId("account", email, ip))]);
      const lockedUntil = Math.max(pair?.lockedUntil || 0, account?.lockedUntil || 0);
      return lockedUntil > now ? { ok: false, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) } : { ok: true, retryAfterSeconds: 0 };
    } catch { return local; } // KV fora do ar: camada em memória continua
  }
  async function sharedGuardFailure(email, ip) {
    const local = loginGuard.recordFailure(email, ip);
    if (!store.loginGuardFailure) return local;
    try {
      const opts = { windowMs: 15 * 60_000, lockMs: 15 * 60_000 };
      const [pair, account] = await Promise.all([
        store.loginGuardFailure(guardId("pair", email, ip), { ...opts, limit: 5 }),
        store.loginGuardFailure(guardId("account", email, ip), { ...opts, limit: 20 }),
      ]);
      const now = Date.now();
      const lockedUntil = Math.max(pair?.lockedUntil || 0, account?.lockedUntil || 0, local.ok ? 0 : now + local.retryAfterSeconds * 1000);
      return lockedUntil > now ? { ok: false, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) } : { ok: true, retryAfterSeconds: 0 };
    } catch { return local; }
  }
  async function sharedGuardSuccess(email, ip) {
    loginGuard.recordSuccess(email, ip);
    try { await store.loginGuardClear?.(guardId("pair", email, ip)); } catch {}
  }
  let syncInFlight = null;
  // Segredo do state OAuth: reusa segredos do ambiente, nunca valor no código.
  const stateSecret = config.sessionSecret || config.adminApiKey; // nunca reusar chave de criptografia de token
  // Defesa extra contra replay na mesma instância; entre instâncias quem
  // garante uso único é o próprio código OAuth do LinkedIn.
  const usedStates = new Map(); // state -> expira em (ms); nunca limpa tudo
  const markStateUsed = (state) => {
    const now = Date.now();
    for (const [k, exp] of usedStates) if (exp <= now) usedStates.delete(k);
    usedStates.set(state, now + STATE_TTL_MS);
    // Teto de memória: expulsa os mais antigos, nunca zera o conjunto
    // (zerar reabriria replay de todos os states ainda válidos).
    while (usedStates.size > 10_000) usedStates.delete(usedStates.keys().next().value);
  };

  function send(req, res, status, body, extraHeaders = {}) {
    const headers = { ...SECURITY_HEADERS, ...extraHeaders };
    const origin = req.headers.origin;
    if (origin && origin === config.frontendOrigin) {
      headers["access-control-allow-origin"] = origin;
      headers["access-control-allow-headers"] = "content-type, x-api-key, authorization";
      headers["access-control-allow-credentials"] = "true";
      headers["access-control-allow-methods"] = "GET, POST, PATCH, PUT, OPTIONS";
      headers["vary"] = "Origin";
    }
    res.writeHead(status, headers);
    res.end(JSON.stringify(body));
  }

  const fail = (req, res, status, error) => send(req, res, status, { ok: false, error });

  async function readRawBody(req, maxBytes = 262_144) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBytes) throw new Error("body_too_large");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function readBody(req, maxBytes = MAX_BODY_BYTES) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBytes) throw new Error("body_too_large");
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    // Corpo precisa ser objeto: array/string/número não vira entrada válida.
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid_body");
    return parsed;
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
    const canonical = normalizeCorporateUser(account);
    // CAS no KV: outra instância gravando conta ao mesmo tempo não apaga
    // esta, nem esta apaga a dela.
    if (store.mutateAccounts) {
      await store.mutateAccounts((stored) => dedupeCorporateUsers([
        ...stored.filter((u) => u.id !== canonical.id && !(isOwnerEmail(canonical.email) && isOwnerEmail(u.email))),
        canonical,
      ]));
    } else if (store.saveAccounts) {
      const stored = store.loadAccounts ? await store.loadAccounts() : [];
      await store.saveAccounts(dedupeCorporateUsers([
        ...stored.filter((u) => u.id !== canonical.id && !(isOwnerEmail(canonical.email) && isOwnerEmail(u.email))),
        canonical,
      ]));
    }
    return canonical;
  };

  // MFA atual com anti-replay: código TOTP vale uma vez (passo guardado na
  // conta); recuperação vale uma vez e é apagada ao usar. Retorna o que
  // precisa ser persistido junto da ação que o código autorizou.
  async function verifyCurrentMfa(user, code) {
    const given = String(code || "").trim();
    if (!given) return { ok: false };
    if (user.mfaSecretEnc && store.decrypt) {
      try {
        const step = totpStep(store.decrypt(user.mfaSecretEnc), given);
        if (step !== null) {
          if (Number.isSafeInteger(user.mfaLastUsedStep) && step <= user.mfaLastUsedStep) return { ok: false, replay: true };
          return { ok: true, mfaLastUsedStep: step };
        }
      } catch {}
    }
    if (Array.isArray(user.mfaRecoveryHashes)) {
      const hash = hashRecoveryCode(given);
      if (user.mfaRecoveryHashes.includes(hash)) {
        return { ok: true, mfaRecoveryHashes: user.mfaRecoveryHashes.filter((h) => h !== hash), recovery: true };
      }
    }
    return { ok: false };
  }

  // Fila por instância: validar + salvar conta é seção atômica aqui, para
  // dois POSTs concorrentes não apagarem um ao outro no read-modify-write.
  // Entre instâncias serverless, o CAS no KV (mutateAccounts) fecha a corrida.
  let accountsQueue = Promise.resolve();
  const withAccountsLock = (fn) => {
    const run = accountsQueue.then(fn, fn);
    accountsQueue = run.catch(() => {});
    return run;
  };


  // Conexão em um toque: quem está logado no Sinal conecta sem chave técnica.
  // Admin/co-admin da holding conecta e desconecta; leitura exige escopo da
  // empresa e do canal. Chave de API segue valendo para automação do dono.
  async function requireActor(req, res, { adminOnly = false, brand = null, channel = null } = {}) {
    const apiAuth = authenticate(req, config);
    if (apiAuth) {
      if (adminOnly && apiAuth.role !== "admin") { fail(req, res, 403, "forbidden"); return null; }
      if (brand && !canAccessBrand(apiAuth, brand)) { fail(req, res, 403, "forbidden_brand"); return null; }
      return { kind: "api", role: apiAuth.role, user: null };
    }
    const user = await sessionUser(req);
    if (!user) { fail(req, res, 401, "unauthorized"); return null; }
    // Isolamento entre holdings: as empresas/conexões atuais são da
    // Micheleto Company. Outra holding não lê, conecta nem exporta backup
    // delas até existir isolamento multi-tenant de verdade no servidor.
    if (user.holdingId !== "micheleto-company") { fail(req, res, 403, "forbidden_holding"); return null; }
    if (adminOnly && !canManageAccounts(user)) { fail(req, res, 403, "forbidden"); return null; }
    if (brand && !(user.brands?.includes("*") || user.brands?.includes(brand))) {
      fail(req, res, 403, "forbidden_brand"); return null;
    }
    if (channel && !canViewChannel(user, channel)) { fail(req, res, 403, "forbidden_channel"); return null; }
    return { kind: "session", role: canManageAccounts(user) ? "admin" : "viewer", user };
  }

  // Trilha de auditoria: registra a ação sensível sem segredo e sem travar
  // a ação se a gravação falhar (a ação já aconteceu; log avisa a falha).
  async function recordAudit(action, { user = null, actor = null, target = null, detail = null, ip: auditIp = null } = {}) {
    try {
      const entry = securityAuditEntry({ action, actor: actor || user?.email || user?.id || null, target, detail, ip: auditIp });
      if (entry && store.appendSecurityAudit) await store.appendSecurityAudit(entry);
    } catch { log("warn", "falha ao gravar trilha de auditoria", { action }); }
  }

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
      if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method) && path !== "/api/crm/webhook" && path !== "/api/whatsapp/webhook") {
        const origin = req.headers.origin;
        if (origin && origin !== config.frontendOrigin) return fail(req, res, 403, "origin_not_allowed");
        // Mutação autenticada por cookie exige JSON: formulário cross-site
        // não consegue mandar application/json sem preflight (CSRF).
        const hasSessionCookie = /(?:^|;\s*)sinal_session=/.test(req.headers.cookie || "");
        const contentType = String(req.headers["content-type"] || "").toLowerCase();
        if (hasSessionCookie && !contentType.startsWith("application/json")) {
          return fail(req, res, 403, "json_required");
        }
      }

      if (req.method === "OPTIONS") { const origin=req.headers.origin; if(origin && origin!==config.frontendOrigin) return fail(req,res,403,"origin_not_allowed"); return send(req,res,204,{}); }

      if (req.method === "GET" && path === "/health") {
        return send(req, res, 200, { ok: true, service: "sinal-backend" });
      }

      if (req.method === "GET" && path === "/api/status") {
        const actor = await requireActor(req, res, { brand: LINKEDIN_BRAND, channel: "linkedin" });
        if (!actor) return;
        const connection = await store.loadConnection();
        return send(req, res, 200, {
          ok: true,
          linkedin: {
            configured: config.missingForOAuth.length === 0,
            // Nome de variável é bastidor do dono, nunca passo do cliente.
            missingConfig: actor.role === "admin" ? config.missingForOAuth : undefined,
            connected: Boolean(connection?.accessToken),
            memberName: connection?.memberName || null,
            connectedAt: connection?.connectedAt || null,
            // Analytics de página só com aprovação da Community Management
            // API (escopo de organização); identidade não é analytics.
            analyticsApproved: /(^|\s)(r_organization_social|rw_organization_admin)(\s|$)/.test(connection?.scope || ""),
            organizationUrn: connection?.organizationUrn || null,
            tokenExpiresAt: connection?.expiresAt
              ? new Date(connection.expiresAt).toISOString()
              : null,
            scopes: connection?.scope || config.linkedin.scopes,
          },
          whatsapp: whatsappStatus(config),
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
        const detailed = authenticate(req, config)?.role === "admin" || (canManageAccounts(actor) && actor.holdingId === "micheleto-company");
        if (!detailed) return send(req, res, 200, base);
        return send(req, res, 200, {
          ...base,
          persistence: config.persistence || "local-file",
          linkedinConfigured: config.missingForOAuth.length === 0,
          googleConfigured: config.missingForGoogle.length === 0,
          googleMissingConfig: config.missingForGoogle,
          metaConfigured: config.missingForMeta.length === 0,
          metaMissingConfig: config.missingForMeta,
          tiktokConfigured: config.missingForTikTok.length === 0,
          tiktokMissingConfig: config.missingForTikTok,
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
        const guard = await sharedGuardCheck(body.email, ip);
        if (!guard.ok) {
          log("warn", "login corporativo bloqueado por tentativas", { ip });
          return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: guard.retryAfterSeconds }, { "retry-after": String(guard.retryAfterSeconds) });
        }
        const user = authenticateCorporateUser(await allCorporateUsers(), body.email, body.password);
        if (!user) {
          const after = await sharedGuardFailure(body.email, ip);
          log("warn", "login corporativo recusado", { ip });
          if (!after.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: after.retryAfterSeconds }, { "retry-after": String(after.retryAfterSeconds) });
          return fail(req, res, 401, "invalid_credentials");
        }
        // MFA: senha certa não basta quando o autenticador está ativo.
        // Código de recuperação vale uma vez e é apagado ao usar.
        if (user.mfaEnabled === true) {
          const code = String(body.totp || body.mfaCode || "").trim();
          const mfa = code ? await verifyCurrentMfa(user, code) : { ok: false };
          const mfaOk = mfa.ok;
          if (mfaOk) {
            // Persiste o consumo (passo TOTP ou código de recuperação)
            // antes de abrir a sessão: replay não entra de novo.
            const { ok: _ok, recovery, ...consumed } = mfa;
            await saveStoredAccount({ ...user, ...consumed });
            if (recovery) log("warn", "codigo de recuperacao MFA usado", { user: user.id });
          }
          if (!mfaOk) {
            if (code) {
              const after = await sharedGuardFailure(body.email, ip);
              if (!after.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: after.retryAfterSeconds }, { "retry-after": String(after.retryAfterSeconds) });
            }
            return fail(req, res, 401, code ? "mfa_invalid" : "mfa_required");
          }
        }
        await sharedGuardSuccess(body.email, ip);
        const token = createSessionToken(user, config.sessionSecret);
        log("info", "login corporativo", { user: user.id, role: user.role });
        await recordAudit("login", { user, ip });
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

      // Exclusão da própria conta (exigência das lojas): senha + confirmação
      // escrita + código MFA quando ativo. Apaga a conta guardada no servidor.
      if (req.method === "POST" && path === "/auth/delete-account") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        const body = await readBody(req).catch(() => null);
        if (String(body?.confirm || "") !== "EXCLUIR") return fail(req, res, 400, "delete_confirm_required");
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.password || "")?.id === user.id;
        const codeOk = user.mfaEnabled !== true || (await verifyCurrentMfa(user, body?.code)).ok;
        if (!passwordOk || !codeOk) return fail(req, res, 401, "delete_invalid");
        if (store.mutateAccounts) await store.mutateAccounts((stored) => stored.filter((u) => u.id !== user.id && !(isOwnerEmail(user.email) && isOwnerEmail(u.email))));
        else if (store.saveAccounts) await store.saveAccounts((store.loadAccounts ? await store.loadAccounts() : []).filter((u) => u.id !== user.id && !(isOwnerEmail(user.email) && isOwnerEmail(u.email))));
        log("warn", "conta excluida pelo proprio usuario", { user: user.id });
        await recordAudit("account-deleted", { user, ip });
        return send(req, res, 200, { ok: true, deleted: true }, { "set-cookie": clearSessionCookie });
      }

      // Troca da própria senha: sessão + senha atual (+ código MFA quando
      // ativo). Nova senha passa pela mesma política da criação, não pode
      // repetir a atual, tentativas erradas contam no bloqueio compartilhado
      // e as outras sessões morrem (sessionVersion sobe); esta continua.
      if (req.method === "POST" && path === "/auth/password") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        const body = await readBody(req).catch(() => null);
        const passwordError = validatePassword(body?.newPassword, { email: user.email, name: user.name });
        if (passwordError) return fail(req, res, 400, passwordError);
        if (String(body?.newPassword || "") === String(body?.currentPassword || "")) return fail(req, res, 400, "password_same_as_current");
        const guard = await sharedGuardCheck(user.email, ip);
        if (!guard.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: guard.retryAfterSeconds }, { "retry-after": String(guard.retryAfterSeconds) });
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.currentPassword || "")?.id === user.id;
        let consumed = {};
        let codeOk = true;
        if (passwordOk && user.mfaEnabled === true) {
          const mfa = await verifyCurrentMfa(user, body?.code);
          codeOk = mfa.ok;
          if (mfa.ok) { const { ok: _ok, recovery: _recovery, ...rest } = mfa; consumed = rest; }
        }
        if (!passwordOk || !codeOk) {
          const after = await sharedGuardFailure(user.email, ip);
          if (!after.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: after.retryAfterSeconds }, { "retry-after": String(after.retryAfterSeconds) });
          return fail(req, res, 401, "password_change_invalid");
        }
        const next = { ...user, ...consumed, passwordHash: hashPassword(body.newPassword), passwordChangedAt: new Date().toISOString(), sessionVersion: (user.sessionVersion || 1) + 1 };
        await saveStoredAccount(next);
        await sharedGuardSuccess(user.email, ip);
        log("info", "senha trocada pelo proprio usuario", { user: user.id });
        await recordAudit("password-changed", { user, ip });
        return send(req, res, 200, { ok: true, user: publicUser(next) }, { "set-cookie": sessionCookie(createSessionToken(next, config.sessionSecret)) });
      }

      // Exportação dos próprios dados (LGPD, acesso e portabilidade):
      // sessão + senha atual (+ código MFA quando ativo), tentativas
      // erradas contam no bloqueio compartilhado. Só dados da própria
      // conta; senha, hash, segredo MFA e tokens nunca saem.
      if (req.method === "POST" && path === "/auth/export-data") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        const body = await readBody(req).catch(() => null);
        const guard = await sharedGuardCheck(user.email, ip);
        if (!guard.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: guard.retryAfterSeconds }, { "retry-after": String(guard.retryAfterSeconds) });
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.password || "")?.id === user.id;
        let codeOk = true;
        if (passwordOk && user.mfaEnabled === true) codeOk = (await verifyCurrentMfa(user, body?.code)).ok;
        if (!passwordOk || !codeOk) {
          const after = await sharedGuardFailure(user.email, ip);
          if (!after.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: after.retryAfterSeconds }, { "retry-after": String(after.retryAfterSeconds) });
          return fail(req, res, 401, "export_invalid");
        }
        await sharedGuardSuccess(user.email, ip);
        log("info", "exportacao dos proprios dados", { user: user.id });
        await recordAudit("data-exported", { user, ip });
        return send(req, res, 200, {
          ok: true,
          export: {
            produto: "Sinal",
            exportadoEm: new Date().toISOString(),
            conta: { ...publicUser(user), criadaEm: user.createdAt || null, senhaTrocadaEm: user.passwordChangedAt || null },
            observacao: "Este arquivo traz os dados pessoais da sua conta no Sinal. Senha, hash de senha, segredo do autenticador e tokens de plataformas conectadas nunca são exportados. Dados de marketing das empresas aparecem no Relatório de Growth, com o recorte do seu acesso.",
          },
        });
      }

      // Encerrar sessões em outros aparelhos: sessão + senha atual
      // (+ código MFA quando ativo), tentativas erradas contam no
      // bloqueio compartilhado. A sessão atual continua com cookie novo;
      // todas as outras morrem (sessionVersion sobe).
      if (req.method === "POST" && path === "/auth/revoke-sessions") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        const body = await readBody(req).catch(() => null);
        const guard = await sharedGuardCheck(user.email, ip);
        if (!guard.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: guard.retryAfterSeconds }, { "retry-after": String(guard.retryAfterSeconds) });
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.password || "")?.id === user.id;
        let consumed = {};
        let codeOk = true;
        if (passwordOk && user.mfaEnabled === true) {
          const mfa = await verifyCurrentMfa(user, body?.code);
          codeOk = mfa.ok;
          if (mfa.ok) { const { ok: _ok, recovery: _recovery, ...rest } = mfa; consumed = rest; }
        }
        if (!passwordOk || !codeOk) {
          const after = await sharedGuardFailure(user.email, ip);
          if (!after.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: after.retryAfterSeconds }, { "retry-after": String(after.retryAfterSeconds) });
          return fail(req, res, 401, "revoke_sessions_invalid");
        }
        const next = { ...user, ...consumed, sessionVersion: (user.sessionVersion || 1) + 1, sessionsRevokedAt: new Date().toISOString() };
        await saveStoredAccount(next);
        await sharedGuardSuccess(user.email, ip);
        log("info", "sessoes encerradas nos outros aparelhos", { user: user.id });
        await recordAudit("sessions-revoked", { user, ip });
        return send(req, res, 200, { ok: true, user: publicUser(next) }, { "set-cookie": sessionCookie(createSessionToken(next, config.sessionSecret)) });
      }

      // MFA por autenticador (grátis): iniciar/trocar exige sessão + senha
      // atual (e código atual quando já ativo), para sessão roubada não
      // trocar o autenticador e trancar o dono fora. Segredo criptografado
      // no servidor, aparece uma vez no setup.
      if (req.method === "POST" && path === "/auth/mfa/setup") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        if (!store.encrypt) return fail(req, res, 503, "mfa_not_configured");
        const body = await readBody(req).catch(() => null);
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.password || "")?.id === user.id;
        if (!passwordOk) return fail(req, res, 401, "mfa_setup_password_required");
        let consumed = {};
        if (user.mfaEnabled === true) {
          const mfa = await verifyCurrentMfa(user, body?.code);
          if (!mfa.ok) return fail(req, res, 401, "mfa_invalid");
          const { ok: _ok, recovery: _recovery, ...rest } = mfa;
          consumed = rest;
        }
        const secret = generateTotpSecret();
        await saveStoredAccount({ ...user, ...consumed, mfaPendingSecretEnc: store.encrypt(secret) });
        const label = encodeURIComponent(`Sinal:${user.email}`);
        return send(req, res, 200, { ok: true, secret, otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=Sinal&digits=6&period=30` });
      }
      if (req.method === "POST" && path === "/auth/mfa/enable") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        const body = await readBody(req).catch(() => null);
        if (!user.mfaPendingSecretEnc || !store.decrypt) return fail(req, res, 409, "mfa_setup_required");
        let secret = null;
        try { secret = store.decrypt(user.mfaPendingSecretEnc); } catch { return fail(req, res, 503, "mfa_not_configured"); }
        const step = totpStep(secret, body?.code);
        if (step === null) return fail(req, res, 401, "mfa_invalid");
        const recoveryCodes = generateRecoveryCodes();
        const next = { ...user, mfaEnabled: true, mfaSecretEnc: user.mfaPendingSecretEnc, mfaRecoveryHashes: recoveryCodes.map(hashRecoveryCode), mfaLastUsedStep: step, sessionVersion: (user.sessionVersion || 1) + 1 };
        delete next.mfaPendingSecretEnc;
        await saveStoredAccount(next);
        log("info", "MFA ativado", { user: user.id });
        await recordAudit("mfa-enabled", { user, ip });
        // Sessões antigas morrem; esta sessão continua com cookie novo.
        return send(req, res, 200, { ok: true, recoveryCodes, user: publicUser(next) }, { "set-cookie": sessionCookie(createSessionToken(next, config.sessionSecret)) });
      }
      if (req.method === "POST" && path === "/auth/mfa/disable") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        const body = await readBody(req).catch(() => null);
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.password || "")?.id === user.id;
        const codeOk = (await verifyCurrentMfa(user, body?.code)).ok;
        if (!passwordOk || !codeOk) return fail(req, res, 401, "mfa_disable_invalid");
        const next = { ...user, mfaEnabled: false, sessionVersion: (user.sessionVersion || 1) + 1 };
        delete next.mfaSecretEnc; delete next.mfaPendingSecretEnc; delete next.mfaRecoveryHashes; delete next.mfaLastUsedStep;
        await saveStoredAccount(next);
        log("warn", "MFA desativado", { user: user.id });
        await recordAudit("mfa-disabled", { user, ip });
        return send(req, res, 200, { ok: true, user: publicUser(next) }, { "set-cookie": sessionCookie(createSessionToken(next, config.sessionSecret)) });
      }

      // Criar conta da holding: primeira conta (administrador) só quando ainda
      // não existe usuário, ou com chave admin fora do app. Depois disso,
      // administrador/coadministrador cria as outras dentro do Sinal.
      if (req.method === "POST" && path === "/auth/holding") {
        if (!config.sessionSecret) return fail(req, res, 503, "login_not_configured");
        const body = await readBody(req).catch(() => null);
        const passwordError = validatePassword(body?.password, { email: body?.email, name: body?.name });
        if (passwordError) return fail(req, res, 400, passwordError);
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
        await recordAudit("holding-created", { user: account, target: account.holdingName || account.holdingId, ip });
        return send(req, res, 201, { ok: true, user: publicUser(account) }, { "set-cookie": sessionCookie(token) });
      }
      // Backup criptografado: só admin/co-admin ou chave admin. O arquivo
      // sai criptografado com a chave do servidor e checksum; restaurar é
      // só por comando do dono (backup-cli), nunca por esta API. Pela tela,
      // baixar exige senha atual (+ MFA quando ativo), como as outras ações
      // sensíveis: sessão roubada sozinha não leva o backup. GET fica só
      // para a chave admin (automação do dono fora do navegador).
      if (req.method === "GET" && path === "/api/backup/status") {
        if (!(await requireActor(req, res, { adminOnly: true }))) return;
        const meta = store.loadBackupMeta ? await store.loadBackupMeta().catch(() => null) : null;
        return send(req, res, 200, { ok: true, lastExportAt: meta?.lastExportAt || null, lastExportBy: meta?.lastExportBy || null });
      }
      if (req.method === "POST" && path === "/api/backup/export") {
        const user = await sessionUser(req);
        if (!user) return fail(req, res, 401, "unauthorized");
        if (user.holdingId !== "micheleto-company") return fail(req, res, 403, "forbidden_holding");
        if (!canManageAccounts(user)) return fail(req, res, 403, "forbidden");
        const body = await readBody(req).catch(() => null);
        const guard = await sharedGuardCheck(user.email, ip);
        if (!guard.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: guard.retryAfterSeconds }, { "retry-after": String(guard.retryAfterSeconds) });
        const passwordOk = authenticateCorporateUser(await allCorporateUsers(), user.email, body?.password || "")?.id === user.id;
        let codeOk = true;
        if (passwordOk && user.mfaEnabled === true) codeOk = (await verifyCurrentMfa(user, body?.code)).ok;
        if (!passwordOk || !codeOk) {
          const after = await sharedGuardFailure(user.email, ip);
          if (!after.ok) return send(req, res, 429, { ok: false, error: "login_locked", retryAfterSeconds: after.retryAfterSeconds }, { "retry-after": String(after.retryAfterSeconds) });
          return fail(req, res, 401, "backup_export_invalid");
        }
        await sharedGuardSuccess(user.email, ip);
        try {
          const backup = await createBackup(store);
          if (store.saveBackupMeta) await store.saveBackupMeta({ lastExportAt: backup.createdAt, lastExportBy: user.id }).catch(() => {});
          log("info", "backup exportado pelo admin", { createdAt: backup.createdAt, by: user.id });
          await recordAudit("backup-exported", { user, ip });
          return send(req, res, 200, backup, {
            "content-disposition": `attachment; filename="sinal-backup-${backup.createdAt.slice(0, 10)}.json"`,
          });
        } catch {
          return fail(req, res, 503, "backup_unavailable");
        }
      }
      if (req.method === "GET" && path === "/api/backup/export") {
        const actor = await requireActor(req, res, { adminOnly: true });
        if (!actor) return;
        if (actor.kind !== "api") return fail(req, res, 403, "backup_export_password_required");
        try {
          const backup = await createBackup(store);
          if (store.saveBackupMeta) await store.saveBackupMeta({ lastExportAt: backup.createdAt, lastExportBy: "api" }).catch(() => {});
          log("info", "backup exportado pela chave admin", { createdAt: backup.createdAt });
          await recordAudit("backup-exported", { actor: "chave admin", ip });
          return send(req, res, 200, backup, {
            "content-disposition": `attachment; filename="sinal-backup-${backup.createdAt.slice(0, 10)}.json"`,
          });
        } catch {
          return fail(req, res, 503, "backup_unavailable");
        }
      }

      // Experimentos e decisões: registro permanente no servidor (KV em
      // produção), não mais só neste aparelho. Leitura para quem usa
      // relatórios; gravação só admin/co-admin (canEditData da tela).
      // Trilha de auditoria de segurança: leitura só admin/co-admin (ou
      // chave admin), últimas 100 ações, IP mascarado, sem segredo.
      if (req.method === "GET" && path === "/api/audit") {
        if (!(await requireActor(req, res, { adminOnly: true }))) return;
        const entries = store.loadSecurityAudit ? await store.loadSecurityAudit(100).catch(() => []) : [];
        return send(req, res, 200, { ok: true, entries: [...entries].reverse(), source: "servidor" });
      }

      if (req.method === "GET" && path === "/api/experiments") {
        const actor = await requireActor(req, res);
        if (!actor) return;
        if (actor.user && actor.user.accessLevel === "production") return fail(req, res, 403, "forbidden");
        const experiments = store.loadExperiments ? await store.loadExperiments() : [];
        return send(req, res, 200, { ok: true, experiments, source: "servidor" });
      }
      if (req.method === "PUT" && path === "/api/experiments") {
        const actor = await requireActor(req, res, { adminOnly: true });
        if (!actor) return;
        const body = await readBody(req, 262_144);
        const experiments = validateExperiments(body.experiments);
        if (!experiments) return fail(req, res, 400, "experiments_invalid");
        await store.saveExperiments(experiments);
        log("info", "experimentos salvos no servidor", { total: experiments.length, by: actor.user?.id || "api" });
        return send(req, res, 200, { ok: true, experiments, source: "servidor" });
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
        const passwordError = validatePassword(body?.password, { email: body?.email, name: body?.name });
        if (passwordError) return fail(req, res, 400, passwordError);
        const invalid = validateAccountInput(body, { actor, existing: await allCorporateUsers(), knownBrands: KNOWN_BRANDS });
        if (invalid) return fail(req, res, invalid === "forbidden_access_level" ? 403 : 400, invalid);
        const account = await saveStoredAccount(buildCorporateAccount(body, { actor }));
        log("info", "conta corporativa criada", { holding: actor.holdingId, user: account.id, accessLevel: account.accessLevel, by: actor.id });
        await recordAudit("account-created", { user: actor, target: account.email, detail: account.accessLevel, ip });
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
        // Revogar sessões (ou desativar) sobe a versão: cookie antigo morre
        // na hora, mesmo assinado e dentro da validade.
        if (body.revokeSessions === true || next.active === false) next.sessionVersion = (target.sessionVersion || 1) + 1;
        const invalid = validateAccountInput({ ...next, email: next.email }, { actor, existing: (await allCorporateUsers()).filter((u) => u.id !== next.id), knownBrands: KNOWN_BRANDS, allowOwnerEmail: isOwnerEmail(target.email) });
        if (invalid) return fail(req, res, invalid === "forbidden_access_level" ? 403 : 400, invalid);
        const adminsLeft = (await allCorporateUsers()).filter((u) => u.holdingId === actor.holdingId && u.id !== next.id && u.accessLevel === "admin" && u.active !== false).length + (next.accessLevel === "admin" && next.active !== false ? 1 : 0);
        if (!adminsLeft) return fail(req, res, 400, "last_admin_required");
        await saveStoredAccount({ ...target, ...next, passwordHash: target.passwordHash });
        log("info", "conta corporativa atualizada", { holding: actor.holdingId, user: next.id, by: actor.id });
        await recordAudit(next.active === false ? "account-deactivated" : "account-updated", { user: actor, target: next.email, detail: next.accessLevel, ip });
        return send(req, res, 200, { ok: true, account: publicUser(next) });
      }

      // Início do OAuth: só admin gera a URL (state aleatório, uso único).
      if (req.method === "POST" && path === "/auth/linkedin/start") {
        const actor = await requireActor(req, res, { adminOnly: true, brand: LINKEDIN_BRAND, channel: "linkedin" });
        if (!actor) return;
        await readBody(req).catch(() => ({}));
        if (config.missingForOAuth.length) {
          return send(req, res, 503, {
            ok: false,
            error: "oauth_not_configured",
            missingConfig: config.missingForOAuth,
          });
        }
        const state = signedState(stateSecret, STATE_TTL_MS, Date.now(), {
          kind: actor.kind,
          userId: actor.user?.id || null,
          holdingId: actor.user?.holdingId || null,
          brand: LINKEDIN_BRAND,
          channel: "linkedin",
        });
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
        const claims = parseSignedState(state, stateSecret);
        const validState = claims !== null && claims.channel === "linkedin" && claims.brand === LINKEDIN_BRAND && !usedStates.has(state);
        if (validState) markStateUsed(state);
        if (!validState) {
          log("warn", "oauth linkedin callback inválido", { ip });
          return fail(req, res, 400, "invalid_oauth_callback");
        }
        // O retorno precisa ser da mesma sessão que clicou em Conectar:
        // ninguém conclui a conexão em nome de outra holding ou usuário.
        if (claims.kind === "session") {
          const actor = await sessionUser(req);
          if (!actor || actor.id !== claims.userId || actor.holdingId !== claims.holdingId || !canManageAccounts(actor)) {
            log("warn", "oauth linkedin retorno de outra sessão recusado", { ip });
            return fail(req, res, 403, "oauth_session_mismatch");
          }
        }
        if (oauthError) {
          log("warn", "oauth linkedin recusado pelo usuário", { error: oauthError });
          return redirect(res, config.frontendRedirectUrl, "linkedin=recusado");
        }
        if (!code) return fail(req, res, 400, "invalid_oauth_callback");
        const token = await exchangeCodeForToken(config, code, fetchImpl);
        const user = await fetchUserInfo(token.access_token, fetchImpl).catch(() => ({}));
        await store.saveConnection({
          accessToken: token.access_token,
          refreshToken: token.refresh_token || null,
          scope: token.scope || config.linkedin.scopes,
          expiresAt: Date.now() + (token.expires_in || 0) * 1000,
          memberSub: user.sub || null,
          memberName: user.name || null,
          brand: LINKEDIN_BRAND,
          holdingId: claims.holdingId || null,
          connectedBy: claims.userId || "api-admin",
          connectedAt: new Date().toISOString(),
        });
        log("info", "linkedin conectado via oauth", { member: user.name || "sem nome" });
        // Aguarda a primeira leitura antes de voltar: em serverless, trabalho
        // solto depois da resposta pode ser congelado e o dado nunca aparece.
        await runSync().catch(() => {});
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
        if (!(await requireActor(req, res, { adminOnly: true, brand: LINKEDIN_BRAND, channel: "linkedin" }))) return;
        await readBody(req).catch(() => ({}));
        const result = await runSync();
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "POST" && path === "/api/disconnect/linkedin") {
        const actor = await requireActor(req, res, { adminOnly: true, brand: LINKEDIN_BRAND, channel: "linkedin" });
        if (!actor) return;
        await readBody(req).catch(() => ({}));
        const connection = await store.loadConnection();
        let revoked = false;
        if (connection?.accessToken && !config.missingForOAuth.length) {
          revoked = await revokeToken(config, connection.accessToken, fetchImpl).catch(() => false);
        }
        await store.clearConnection();
        // Reset completo desta conexão: snapshot salvo da Micheleto Growth
        // também sai, para testar do zero. Conta do Dono e outras empresas
        // não são tocadas.
        const snapshotsRemoved = await store.clearSnapshots(LINKEDIN_BRAND);
        log("info", "linkedin desconectado e zerado pelo admin", { revoked: String(revoked), snapshotsRemoved });
        await recordAudit("provider-disconnected", { user: actor.user, actor: actor.user ? null : "chave admin", target: "linkedin:micheleto-growth", ip });
        return send(req, res, 200, { ok: true, connected: false, revoked, snapshotsRemoved, snapshot: null });
      }

      if (req.method === "GET" && path === "/api/metrics/linkedin") {
        const brand = url.searchParams.get("brand") || LINKEDIN_BRAND;
        if (!KNOWN_BRANDS.includes(brand)) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand, channel: "linkedin" }))) return;
        let latest = await store.latestSnapshot(brand);
        const staleAfterMs = config.syncIntervalMinutes * 60_000;
        const isStale = (snap) =>
          !snap || Date.now() - new Date(snap.fetchedAt).getTime() > staleAfterMs;
        const connected = Boolean((await store.loadConnection())?.accessToken);
        let syncReason = null;
        if (isStale(latest) && brand === LINKEDIN_BRAND && connected) {
          // Leitura fresca aguardada: quem abre a página vê o dado real da
          // API oficial agora, não um snapshot velho ou vazio.
          const result = await runSync().catch(() => ({ ok: false, reason: "sync_failed" }));
          if (result?.ok) latest = result.snapshot;
          else syncReason = result?.reason || "sync_failed";
        }
        return send(req, res, 200, {
          ok: true,
          brand,
          connected,
          stale: isStale(latest),
          syncReason,
          snapshot: latest,
        });
      }

      if (req.method === "GET" && path === "/api/metrics/linkedin/history") {
        const brand = url.searchParams.get("brand") || LINKEDIN_BRAND;
        if (!KNOWN_BRANDS.includes(brand)) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand, channel: "linkedin" }))) return;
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



      // Google gratuito em um toque (Analytics 4, Search Console, YouTube;
      // Google Ads com token de desenvolvedor aprovado). Uma conexão por
      // empresa, isolamento total, leitura frequente com fonte e hora.
      const googleBrand = (value) => (KNOWN_BRANDS.includes(value) ? value : null);
      if (req.method === "POST" && path === "/auth/google/start") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        if (config.missingForGoogle.length) {
          return send(req, res, 503, { ok: false, error: "oauth_not_configured", missingConfig: config.missingForGoogle });
        }
        const state = signedState(stateSecret, STATE_TTL_MS, Date.now(), {
          kind: actor.kind, userId: actor.user?.id || null,
          holdingId: actor.user?.holdingId || null, brand, channel: "google",
        });
        return send(req, res, 200, { ok: true, authorizeUrl: buildGoogleAuthorizeUrl(config, state), expiresInSeconds: STATE_TTL_MS / 1000 });
      }

      if (req.method === "GET" && path === "/auth/google/callback") {
        const code = url.searchParams.get("code") || "";
        const state = url.searchParams.get("state") || "";
        const oauthError = url.searchParams.get("error");
        const claims = parseSignedState(state, stateSecret);
        const validState = claims !== null && claims.channel === "google" && googleBrand(claims.brand) && !usedStates.has(state);
        if (validState) markStateUsed(state);
        if (!validState) { log("warn", "oauth google callback inválido", { ip }); return fail(req, res, 400, "invalid_oauth_callback"); }
        if (claims.kind === "session") {
          const actor = await sessionUser(req);
          if (!actor || actor.id !== claims.userId || actor.holdingId !== claims.holdingId || !canManageAccounts(actor)) {
            log("warn", "oauth google retorno de outra sessão recusado", { ip });
            return fail(req, res, 403, "oauth_session_mismatch");
          }
        }
        if (oauthError) return redirect(res, config.frontendRedirectUrl, "google=recusado");
        if (!code) return fail(req, res, 400, "invalid_oauth_callback");
        const token = await exchangeGoogleCode(config, code, fetchImpl);
        const user = await fetchGoogleUserInfo(token.access_token, fetchImpl).catch(() => ({}));
        const previous = await store.loadProviderConnection("google", claims.brand);
        await store.saveProviderConnection("google", claims.brand, {
          accessToken: token.access_token,
          // Reconectar sem refresh novo mantém o refresh anterior válido.
          refreshToken: token.refresh_token || previous?.refreshToken || null,
          scope: token.scope || googleScopes(config),
          expiresAt: Date.now() + (token.expires_in || 3600) * 1000,
          accountEmail: user.email || null,
          accountName: user.name || null,
          brand: claims.brand,
          holdingId: claims.holdingId || null,
          connectedBy: claims.userId || "api-admin",
          connectedAt: new Date().toISOString(),
          selection: previous?.selection || {},
        });
        log("info", "google conectado via oauth", { brand: claims.brand });
        return redirect(res, config.frontendRedirectUrl, "google=conectado");
      }

      if (req.method === "GET" && path === "/api/google/status") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { brand });
        if (!actor) return;
        const connection = await store.loadProviderConnection("google", brand);
        return send(req, res, 200, {
          ok: true, brand,
          google: {
            configured: config.missingForGoogle.length === 0,
            missingConfig: actor.role === "admin" ? config.missingForGoogle : undefined,
            connected: Boolean(connection?.accessToken || connection?.refreshToken),
            accountEmail: connection?.accountEmail || null,
            accountName: connection?.accountName || null,
            connectedAt: connection?.connectedAt || null,
            selection: connection?.selection || {},
            adsReady: Boolean(config.google.adsDeveloperToken),
          },
        });
      }

      if (req.method === "GET" && path === "/api/google/options") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const connection = await freshGoogleConnection({ config, store, brand, fetchImpl }).catch(() => null);
        if (!connection?.accessToken) return fail(req, res, 409, "not_connected");
        const errors = {};
        const read = async (name, fn) => { try { return await fn(); } catch (err) { errors[name] = err.status ? `http_${err.status}` : "network_error"; return []; } };
        const [ga4, searchConsole, youtube, googleAds] = await Promise.all([
          read("ga4", () => listGa4Properties(connection.accessToken, fetchImpl)),
          read("searchConsole", () => listSearchConsoleSites(connection.accessToken, fetchImpl)),
          read("youtube", () => listYoutubeChannels(connection.accessToken, fetchImpl)),
          config.google.adsDeveloperToken
            ? read("googleAds", () => listGoogleAdsCustomers(config, connection.accessToken, fetchImpl))
            : [],
        ]);
        return send(req, res, 200, { ok: true, brand, options: { ga4, searchConsole, youtube, googleAds }, errors });
      }

      if (req.method === "POST" && path === "/api/google/select") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const connection = await freshGoogleConnection({ config, store, brand, fetchImpl }).catch(() => null);
        if (!connection?.accessToken) return fail(req, res, 409, "not_connected");
        // Só aceita conta/propriedade que a conta conectada realmente enxerga.
        const [ga4, sites, channels, ads] = await Promise.all([
          listGa4Properties(connection.accessToken, fetchImpl).catch(() => []),
          listSearchConsoleSites(connection.accessToken, fetchImpl).catch(() => []),
          listYoutubeChannels(connection.accessToken, fetchImpl).catch(() => []),
          config.google.adsDeveloperToken ? listGoogleAdsCustomers(config, connection.accessToken, fetchImpl).catch(() => []) : [],
        ]);
        const pick = (list, id) => (id == null || id === "" ? null : list.find((o) => o.id === String(id)) || undefined);
        const ga4Pick = pick(ga4, body.ga4PropertyId);
        const scPick = pick(sites, body.searchConsoleSite);
        const ytPick = pick(channels, body.youtubeChannelId);
        const adsPick = pick(ads, body.googleAdsCustomerId);
        if ([ga4Pick, scPick, ytPick, adsPick].some((v) => v === undefined)) return fail(req, res, 400, "unknown_selection");
        const selection = {
          ga4PropertyId: ga4Pick?.id || null, ga4PropertyName: ga4Pick?.name || null,
          searchConsoleSite: scPick?.id || null,
          youtubeChannelId: ytPick?.id || null, youtubeChannelName: ytPick?.name || null,
          googleAdsCustomerId: adsPick?.id || null,
        };
        await store.saveProviderConnection("google", brand, { ...connection, selection });
        const result = await syncGoogle({ config, store, brand, fetchImpl }).catch(() => ({ ok: false }));
        return send(req, res, 200, { ok: true, brand, selection, snapshot: result.snapshot || null });
      }


      // Atualização frequente do Google: cron diário do Hobby + leitura ao
      // abrir quando o snapshot envelhece. Não é tempo real instantâneo.
      if (req.method === "GET" && path === "/cron/google") {
        const bearer = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
        const cronOk = config.cronSecret && safeEqual(bearer, config.cronSecret);
        if (!cronOk && !requireAuth(req, res, { adminOnly: true })) return;
        const results = {};
        for (const brand of KNOWN_BRANDS) {
          const result = await syncGoogle({ config, store, brand, fetchImpl }).catch(() => ({ ok: false, reason: "sync_failed" }));
          results[brand] = result.ok ? "ok" : result.reason || "sync_failed";
          const metaResult = await syncMeta({ config, store, brand, fetchImpl }).catch(() => ({ ok: false, reason: "sync_failed" }));
          results[`meta:${brand}`] = metaResult.ok ? "ok" : metaResult.reason || "sync_failed";
          const tiktokResult = await syncTikTok({ config, store, brand, fetchImpl }).catch(() => ({ ok: false, reason: "sync_failed" }));
          results[`tiktok:${brand}`] = tiktokResult.ok ? "ok" : tiktokResult.reason || "sync_failed";
        }
        return send(req, res, 200, { ok: true, results });
      }

      if (req.method === "POST" && path === "/api/sync/google") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const result = await syncGoogle({ config, store, brand, fetchImpl });
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "GET" && path === "/api/metrics/google") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand }))) return;
        let latest = await store.latestSnapshot(`google:${brand}`);
        const connected = Boolean((await store.loadProviderConnection("google", brand))?.accessToken);
        const stale = !latest || Date.now() - new Date(latest.fetchedAt).getTime() > config.syncIntervalMinutes * 60_000;
        if (stale && connected) {
          const result = await syncGoogle({ config, store, brand, fetchImpl }).catch(() => null);
          if (result?.ok) latest = result.snapshot;
        }
        return send(req, res, 200, { ok: true, brand, connected, snapshot: latest });
      }

      if (req.method === "POST" && path === "/api/disconnect/google") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        const connection = await store.loadProviderConnection("google", brand);
        let revoked = false;
        if (connection?.refreshToken || connection?.accessToken) {
          revoked = await revokeGoogleToken(connection.refreshToken || connection.accessToken, fetchImpl).catch(() => false);
        }
        await store.clearProviderConnection("google", brand);
        const snapshotsRemoved = await store.clearSnapshots(`google:${brand}`);
        log("info", "google desconectado e zerado pelo admin", { brand, revoked: String(revoked), snapshotsRemoved });
        await recordAudit("provider-disconnected", { user: actor.user, actor: actor.user ? null : "chave admin", target: "google:" + brand, ip });
        return send(req, res, 200, { ok: true, connected: false, revoked, snapshotsRemoved, snapshot: null });
      }


      // Meta gratuita em um toque (Instagram, Facebook e Meta Ads em um
      // único Facebook Login somente leitura). Uma conexão por empresa,
      // isolamento total, leitura frequente com fonte e hora.
      if (req.method === "POST" && path === "/auth/meta/start") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        if (config.missingForMeta.length) {
          return send(req, res, 503, { ok: false, error: "oauth_not_configured", missingConfig: config.missingForMeta });
        }
        const state = signedState(stateSecret, STATE_TTL_MS, Date.now(), {
          kind: actor.kind, userId: actor.user?.id || null,
          holdingId: actor.user?.holdingId || null, brand, channel: "meta",
        });
        return send(req, res, 200, { ok: true, authorizeUrl: buildMetaAuthorizeUrl(config, state), expiresInSeconds: STATE_TTL_MS / 1000 });
      }

      if (req.method === "GET" && path === "/auth/meta/callback") {
        const code = url.searchParams.get("code") || "";
        const state = url.searchParams.get("state") || "";
        const oauthError = url.searchParams.get("error");
        const claims = parseSignedState(state, stateSecret);
        const validState = claims !== null && claims.channel === "meta" && googleBrand(claims.brand) && !usedStates.has(state);
        if (validState) markStateUsed(state);
        if (!validState) { log("warn", "oauth meta callback inválido", { ip }); return fail(req, res, 400, "invalid_oauth_callback"); }
        if (claims.kind === "session") {
          const actor = await sessionUser(req);
          if (!actor || actor.id !== claims.userId || actor.holdingId !== claims.holdingId || !canManageAccounts(actor)) {
            log("warn", "oauth meta retorno de outra sessão recusado", { ip });
            return fail(req, res, 403, "oauth_session_mismatch");
          }
        }
        if (oauthError) return redirect(res, config.frontendRedirectUrl, "meta=recusado");
        if (!code) return fail(req, res, 400, "invalid_oauth_callback");
        const token = await exchangeMetaCode(config, code, fetchImpl);
        const user = await fetchMetaUser(config, token.access_token, fetchImpl).catch(() => ({}));
        const previous = await store.loadProviderConnection("meta", claims.brand);
        await store.saveProviderConnection("meta", claims.brand, {
          accessToken: token.access_token,
          refreshToken: null,
          scope: META_SCOPES.join(","),
          expiresAt: token.expires_in ? Date.now() + token.expires_in * 1000 : null,
          accountEmail: user.email || null,
          accountName: user.name || null,
          brand: claims.brand,
          holdingId: claims.holdingId || null,
          connectedBy: claims.userId || "api-admin",
          connectedAt: new Date().toISOString(),
          selection: previous?.selection || {},
        });
        // Uma única conta de anúncios autorizada entra sozinha, sem misturar
        // outras: conectar e o dado real já aparece na empresa.
        try {
          const autoAds = pickAutoAdAccount(await listMetaAdAccounts(config, token.access_token, fetchImpl));
          if (autoAds && previous?.selection?.adAccountId !== autoAds.id) {
            const saved = await store.loadProviderConnection("meta", claims.brand);
            await store.saveProviderConnection("meta", claims.brand, {
              ...saved,
              selection: { ...(saved?.selection || {}), adAccountId: autoAds.id, adAccountName: autoAds.name },
            });
            await syncMeta({ config, store, brand: claims.brand, fetchImpl }).catch(() => null);
          }
        } catch { /* descoberta falhou: seletor em Conectar contas resolve */ }
        log("info", "meta conectado via oauth", { brand: claims.brand });
        return redirect(res, config.frontendRedirectUrl, "meta=conectado");
      }

      if (req.method === "GET" && path === "/api/meta/status") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { brand });
        if (!actor) return;
        const connection = await store.loadProviderConnection("meta", brand);
        return send(req, res, 200, {
          ok: true, brand,
          meta: {
            configured: config.missingForMeta.length === 0,
            missingConfig: actor.role === "admin" ? config.missingForMeta : undefined,
            connected: Boolean(connection?.accessToken),
            accountEmail: connection?.accountEmail || null,
            accountName: connection?.accountName || null,
            connectedAt: connection?.connectedAt || null,
            selection: connection?.selection || {},
          },
        });
      }

      if (req.method === "GET" && path === "/api/meta/options") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const connection = await store.loadProviderConnection("meta", brand);
        if (!connection?.accessToken) return fail(req, res, 409, "not_connected");
        const errors = {};
        const read = async (name, fn) => { try { return await fn(); } catch (err) { errors[name] = err.status ? `http_${err.status}` : "network_error"; log("warn", "meta options leitura falhou", { brand, name, detail: String(err.message || "").slice(0, 200) }); return []; } };
        const [pages, adAccounts] = await Promise.all([
          read("pages", () => listMetaPages(config, connection.accessToken, fetchImpl)),
          read("adAccounts", () => listMetaAdAccounts(config, connection.accessToken, fetchImpl)),
        ]);
        const instagram = pages.flatMap((p) => (p.instagram ? [{ ...p.instagram, pageId: p.id, pageName: p.name }] : []));
        // Conexão antiga sem conta escolhida: se só uma foi autorizada,
        // seleciona ela agora e já sincroniza, sem pedir reconectar.
        let selection = connection.selection || {};
        let snapshot = null;
        const autoAds = selection.adAccountId ? null : pickAutoAdAccount(adAccounts);
        if (autoAds) {
          selection = { ...selection, adAccountId: autoAds.id, adAccountName: autoAds.name };
          await store.saveProviderConnection("meta", brand, { ...connection, selection });
          snapshot = (await syncMeta({ config, store, brand, fetchImpl }).catch(() => null))?.snapshot || null;
        }
        return send(req, res, 200, { ok: true, brand, options: { facebook: pages, instagram, metaAds: adAccounts }, selection, snapshot, errors });
      }

      if (req.method === "POST" && path === "/api/meta/select") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const connection = await store.loadProviderConnection("meta", brand);
        if (!connection?.accessToken) return fail(req, res, 409, "not_connected");
        // Só aceita página/perfil/conta que a conta conectada realmente enxerga.
        const [pages, adAccounts] = await Promise.all([
          listMetaPages(config, connection.accessToken, fetchImpl).catch(() => []),
          listMetaAdAccounts(config, connection.accessToken, fetchImpl).catch(() => []),
        ]);
        // Campo ausente mantém a escolha atual: escolher Meta Ads nunca
        // apaga Instagram/Facebook já ligados, e vice-versa.
        const previousSelection = connection.selection || {};
        const pagePick = !("pageId" in body) ? undefined
          : body.pageId == null || body.pageId === "" ? null
          : pages.find((p) => p.id === String(body.pageId)) || "unknown";
        const igPick = !("instagramId" in body) ? undefined
          : body.instagramId == null || body.instagramId === "" ? null
          : pages.flatMap((p) => (p.instagram ? [{ ...p.instagram, pageId: p.id }] : [])).find((i) => i.id === String(body.instagramId)) || "unknown";
        const adsPick = !("adAccountId" in body) ? undefined
          : body.adAccountId == null || body.adAccountId === "" ? null
          : adAccounts.find((a) => a.id === String(body.adAccountId)) || "unknown";
        if ([pagePick, igPick, adsPick].some((v) => v === "unknown")) return fail(req, res, 400, "unknown_selection");
        // Instagram escolhido define a página dele; sem página não há leitura.
        const page = igPick ? pages.find((p) => p.id === igPick.pageId) : pagePick;
        const selection = {
          pageId: page === undefined ? previousSelection.pageId || null : page?.id || null,
          pageName: page === undefined ? previousSelection.pageName || null : page?.name || null,
          instagramId: igPick === undefined ? previousSelection.instagramId || null : igPick?.id || null,
          instagramName: igPick === undefined ? previousSelection.instagramName || null : igPick?.name || null,
          adAccountId: adsPick === undefined ? previousSelection.adAccountId || null : adsPick?.id || null,
          adAccountName: adsPick === undefined ? previousSelection.adAccountName || null : adsPick?.name || null,
        };
        await store.saveProviderConnection("meta", brand, { ...connection, selection });
        const result = await syncMeta({ config, store, brand, fetchImpl }).catch(() => ({ ok: false }));
        return send(req, res, 200, { ok: true, brand, selection, snapshot: result.snapshot || null });
      }

      if (req.method === "POST" && path === "/api/sync/meta") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const result = await syncMeta({ config, store, brand, fetchImpl });
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "GET" && path === "/api/metrics/meta") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand }))) return;
        let latest = await store.latestSnapshot(`meta:${brand}`);
        const connected = Boolean((await store.loadProviderConnection("meta", brand))?.accessToken);
        const stale = !latest || Date.now() - new Date(latest.fetchedAt).getTime() > config.syncIntervalMinutes * 60_000;
        if (stale && connected) {
          const result = await syncMeta({ config, store, brand, fetchImpl }).catch(() => null);
          if (result?.ok) latest = result.snapshot;
        }
        return send(req, res, 200, { ok: true, brand, connected, snapshot: latest });
      }

      if (req.method === "POST" && path === "/api/disconnect/meta") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        const connection = await store.loadProviderConnection("meta", brand);
        let revoked = false;
        if (connection?.accessToken) {
          revoked = await revokeMetaToken(config, connection.accessToken, fetchImpl).catch(() => false);
        }
        await store.clearProviderConnection("meta", brand);
        const snapshotsRemoved = await store.clearSnapshots(`meta:${brand}`);
        log("info", "meta desconectado e zerado pelo admin", { brand, revoked: String(revoked), snapshotsRemoved });
        await recordAudit("provider-disconnected", { user: actor.user, actor: actor.user ? null : "chave admin", target: "meta:" + brand, ip });
        return send(req, res, 200, { ok: true, connected: false, revoked, snapshotsRemoved, snapshot: null });
      }

      // TikTok gratuito em um toque (Login Kit v2 somente leitura: perfil,
      // estatísticas e vídeos). Uma conexão por empresa, isolamento total,
      // leitura frequente com fonte e hora. Sem escolha de conta: a conta
      // é a que autorizou na tela oficial do TikTok.
      if (req.method === "POST" && path === "/auth/tiktok/start") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        if (config.missingForTikTok.length) {
          return send(req, res, 503, { ok: false, error: "oauth_not_configured", missingConfig: config.missingForTikTok });
        }
        const state = signedState(stateSecret, STATE_TTL_MS, Date.now(), {
          kind: actor.kind, userId: actor.user?.id || null,
          holdingId: actor.user?.holdingId || null, brand, channel: "tiktok",
        });
        return send(req, res, 200, { ok: true, authorizeUrl: buildTikTokAuthorizeUrl(config, state), expiresInSeconds: STATE_TTL_MS / 1000 });
      }

      if (req.method === "GET" && path === "/auth/tiktok/callback") {
        const code = url.searchParams.get("code") || "";
        const state = url.searchParams.get("state") || "";
        const oauthError = url.searchParams.get("error");
        const claims = parseSignedState(state, stateSecret);
        const validState = claims !== null && claims.channel === "tiktok" && googleBrand(claims.brand) && !usedStates.has(state);
        if (validState) markStateUsed(state);
        if (!validState) { log("warn", "oauth tiktok callback inválido", { ip }); return fail(req, res, 400, "invalid_oauth_callback"); }
        if (claims.kind === "session") {
          const actor = await sessionUser(req);
          if (!actor || actor.id !== claims.userId || actor.holdingId !== claims.holdingId || !canManageAccounts(actor)) {
            log("warn", "oauth tiktok retorno de outra sessão recusado", { ip });
            return fail(req, res, 403, "oauth_session_mismatch");
          }
        }
        if (oauthError) return redirect(res, config.frontendRedirectUrl, "tiktok=recusado");
        if (!code) return fail(req, res, 400, "invalid_oauth_callback");
        const token = await exchangeTikTokCode(config, code, fetchImpl);
        const user = await fetchTikTokUser(token.access_token, fetchImpl).catch(() => null);
        await store.saveProviderConnection("tiktok", claims.brand, {
          accessToken: token.access_token,
          refreshToken: token.refresh_token || null,
          scope: token.scope || TIKTOK_SCOPES.join(","),
          expiresAt: Date.now() + (token.expires_in || 86_400) * 1000,
          refreshExpiresAt: token.refresh_expires_in ? Date.now() + token.refresh_expires_in * 1000 : null,
          openId: token.open_id || user?.openId || null,
          accountName: user?.displayName || null,
          brand: claims.brand,
          holdingId: claims.holdingId || null,
          connectedBy: claims.userId || "api-admin",
          connectedAt: new Date().toISOString(),
        });
        log("info", "tiktok conectado via oauth", { brand: claims.brand });
        // Primeira leitura aguardada: quem volta já vê o dado real, sem
        // esperar o cron. Falha de leitura não desfaz a conexão.
        await syncTikTok({ config, store, brand: claims.brand, fetchImpl }).catch(() => null);
        return redirect(res, config.frontendRedirectUrl, "tiktok=conectado");
      }

      if (req.method === "GET" && path === "/api/tiktok/status") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { brand });
        if (!actor) return;
        const connection = await store.loadProviderConnection("tiktok", brand);
        return send(req, res, 200, {
          ok: true, brand,
          tiktok: {
            configured: config.missingForTikTok.length === 0,
            missingConfig: actor.role === "admin" ? config.missingForTikTok : undefined,
            connected: Boolean(connection?.accessToken || connection?.refreshToken),
            accountName: connection?.accountName || null,
            connectedAt: connection?.connectedAt || null,
            tokenExpiresAt: connection?.expiresAt ? new Date(connection.expiresAt).toISOString() : null,
          },
        });
      }

      if (req.method === "POST" && path === "/api/sync/tiktok") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { adminOnly: true, brand }))) return;
        const result = await syncTikTok({ config, store, brand, fetchImpl });
        return send(req, res, result.ok ? 200 : 409, result);
      }

      if (req.method === "GET" && path === "/api/metrics/tiktok") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand }))) return;
        let latest = await store.latestSnapshot(`tiktok:${brand}`);
        const connection = await store.loadProviderConnection("tiktok", brand);
        const connected = Boolean(connection?.accessToken || connection?.refreshToken);
        const stale = !latest || Date.now() - new Date(latest.fetchedAt).getTime() > config.syncIntervalMinutes * 60_000;
        if (stale && connected) {
          const result = await syncTikTok({ config, store, brand, fetchImpl }).catch(() => null);
          if (result?.ok) latest = result.snapshot;
        }
        return send(req, res, 200, { ok: true, brand, connected, snapshot: latest });
      }

      if (req.method === "POST" && path === "/api/disconnect/tiktok") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        // Renova antes de revogar quando o access token já venceu (24h),
        // para a revogação valer no TikTok e não só aqui.
        const connection = await freshTikTokConnection({ config, store, brand, fetchImpl })
          .catch(() => store.loadProviderConnection("tiktok", brand));
        let revoked = false;
        if (connection?.accessToken && !config.missingForTikTok.length) {
          revoked = await revokeTikTokToken(config, connection.accessToken, fetchImpl).catch(() => false);
        }
        await store.clearProviderConnection("tiktok", brand);
        const snapshotsRemoved = await store.clearSnapshots(`tiktok:${brand}`);
        log("info", "tiktok desconectado e zerado pelo admin", { brand, revoked: String(revoked), snapshotsRemoved });
        await recordAudit("provider-disconnected", { user: actor.user, actor: actor.user ? null : "chave admin", target: "tiktok:" + brand, ip });
        return send(req, res, 200, { ok: true, connected: false, revoked, snapshotsRemoved, snapshot: null });
      }


      // CRM gratuito via webhook, por empresa: o admin gera a chave no
      // Sinal, cola endereço + chave no CRM/automação e os eventos reais
      // (lead, negócio criado/ganho/perdido, receita) entram autenticados.
      // Sem evento, sem número: contador nunca recebido é Sem dado.
      if (req.method === "POST" && path === "/api/crm/connect") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        const previous = await store.loadProviderConnection("crm", brand).catch(() => null);
        const secret = generateCrmSecret();
        await store.saveProviderConnection("crm", brand, {
          // accessToken é o campo criptografado em repouso do store.
          accessToken: secret,
          brand,
          holdingId: actor.user?.holdingId || previous?.holdingId || null,
          connectedBy: actor.user?.id || "api-admin",
          connectedAt: previous?.connectedAt || new Date().toISOString(),
          rotatedAt: previous ? new Date().toISOString() : null,
          totals: previous?.totals || null,
          seenEventIds: previous?.seenEventIds || [],
          sourceName: previous?.sourceName || null,
          lastEventAt: previous?.lastEventAt || null,
        });
        log("info", "crm webhook chave gerada pelo admin", { brand, rotated: String(Boolean(previous)) });
        // A chave aparece só nesta resposta, para colar no CRM.
        return send(req, res, 200, { ok: true, brand, connected: true, secret, webhookPath: `/crm/webhook?brand=${brand}` });
      }

      if (req.method === "GET" && path === "/api/crm/status") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand }))) return;
        const connection = await store.loadProviderConnection("crm", brand).catch(() => null);
        return send(req, res, 200, {
          ok: true, brand,
          crm: {
            configured: true,
            connected: Boolean(connection?.accessToken),
            sourceName: connection?.sourceName || null,
            connectedAt: connection?.connectedAt || null,
            lastEventAt: connection?.lastEventAt || null,
          },
        });
      }

      if (req.method === "GET" && path === "/api/metrics/crm") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        if (!(await requireActor(req, res, { brand }))) return;
        const connection = await store.loadProviderConnection("crm", brand).catch(() => null);
        const connected = Boolean(connection?.accessToken);
        const snapshot = connected && connection.lastEventAt ? crmSnapshot(connection, brand) : null;
        return send(req, res, 200, { ok: true, brand, connected, snapshot });
      }

      if (req.method === "POST" && path === "/api/disconnect/crm") {
        const body = await readBody(req).catch(() => null);
        const brand = googleBrand(body?.brand);
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const actor = await requireActor(req, res, { adminOnly: true, brand });
        if (!actor) return;
        await store.clearProviderConnection("crm", brand);
        const snapshotsRemoved = await store.clearSnapshots(`crm:${brand}`);
        log("info", "crm desconectado e zerado pelo admin", { brand, snapshotsRemoved });
        await recordAudit("provider-disconnected", { user: actor.user, actor: actor.user ? null : "chave admin", target: "crm:" + brand, ip });
        return send(req, res, 200, { ok: true, connected: false, snapshotsRemoved, snapshot: null });
      }

      if (req.method === "POST" && path === "/api/crm/webhook") {
        const brand = googleBrand(url.searchParams.get("brand"));
        if (!brand) return fail(req, res, 400, "unknown_brand");
        const connection = await store.loadProviderConnection("crm", brand).catch(() => null);
        if (!connection?.accessToken) return fail(req, res, 503, "crm_not_connected");
        const raw = await readRawBody(req).catch(() => null);
        if (!raw) return fail(req, res, 413, "body_too_large");
        if (!verifyCrmWebhook({ rawBody: raw, headers: req.headers, secret: connection.accessToken })) {
          log("warn", "webhook crm recusado", { brand, ip });
          return fail(req, res, 401, "invalid_crm_key");
        }
        let payload;
        try { payload = JSON.parse(raw.toString("utf8")); } catch { return fail(req, res, 400, "invalid_json"); }
        const event = parseCrmEvent(payload);
        if (!event) return fail(req, res, 422, "unknown_crm_event");
        const next = applyCrmEvent(connection, event);
        if (!next) return send(req, res, 200, { ok: true, duplicate: true });
        await store.saveProviderConnection("crm", brand, next);
        await store.appendSnapshot(`crm:${brand}`, crmSnapshot(next, brand));
        log("info", "evento crm recebido", { brand, type: event.type });
        return send(req, res, 200, { ok: true, duplicate: false });
      }

      // WhatsApp Business Platform oficial (Meta Cloud API). Preparado e
      // fail-closed: sem conta/número aprovados por Guilherme e sem as
      // variáveis no servidor, status diz não conectado e nada envia.
      // Nunca o WhatsApp pessoal, sem spam e sem número inventado.
      if (req.method === "GET" && path === "/api/whatsapp/webhook") {
        const challenge = verifyWebhookSubscription(url.searchParams, config.whatsapp?.verifyToken);
        if (!challenge) return fail(req, res, config.whatsapp?.verifyToken ? 403 : 503, "webhook_verification_failed");
        res.writeHead(200, { ...SECURITY_HEADERS, "content-type": "text/plain; charset=utf-8" });
        return res.end(challenge);
      }

      if (req.method === "POST" && path === "/api/whatsapp/webhook") {
        if (!config.whatsapp?.appSecret) return fail(req, res, 503, "whatsapp_not_configured");
        const raw = await readRawBody(req).catch(() => null);
        if (!raw) return fail(req, res, 413, "body_too_large");
        if (!verifyWebhookSignature(raw, req.headers["x-hub-signature-256"], config.whatsapp.appSecret)) {
          log("warn", "webhook whatsapp assinatura recusada", { ip });
          return fail(req, res, 401, "invalid_signature");
        }
        let payload;
        try { payload = JSON.parse(raw.toString("utf8")); } catch { return fail(req, res, 400, "invalid_json"); }
        const messages = parseInboundMessages(payload);
        const optIns = store.loadWhatsappOptIns ? await store.loadWhatsappOptIns() : [];
        const decisions = [];
        for (const msg of messages) {
          let record = optIns.find((o) => o.phone === msg.phone);
          if (record?.lastMessageId === msg.messageId) { decisions.push("duplicate_ignored"); continue; }
          const keyword = consentKeyword(msg.text);
          if (!record && keyword === "opt-in") {
            // Consentimento sem escopo não recebe nada até admin definir
            // empresas/canais: escopo vazio é fechado, nunca "tudo".
            record = buildOptIn({ phone: msg.phone, brands: [], channels: [], source: "whatsapp-keyword", consentEvidence: "palavra RECEBER no WhatsApp Business" });
            optIns.push(record);
          }
          if (record) {
            record.lastInboundAt = msg.timestamp || new Date().toISOString();
            record.lastMessageId = msg.messageId;
            if (keyword === "opt-out") { record.status = "opted-out"; record.optedOutAt = new Date().toISOString(); }
            if (keyword === "opt-in" && record.status !== "opted-in") { record.status = "opted-in"; record.optedInAt = new Date().toISOString(); record.optedOutAt = null; }
          }
          // Sem provedor de resumo real no servidor ainda, summaryLines é
          // null de propósito: a decisão é fallback humano, nunca estimativa.
          const decision = decideWhatsAppReply({ text: msg.text, optIn: record || null, summaryLines: null });
          decisions.push(decision.action);
          if (store.appendWhatsappAudit) await store.appendWhatsappAudit(auditEntry({ event: "inbound", phone: msg.phone, decision: decision.action }));
          const mayAutoReply =
            config.whatsapp.autoReply &&
            !config.missingForWhatsApp.length &&
            record &&
            serviceWindowOpen(record) &&
            (decision.action === "opt-out" || canReceive(record, {}));
          if (mayAutoReply) {
            const sent = await sendWhatsAppMessage({
              config,
              fetchImpl,
              payload: { messaging_product: "whatsapp", recipient_type: "individual", to: msg.phone, type: "text", text: { preview_url: false, body: decision.reply } },
            }).catch(() => ({ ok: false }));
            if (store.appendWhatsappAudit) await store.appendWhatsappAudit(auditEntry({ event: "auto-reply", phone: msg.phone, decision: sent.ok ? decision.action : "send_failed" }));
          }
        }
        if (messages.length && store.mutateWhatsappOptIns) {
          const touched = new Map(optIns.filter((o) => messages.some((m) => m.phone === o.phone)).map((o) => [o.phone, o]));
          await store.mutateWhatsappOptIns((fresh) => {
            const merged = fresh.map((o) => touched.get(o.phone) || o);
            for (const [phone, record] of touched) if (!merged.some((o) => o.phone === phone)) merged.push(record);
            return merged;
          });
        } else if (messages.length && store.saveWhatsappOptIns) await store.saveWhatsappOptIns(optIns);
        return send(req, res, 200, { ok: true, received: messages.length, decisions });
      }

      if (req.method === "GET" && path === "/api/whatsapp/status") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        const optIns = store.loadWhatsappOptIns ? await store.loadWhatsappOptIns() : [];
        return send(req, res, 200, {
          ok: true,
          whatsapp: {
            ...whatsappStatus(config),
            optInCount: optIns.length,
            optedInCount: optIns.filter((o) => o.status === "opted-in").length,
            withScopeCount: optIns.filter((o) => canReceive(o, {})).length,
          },
        });
      }

      if (req.method === "GET" && path === "/api/whatsapp/opt-ins") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        const optIns = store.loadWhatsappOptIns ? await store.loadWhatsappOptIns() : [];
        return send(req, res, 200, {
          ok: true,
          optIns: optIns.map((o) => ({ ...o, phone: maskPhone(o.phone), lastMessageId: undefined })),
        });
      }

      if (req.method === "POST" && path === "/api/whatsapp/opt-ins") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        const body = await readBody(req).catch(() => null);
        if (!body?.phone || !String(body.consentEvidence || "").trim())
          return fail(req, res, 400, "phone_and_consent_evidence_required");
        const brands = Array.isArray(body.brands) ? body.brands : [];
        if (!brands.length || brands.some((b) => b !== "*" && !KNOWN_BRANDS.includes(b)))
          return fail(req, res, 400, "unknown_brand_scope");
        const record = buildOptIn(body);
        if (!record) return fail(req, res, 400, "invalid_phone");
        const upsert = (optIns) => optIns.some((o) => o.phone === record.phone)
          ? optIns.map((o) => (o.phone === record.phone ? { ...record, lastInboundAt: o.lastInboundAt || null, lastMessageId: o.lastMessageId } : o))
          : [...optIns, record];
        if (store.mutateWhatsappOptIns) await store.mutateWhatsappOptIns(upsert);
        else if (store.saveWhatsappOptIns) await store.saveWhatsappOptIns(upsert(store.loadWhatsappOptIns ? await store.loadWhatsappOptIns() : []));
        if (store.appendWhatsappAudit) await store.appendWhatsappAudit(auditEntry({ event: "opt-in-registered", phone: record.phone, brand: brands.join(","), decision: "opted-in" }));
        return send(req, res, 201, { ok: true, optIn: { ...record, phone: maskPhone(record.phone) } });
      }

      if (req.method === "POST" && path === "/api/whatsapp/send") {
        if (!requireAuth(req, res, { adminOnly: true })) return;
        if (config.missingForWhatsApp.length)
          return send(req, res, 503, { ok: false, error: "whatsapp_not_configured", missingConfig: config.missingForWhatsApp });
        const body = await readBody(req).catch(() => null);
        const phone = normalizePhone(body?.phone);
        if (!phone) return fail(req, res, 400, "invalid_phone");
        if (body.brand && !KNOWN_BRANDS.includes(body.brand)) return fail(req, res, 400, "unknown_brand");
        const optIns = store.loadWhatsappOptIns ? await store.loadWhatsappOptIns() : [];
        const optIn = optIns.find((o) => o.phone === phone) || null;
        const built =
          body.kind === "template"
            ? buildTemplatePayload({ phone, templateName: body.templateName, languageCode: body.languageCode, parameters: body.parameters, optIn, brand: body.brand, channel: body.channel })
            : buildTextPayload({ phone, text: body.text, optIn, brand: body.brand, channel: body.channel });
        if (!built.ok) return fail(req, res, 409, built.error);
        const sent = await sendWhatsAppMessage({ config, payload: built.payload, fetchImpl });
        if (store.appendWhatsappAudit)
          await store.appendWhatsappAudit(auditEntry({ event: "send", phone, brand: body.brand, channel: body.channel, decision: sent.ok ? `sent_${body.kind || "text"}` : sent.error }));
        return send(req, res, sent.ok ? 200 : 502, sent);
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
