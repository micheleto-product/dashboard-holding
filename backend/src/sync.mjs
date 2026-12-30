import {
  fetchAdminOrganizations,
  fetchOrganizationMetrics,
  fetchUserInfo,
} from "./linkedin.mjs";
import { log } from "./security.mjs";

export const LINKEDIN_BRAND = "micheleto-growth";

/**
 * Uma sincronização: lê o que a API oficial permite e grava um snapshot
 * com fonte e horário. Sem conexão ou sem escopo, registra o estado
 * honestamente em vez de inventar número.
 */
export async function syncLinkedIn({ config, store, fetchImpl = fetch }) {
  const connection = await store.loadConnection();
  const fetchedAt = new Date().toISOString();
  if (!connection?.accessToken) {
    return { ok: false, reason: "not_connected", fetchedAt };
  }
  if (connection.expiresAt && Date.now() > connection.expiresAt) {
    return { ok: false, reason: "token_expired", fetchedAt };
  }

  const snapshot = {
    brand: LINKEDIN_BRAND,
    source: "linkedin_api_official",
    fetchedAt,
    member: null,
    analyticsApproved: /(^|\s)(r_organization_social|rw_organization_admin)(\s|$)/.test(connection.scope || ""),
    organizationUrn: null,
    metrics: null,
    errors: {},
  };

  try {
    const user = await fetchUserInfo(connection.accessToken, fetchImpl);
    snapshot.member = {
      sub: user.sub || null,
      name: user.name || null,
      email: user.email || null,
    };
  } catch (err) {
    snapshot.errors.userinfo = err.status ? `http_${err.status}` : "network_error";
  }

  let organizationUrn = config.linkedin.organizationId
    ? `urn:li:organization:${config.linkedin.organizationId}`
    : connection.organizationUrn || null;

  if (!organizationUrn) {
    try {
      const orgs = await fetchAdminOrganizations(
        config,
        connection.accessToken,
        fetchImpl,
      );
      organizationUrn = orgs[0] || null;
      if (!organizationUrn) snapshot.errors.organizations = "none_found";
    } catch (err) {
      snapshot.errors.organizations = err.status
        ? `http_${err.status}`
        : "network_error";
    }
  }

  if (organizationUrn) {
    snapshot.organizationUrn = organizationUrn;
    const { metrics, errors } = await fetchOrganizationMetrics(
      config,
      connection.accessToken,
      organizationUrn,
      fetchImpl,
    );
    snapshot.metrics = metrics;
    Object.assign(snapshot.errors, errors);
    if (connection.organizationUrn !== organizationUrn) {
      await store.saveConnection({ ...connection, organizationUrn });
    }
  }

  await store.appendSnapshot(LINKEDIN_BRAND, snapshot);
  log("info", "sync linkedin concluído", {
    brand: LINKEDIN_BRAND,
    errors: Object.keys(snapshot.errors).join(",") || "none",
  });
  return { ok: true, snapshot };
}

/** Polling automático com proteção contra sobreposição. */
export function startScheduler({ config, store, fetchImpl = fetch }) {
  const intervalMs = config.syncIntervalMinutes * 60_000;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await syncLinkedIn({ config, store, fetchImpl });
    } catch (err) {
      log("error", "sync linkedin falhou", { error: err.message });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return { stop: () => clearInterval(timer), tick };
}
