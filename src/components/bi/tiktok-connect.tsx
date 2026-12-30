import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Loader2, PlugZap, RefreshCw, Unplug, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import { useAppState } from "./app-state";
import { BRANDS } from "@/lib/bi/brands";
import {
  TIKTOK_API_PATHS,
  isTikTokAuthorizeUrl,
  parseTikTokSnapshot,
  tiktokMetricRows,
  tiktokStatusLabel,
  type TikTokConnectionStatus,
  type TikTokSnapshot,
} from "@/lib/bi/one-touch-connectors";

let tiktokReturnHandled = false;

/* Linha do TikTok: Login Kit oficial somente leitura, por empresa. */
export function TikTokConnect({
  name,
  info,
  icon: Icon,
  expanded,
  onToggle,
}: {
  name: string;
  info: string;
  icon: LucideIcon;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { user } = useAuth();
  const { brandId } = useAppState();
  const brandName = BRANDS.find((b) => b.id === brandId)?.name || brandId;
  const canConnect = user?.accessLevel === "admin" || user?.accessLevel === "co-admin";
  const [status, setStatus] = useState<TikTokConnectionStatus | null>(null);
  const [snapshot, setSnapshot] = useState<TikTokSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!SINAL_API_URL) {
      setStatus({ configured: false, connected: false, accountName: null });
      return;
    }
    try {
      const res = await fetch(`${SINAL_API_URL}${TIKTOK_API_PATHS.status}?brand=${brandId}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tiktok) throw new Error("status");
      setStatus(data.tiktok);
      setError("");
    } catch {
      setStatus((prev) =>
        prev
          ? { ...prev, unknown: !prev.connected }
          : { configured: false, connected: false, accountName: null, unknown: true },
      );
      setError("Não consegui conferir agora.");
    }
  }, [brandId]);

  useEffect(() => {
    // Trocar de empresa zera a leitura da tela: número de outra empresa
    // nunca aparece aqui.
    setSnapshot(null);
    setStatus(null);
    void refresh();
    if (!tiktokReturnHandled) {
      tiktokReturnHandled = true;
      const params = new URLSearchParams(window.location.search);
      const result = params.get("tiktok");
      if (result === "conectado") toast.success("TikTok conectado.");
      else if (result === "recusado") toast("Conexão cancelada");
      if (result) {
        params.delete("tiktok");
        const query = params.toString();
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
        );
      }
    }
  }, [refresh]);

  const loadDetail = useCallback(async () => {
    if (!SINAL_API_URL) return;
    try {
      const res = await fetch(`${SINAL_API_URL}${TIKTOK_API_PATHS.metrics}?brand=${brandId}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setSnapshot(parseTikTokSnapshot(data.snapshot));
    } catch {
      /* mantém a última leitura real com a hora dela */
    }
  }, [brandId]);

  useEffect(() => {
    if (expanded && status?.connected) void loadDetail();
  }, [expanded, status?.connected, loadDetail]);

  async function post(path: string, body: Record<string, unknown>) {
    const res = await fetch(`${SINAL_API_URL}${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  async function connect() {
    if (!SINAL_API_URL) return;
    setBusy("connect");
    setError("");
    try {
      const { res, data } = await post(TIKTOK_API_PATHS.start, { brand: brandId });
      if (res.status === 503 || data.error === "oauth_not_configured") {
        setStatus((s) => (s ? { ...s, configured: false } : s));
        setError("Ativação pendente.");
        return;
      }
      if (!res.ok || !isTikTokAuthorizeUrl(data.authorizeUrl)) throw new Error("start_failed");
      window.location.assign(data.authorizeUrl);
    } catch {
      setError("Não consegui abrir o TikTok agora.");
    } finally {
      setBusy(null);
    }
  }

  async function update() {
    if (!SINAL_API_URL) return;
    setBusy("update");
    setError("");
    try {
      if (canConnect) await post(TIKTOK_API_PATHS.sync, { brand: brandId });
      await refresh();
      await loadDetail();
    } catch {
      setError("Não consegui atualizar agora.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!SINAL_API_URL) return;
    setBusy("disconnect");
    setError("");
    try {
      const { res } = await post(TIKTOK_API_PATHS.disconnect, { brand: brandId });
      if (!res.ok) throw new Error("disconnect_failed");
      toast.success(`TikTok desconectado da ${brandName} e zerado`);
      setSnapshot(null);
      await refresh();
    } catch {
      setError("Não consegui desconectar agora.");
    } finally {
      setBusy(null);
    }
  }

  const view = tiktokStatusLabel(status);
  const connected = Boolean(status?.connected);
  const accountName = status?.accountName || snapshot?.accountName || null;
  const rows = tiktokMetricRows(snapshot);
  const readAt = snapshot
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(snapshot.fetchedAt))
    : null;
  const stateClass =
    view.tone === "success"
      ? "text-success"
      : view.tone === "warning"
        ? "text-warning"
        : "text-muted-foreground";
  const dotClass =
    view.tone === "success"
      ? "bg-success"
      : view.tone === "warning"
        ? "bg-warning"
        : "bg-muted-foreground";
  const panelId = "conectar-tiktok";

  return (
    <div className="rounded-lg border bg-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={`${expanded ? "Recolher" : "Expandir"} ${name}`}
        className="flex min-h-16 w-full items-center gap-3 rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-snug">{name}</span>
          <span className="block text-xs leading-snug text-muted-foreground">
            {connected && accountName ? accountName : info}
          </span>
          <span className={`mt-1 flex items-center gap-1.5 text-xs ${stateClass}`}>
            <span className={`size-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden />
            {view.label}
          </span>
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border text-muted-foreground">
          <ChevronDown
            className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
            aria-hidden
          />
        </span>
      </button>
      {expanded && (
        <div id={panelId} className="border-t px-3 py-3">
          <p className="text-sm text-muted-foreground">
            {connected
              ? `Conta do TikTok ligada à ${brandName}${accountName ? `: ${accountName}` : ""}.`
              : status && !status.configured && !status.unknown
                ? "Ativação pendente. O dono do Sinal ainda precisa liberar o TikTok no servidor. Sem custo e sem número até lá."
                : `Um toque abre o TikTok para autorizar a ${brandName}. Sem senha no Sinal.`}
          </p>
          {connected && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">
                Fonte: API oficial do TikTok{readAt ? ` · lido em ${readAt}` : " · lendo agora"}
                {snapshot ? ` · ${snapshot.period}` : ""}
              </p>
              {rows.length ? (
                <dl className="mt-2 grid grid-cols-2 gap-2">
                  {rows.map((row) => (
                    <div key={row.label} className="rounded-md border bg-background p-3">
                      <dt className="text-xs text-muted-foreground">{row.label}</dt>
                      <dd className="num mt-1 text-lg font-semibold">
                        {new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(
                          row.value,
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Sem dado nesta leitura. Toque em Atualizar dados.
                </p>
              )}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              className="min-h-11 flex-1 sm:flex-none sm:px-6"
              onClick={() => void connect()}
              disabled={!canConnect || busy !== null || status === null}
              aria-label={connected ? `Reconectar ${name}` : `Conectar ${name}`}
            >
              {busy === "connect" ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <PlugZap aria-hidden />
              )}
              {connected ? "Reconectar" : "Conectar"}
            </Button>
            {connected && (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 flex-1 sm:flex-none sm:px-6"
                onClick={() => void update()}
                disabled={busy !== null}
              >
                {busy === "update" ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <RefreshCw aria-hidden />
                )}
                Atualizar dados
              </Button>
            )}
            {connected && canConnect && (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 flex-1 sm:flex-none sm:px-6"
                onClick={() => void disconnect()}
                disabled={busy !== null}
                aria-label={`Desconectar TikTok da ${brandName}`}
              >
                {busy === "disconnect" ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Unplug aria-hidden />
                )}
                Desconectar
              </Button>
            )}
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
