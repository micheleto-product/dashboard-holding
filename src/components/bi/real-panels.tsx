import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import {
  CRM_API_PATHS,
  GOOGLE_API_PATHS,
  TIKTOK_API_PATHS,
  crmMetricCards,
  crmStatusLabel,
  googleMetricCards,
  googleSelectionLabel,
  googleStatusLabel,
  parseCrmSnapshot,
  parseGoogleSnapshot,
  parseTikTokSnapshot,
  snapshotFreshness,
  tiktokMetricCards,
  tiktokStatusLabel,
  type CrmConnectionStatus,
  type CrmSnapshot,
  type GoogleConnectionStatus,
  type GoogleServiceId,
  type GoogleSnapshot,
  type TikTokConnectionStatus,
  type TikTokSnapshot,
} from "@/lib/bi/one-touch-connectors";

/**
 * Painéis de dado real por canal (Google, TikTok, CRM), mesmo padrão do
 * Instagram/Meta: conta conectada na empresa mostra snapshot real com
 * fonte e hora; ausência é "Sem dado"; demonstração nunca se mistura.
 */

type Card = { label: string; value: number | null };

function Panel({
  heading,
  sub,
  cards,
  busy,
  disabled,
  onUpdate,
  error,
}: {
  heading: string;
  sub: string;
  cards: Card[];
  busy: boolean;
  disabled: boolean;
  onUpdate: () => void;
  error: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <strong>{heading}</strong>
          <span className="block text-xs text-muted-foreground">{sub}</span>
        </p>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={onUpdate}
          disabled={busy || disabled}
        >
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
          Atualizar dados
        </Button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-md border bg-background p-3">
            <dt className="text-xs text-muted-foreground">{card.label}</dt>
            <dd className="num mt-1 text-lg font-semibold">
              {card.value === null
                ? "Sem dado"
                : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(card.value)}
            </dd>
          </div>
        ))}
      </dl>
      {error ? (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function readAtLabel(snapshot: { fetchedAt: string; period: string } | null): string {
  if (!snapshot) return " · lendo agora";
  const readAt = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(snapshot.fetchedAt));
  const freshness = snapshotFreshness(snapshot.fetchedAt);
  const age = freshness ? ` (${freshness.label})` : "";
  const stale = freshness?.stale
    ? " · Leitura desatualizada: toque em Atualizar dados antes de decidir verba."
    : "";
  return ` · lido em ${readAt}${age} · ${snapshot.period}${stale}`;
}

/** Status + snapshot da empresa; trocar de empresa zera a leitura. */
function useChannel<S, Snap>(opts: {
  brandId: string;
  statusPath: string;
  metricsPath: string;
  syncPath: string | null;
  statusKey: string;
  parseStatus: (raw: Record<string, unknown>) => S;
  parseSnapshot: (raw: unknown) => Snap | null;
  emptyStatus: (unknown: boolean) => S;
}) {
  const { user } = useAuth();
  const canSync = user?.accessLevel === "admin" || user?.accessLevel === "co-admin";
  const [status, setStatus] = useState<S | null>(null);
  const [snapshot, setSnapshot] = useState<Snap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { brandId, statusPath, metricsPath, syncPath, statusKey } = opts;

  const load = useCallback(async () => {
    if (!SINAL_API_URL) {
      setStatus(opts.emptyStatus(false));
      return;
    }
    try {
      const [statusRes, metricsRes] = await Promise.all([
        fetch(`${SINAL_API_URL}${statusPath}?brand=${brandId}`, { credentials: "include" }),
        fetch(`${SINAL_API_URL}${metricsPath}?brand=${brandId}`, { credentials: "include" }),
      ]);
      const statusData = await statusRes.json().catch(() => ({}));
      if (!statusRes.ok || !statusData[statusKey]) throw new Error("status");
      setStatus(opts.parseStatus(statusData[statusKey]));
      const metricsData = await metricsRes.json().catch(() => ({}));
      if (metricsRes.ok) setSnapshot(opts.parseSnapshot(metricsData.snapshot));
      setError("");
    } catch {
      setStatus((prev) => prev ?? opts.emptyStatus(true));
      setError("Não consegui conferir agora.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId, statusPath, metricsPath, statusKey]);

  useEffect(() => {
    setStatus(null);
    setSnapshot(null);
    void load();
  }, [load]);

  const update = useCallback(async () => {
    if (!SINAL_API_URL) return;
    setBusy(true);
    setError("");
    try {
      if (canSync && syncPath) {
        await fetch(`${SINAL_API_URL}${syncPath}`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ brand: brandId }),
        });
      }
      await load();
    } catch {
      setError("Não consegui atualizar agora.");
    } finally {
      setBusy(false);
    }
  }, [brandId, canSync, syncPath, load]);

  return { status, snapshot, busy, error, update };
}

export function GoogleRealData({
  brandId,
  brandName,
  service,
  title,
}: {
  brandId: string;
  brandName: string;
  service: GoogleServiceId;
  title: string;
}) {
  const { status, snapshot, busy, error, update } = useChannel<
    GoogleConnectionStatus,
    GoogleSnapshot
  >({
    brandId,
    statusPath: GOOGLE_API_PATHS.status,
    metricsPath: GOOGLE_API_PATHS.metrics,
    syncPath: GOOGLE_API_PATHS.sync,
    statusKey: "google",
    parseStatus: (raw) => ({
      ...(raw as unknown as GoogleConnectionStatus),
      selection: (raw["selection"] as GoogleConnectionStatus["selection"]) || {},
    }),
    parseSnapshot: parseGoogleSnapshot,
    emptyStatus: (unknown) => ({
      configured: false,
      connected: false,
      accountEmail: null,
      accountName: null,
      selection: {},
      adsReady: false,
      unknown,
    }),
  });
  const view = googleStatusLabel(service, status);
  const chosen = googleSelectionLabel(service, status?.selection);
  const connected = Boolean(status?.connected && chosen);
  const sub = connected
    ? `Fonte: API oficial do Google${readAtLabel(snapshot)}`
    : status === null
      ? "Conferindo a conexão…"
      : status.unknown
        ? "Sem dado nesta tela até conferir a conexão."
        : status.connected
          ? `Escolha a conta do ${title} em Conectar contas para ver dado real aqui.`
          : `Conecte o ${title} da ${brandName} em Conectar contas. Sem conexão, sem número.`;
  return (
    <Panel
      heading={connected && chosen ? `${title} · ${chosen}` : `${title} · ${view.label}`}
      sub={sub}
      cards={googleMetricCards(service, connected ? snapshot : null)}
      busy={busy}
      disabled={status === null}
      onUpdate={() => void update()}
      error={error}
    />
  );
}

export function TikTokRealData({ brandId, brandName }: { brandId: string; brandName: string }) {
  const { status, snapshot, busy, error, update } = useChannel<
    TikTokConnectionStatus,
    TikTokSnapshot
  >({
    brandId,
    statusPath: TIKTOK_API_PATHS.status,
    metricsPath: TIKTOK_API_PATHS.metrics,
    syncPath: TIKTOK_API_PATHS.sync,
    statusKey: "tiktok",
    parseStatus: (raw) => raw as unknown as TikTokConnectionStatus,
    parseSnapshot: parseTikTokSnapshot,
    emptyStatus: (unknown) => ({ configured: false, connected: false, accountName: null, unknown }),
  });
  const view = tiktokStatusLabel(status);
  const chosen = status?.accountName || snapshot?.accountName || null;
  const connected = Boolean(status?.connected);
  const sub = connected
    ? `Fonte: API oficial do TikTok${readAtLabel(snapshot)}`
    : status === null
      ? "Conferindo a conexão…"
      : status.unknown
        ? "Sem dado nesta tela até conferir a conexão."
        : `Conecte o TikTok da ${brandName} em Conectar contas. Sem conexão, sem número.`;
  return (
    <Panel
      heading={connected && chosen ? chosen : `TikTok · ${view.label}`}
      sub={sub}
      cards={tiktokMetricCards(connected ? snapshot : null)}
      busy={busy}
      disabled={status === null}
      onUpdate={() => void update()}
      error={error}
    />
  );
}

export function CrmRealData({ brandId, brandName }: { brandId: string; brandName: string }) {
  const { status, snapshot, busy, error, update } = useChannel<CrmConnectionStatus, CrmSnapshot>({
    brandId,
    statusPath: CRM_API_PATHS.status,
    metricsPath: CRM_API_PATHS.metrics,
    syncPath: null,
    statusKey: "crm",
    parseStatus: (raw) => raw as unknown as CrmConnectionStatus,
    parseSnapshot: parseCrmSnapshot,
    emptyStatus: (unknown) => ({ configured: true, connected: false, sourceName: null, unknown }),
  });
  const view = crmStatusLabel(status);
  const chosen = status?.sourceName || snapshot?.sourceName || null;
  const connected = Boolean(status?.connected);
  const hasEvent = Boolean(status?.lastEventAt);
  const sub =
    connected && hasEvent
      ? `Fonte: eventos reais do CRM conectado${readAtLabel(snapshot)}`
      : status === null
        ? "Conferindo a conexão…"
        : status.unknown
          ? "Sem dado nesta tela até conferir a conexão."
          : connected
            ? "CRM ligado, aguardando o primeiro evento real. Sem evento, sem número."
            : `Conecte o CRM da ${brandName} em Conectar contas. Sem conexão, sem número.`;
  return (
    <Panel
      heading={connected && chosen ? `CRM · ${chosen}` : `CRM · ${view.label}`}
      sub={sub}
      cards={crmMetricCards(connected && hasEvent ? snapshot : null)}
      busy={busy}
      disabled={status === null}
      onUpdate={() => void update()}
      error={error}
    />
  );
}

/** Canal sem leitura real nesta empresa: ausência honesta, sem demo. */
export function NoRealDataPanel({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground" role="status">
      <strong className="text-foreground">Sem dado.</strong> {children}
    </div>
  );
}
