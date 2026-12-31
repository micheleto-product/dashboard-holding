import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import {
  META_API_PATHS,
  metaMetricCards,
  metaSelectionLabel,
  metaStatusLabel,
  parseMetaSnapshot,
  snapshotFreshness,
  type MetaConnectionStatus,
  type MetaServiceId,
  type MetaSnapshot,
} from "@/lib/bi/one-touch-connectors";

/**
 * Página do canal: só snapshot real da fonte oficial conectada naquela
 * empresa (Meta, Google, TikTok, CRM). Conectado mostra conta, fonte, hora e métricas; métrica que a
 * API não entregou aparece como "Sem dado". Sem conexão, sem número:
 * demonstração nunca entra nesta página.
 */
export function MetaRealData({
  brandId,
  brandName,
  service,
  title,
}: {
  brandId: string;
  brandName: string;
  service: MetaServiceId;
  title: string;
}) {
  const { user } = useAuth();
  const canSync = user?.accessLevel === "admin" || user?.accessLevel === "co-admin";
  const [status, setStatus] = useState<MetaConnectionStatus | null>(null);
  const [snapshot, setSnapshot] = useState<MetaSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!SINAL_API_URL) {
      setStatus({
        configured: false,
        connected: false,
        accountEmail: null,
        accountName: null,
        selection: {},
      });
      return;
    }
    try {
      const [statusRes, metricsRes] = await Promise.all([
        fetch(`${SINAL_API_URL}${META_API_PATHS.status}?brand=${brandId}`, {
          credentials: "include",
        }),
        fetch(`${SINAL_API_URL}${META_API_PATHS.metrics}?brand=${brandId}`, {
          credentials: "include",
        }),
      ]);
      const statusData = await statusRes.json().catch(() => ({}));
      if (!statusRes.ok || !statusData.meta) throw new Error("status");
      setStatus({ ...statusData.meta, selection: statusData.meta.selection || {} });
      const metricsData = await metricsRes.json().catch(() => ({}));
      if (metricsRes.ok) setSnapshot(parseMetaSnapshot(metricsData.snapshot));
      setError("");
    } catch {
      // Falha de conferência não apaga conexão conhecida nem finge estado.
      setStatus((prev) =>
        prev
          ? { ...prev, unknown: !prev.connected }
          : {
              configured: false,
              connected: false,
              accountEmail: null,
              accountName: null,
              selection: {},
              unknown: true,
            },
      );
      setError("Não consegui conferir agora.");
    }
  }, [brandId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function update() {
    if (!SINAL_API_URL) return;
    setBusy(true);
    setError("");
    try {
      if (canSync) {
        await fetch(`${SINAL_API_URL}${META_API_PATHS.sync}`, {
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
  }

  const view = metaStatusLabel(service, status);
  const chosen = metaSelectionLabel(service, status?.selection);
  const connected = Boolean(status?.connected && chosen);
  const cards = metaMetricCards(service, connected ? snapshot : null);
  const freshness = connected ? snapshotFreshness(snapshot?.fetchedAt) : null;
  const readAt = snapshot
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(snapshot.fetchedAt))
    : null;

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <strong>{connected ? chosen : `${title} · ${view.label}`}</strong>
          <span className="block text-xs text-muted-foreground">
            {connected
              ? `Fonte: API oficial da Meta${readAt ? ` · lido em ${readAt}${freshness ? ` (${freshness.label})` : ""}` : " · lendo agora"}${
                  snapshot ? ` · ${snapshot.period}` : ""
                }`
              : status === null
                ? "Conferindo a conexão…"
                : status.unknown
                  ? "Sem dado nesta tela até conferir a conexão."
                  : status.connected
                    ? `Escolha a conta do ${title} em Conectar contas para ver dado real aqui.`
                    : `Conecte o ${title} da ${brandName} em Conectar contas. Sem conexão, sem número.`}
          </span>
        </p>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={() => void update()}
          disabled={busy || status === null}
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
      {freshness?.stale ? (
        <p role="alert" className="mt-3 text-xs font-medium text-amber-600 dark:text-amber-400">
          Leitura desatualizada ({freshness.label}). Toque em Atualizar dados antes de decidir
          verba com estes números.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
