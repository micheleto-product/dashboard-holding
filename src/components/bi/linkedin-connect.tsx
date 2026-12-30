import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Linkedin,
  Loader2,
  PlugZap,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import {
  isLinkedInAuthorizeUrl,
  LINKEDIN_API_PATHS,
  linkedInMetricRows,
  linkedInStatusLabel,
  parseLinkedInSnapshot,
  type LinkedInConnectionStatus,
  type LinkedInSnapshot,
} from "@/lib/bi/one-touch-connectors";

/**
 * Linha sucinta do LinkedIn: ícone, nome inteiro, informação curta e estado.
 * Na lista de contas ela é expansível e o Conectar fica dentro, para o nome
 * nunca ser cortado no celular. Clique abre a tela oficial do LinkedIn.
 * Estado real vem do servidor: sem autorização, nunca diz conectado.
 */
export function LinkedInConnect({
  compact = false,
  expandable = false,
  expanded = false,
  onToggle,
}: {
  compact?: boolean;
  expandable?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  const { user } = useAuth();
  const canConnect = user?.accessLevel === "admin" || user?.accessLevel === "co-admin";
  const [status, setStatus] = useState<LinkedInConnectionStatus | null>(null);
  const [snapshot, setSnapshot] = useState<LinkedInSnapshot | null>(null);
  const [busy, setBusy] = useState<"connect" | "disconnect" | "refresh" | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!SINAL_API_URL) {
      setStatus({ configured: false, connected: false, memberName: null, tokenExpiresAt: null });
      return;
    }
    try {
      const res = await fetch(`${SINAL_API_URL}${LINKEDIN_API_PATHS.status}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.linkedin) throw new Error("status");
      setStatus({
        configured: Boolean(data.linkedin.configured),
        connected: Boolean(data.linkedin.connected),
        memberName: data.linkedin.memberName ?? null,
        tokenExpiresAt: data.linkedin.tokenExpiresAt ?? null,
        connectedAt: data.linkedin.connectedAt ?? null,
        analyticsApproved: Boolean(data.linkedin.analyticsApproved),
      });
      setError("");
      return Boolean(data.linkedin.connected);
    } catch {
      // Falha de conferência não apaga uma conexão conhecida nem finge
      // "não conectado": o estado fica desconhecido até conferir de novo.
      setStatus((prev) =>
        prev
          ? { ...prev, unknown: !prev.connected }
          : {
              configured: false,
              connected: false,
              memberName: null,
              tokenExpiresAt: null,
              unknown: true,
            },
      );
      setError("Não consegui conferir agora.");
      return false;
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    if (!SINAL_API_URL) return;
    try {
      const res = await fetch(`${SINAL_API_URL}${LINKEDIN_API_PATHS.metrics}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setSnapshot(parseLinkedInSnapshot(data.snapshot));
    } catch {
      // Sem leitura nova, mantém a última real exibida com a hora dela.
    }
  }, []);

  useEffect(() => {
    void refresh().then((connected) => {
      if (connected && !compact && !expandable) void loadSnapshot();
    });
    // Volta da tela oficial do LinkedIn: confirma o resultado e limpa a URL.
    const params = new URLSearchParams(window.location.search);
    const result = params.get("linkedin");
    if (result === "conectado") {
      toast.success("LinkedIn conectado");
    } else if (result === "recusado") {
      toast("Conexão cancelada");
    }
    if (result) {
      params.delete("linkedin");
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
    }
  }, [refresh, loadSnapshot, compact, expandable]);

  async function connect() {
    if (!SINAL_API_URL) return;
    setBusy("connect");
    setError("");
    try {
      const res = await fetch(`${SINAL_API_URL}${LINKEDIN_API_PATHS.start}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 503 || data.error === "oauth_not_configured") {
        setStatus((s) => (s ? { ...s, configured: false, connected: false } : s));
        setError("Ativação pendente.");
        return;
      }
      if (!res.ok || !isLinkedInAuthorizeUrl(data.authorizeUrl)) {
        throw new Error(data.error || "start_failed");
      }
      // Direto para a tela oficial: entrar, autorizar e voltar conectado.
      window.location.assign(data.authorizeUrl);
    } catch {
      setError("Não consegui abrir o LinkedIn agora.");
    } finally {
      setBusy(null);
    }
  }

  async function refreshData() {
    if (!SINAL_API_URL) return;
    setBusy("refresh");
    setError("");
    try {
      if (canConnect) {
        await fetch(`${SINAL_API_URL}${LINKEDIN_API_PATHS.sync}`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
      }
      await refresh();
      await loadSnapshot();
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
      const res = await fetch(`${SINAL_API_URL}${LINKEDIN_API_PATHS.disconnect}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw new Error("disconnect_failed");
      toast.success("LinkedIn desconectado e zerado");
      setSnapshot(null);
      await refresh();
    } catch {
      setError("Não consegui desconectar agora.");
    } finally {
      setBusy(null);
    }
  }

  const view = linkedInStatusLabel(status);
  const connected = Boolean(status?.connected);
  const info = connected && status?.memberName ? status.memberName : "Perfil e página";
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

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        className="min-h-11 flex-1 sm:flex-none sm:px-6"
        onClick={() => void connect()}
        disabled={!canConnect || busy !== null || status === null}
        aria-label={connected ? "Reconectar LinkedIn" : "Conectar LinkedIn"}
      >
        {busy === "connect" ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <PlugZap aria-hidden />
        )}
        {connected ? "Reconectar" : "Conectar"}
      </Button>
      {connected && canConnect && (
        <Button
          size="sm"
          variant="outline"
          className="min-h-11 flex-1 sm:flex-none sm:px-6"
          onClick={() => void disconnect()}
          disabled={busy !== null}
          aria-label="Desconectar e zerar LinkedIn"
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
  );

  if (expandable) {
    return (
      <div className="rounded-lg border bg-card">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls="conectar-linkedin"
          aria-label={`${expanded ? "Recolher" : "Expandir"} LinkedIn`}
          className="flex min-h-16 w-full items-center gap-3 rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <Linkedin className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium leading-snug">LinkedIn</span>
            <span className="block text-xs leading-snug text-muted-foreground">{info}</span>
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
          <div id="conectar-linkedin" className="border-t px-3 py-3">
            <p className="text-sm text-muted-foreground">
              Entrar, autorizar e voltar conectado. Sem senha no Sinal.
            </p>
            <div className="mt-3">{actions}</div>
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

  return (
    <div className={compact ? "" : "rounded-lg border bg-card p-3"}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Linkedin className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-snug">LinkedIn</span>
          <span className="block text-xs leading-snug text-muted-foreground">{info}</span>
        </span>
        <Badge variant={view.tone}>
          {connected ? <CheckCircle2 className="mr-1 size-3" aria-hidden /> : null}
          {view.label}
        </Badge>
      </div>
      <div className="mt-3">{actions}</div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {!compact && status !== null && (
        <LinkedInRealData
          status={status}
          snapshot={snapshot}
          busy={busy === "refresh"}
          onRefresh={() => void refreshData()}
        />
      )}
    </div>
  );
}

/**
 * Dado real logo abaixo do estado, na página do LinkedIn.
 * Conectado mostra identidade e métricas que a API oficial entregou, com
 * fonte e hora. Analytics de página sem aprovação vira uma linha curta.
 */
function LinkedInRealData({
  status,
  snapshot,
  busy,
  onRefresh,
}: {
  status: LinkedInConnectionStatus;
  snapshot: LinkedInSnapshot | null;
  busy: boolean;
  onRefresh: () => void;
}) {
  if (!status.connected) {
    return (
      <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">
        Conecte para ver os dados reais aqui. Sem conexão, sem número.
      </p>
    );
  }
  const rows = linkedInMetricRows(snapshot);
  const readAt = snapshot
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(snapshot.fetchedAt))
    : null;
  return (
    <div className="mt-3 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <strong>{snapshot?.memberName || status.memberName || "Perfil conectado"}</strong>
          <span className="block text-xs text-muted-foreground">
            Fonte: API oficial do LinkedIn{readAt ? ` · lido em ${readAt}` : " · lendo agora"}
          </span>
        </p>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={onRefresh}
          disabled={busy}
        >
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
          Atualizar dados
        </Button>
      </div>
      {rows.length ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rows.map((row) => (
            <div key={row.label} className="rounded-md border bg-background p-3">
              <dt className="text-xs text-muted-foreground">{row.label}</dt>
              <dd className="num mt-1 text-lg font-semibold">
                {new Intl.NumberFormat("pt-BR").format(row.value)}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Identidade conectada. Analytics da página aguarda aprovação da Community Management API do
          LinkedIn.
        </p>
      )}
    </div>
  );
}
