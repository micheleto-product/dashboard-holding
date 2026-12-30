import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Linkedin, Loader2, PlugZap, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import {
  isLinkedInAuthorizeUrl,
  LINKEDIN_API_PATHS,
  linkedInStatusLabel,
  type LinkedInConnectionStatus,
} from "@/lib/bi/one-touch-connectors";

/**
 * Linha sucinta do LinkedIn: nome, informação curta, estado e Conectar.
 * Clique abre a tela oficial do LinkedIn. Estado real vem do servidor:
 * sem autorização, nunca diz conectado.
 */
export function LinkedInConnect({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const canConnect = user?.accessLevel === "admin" || user?.accessLevel === "co-admin";
  const [status, setStatus] = useState<LinkedInConnectionStatus | null>(null);
  const [busy, setBusy] = useState<"connect" | "disconnect" | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!SINAL_API_URL) {
      setStatus({ configured: false, connected: false, memberName: null, tokenExpiresAt: null });
      return;
    }
    try {
      const res = await fetch(`${SINAL_API_URL}${LINKEDIN_API_PATHS.status}`, { credentials: "include" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.linkedin) throw new Error("status");
      setStatus({
        configured: Boolean(data.linkedin.configured),
        connected: Boolean(data.linkedin.connected),
        memberName: data.linkedin.memberName ?? null,
        tokenExpiresAt: data.linkedin.tokenExpiresAt ?? null,
      });
      setError("");
    } catch {
      setStatus({ configured: false, connected: false, memberName: null, tokenExpiresAt: null });
      setError("Não consegui conferir agora.");
    }
  }, []);

  useEffect(() => {
    void refresh();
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
  }, [refresh]);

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

  return (
    <div className={compact ? "" : "rounded-lg border bg-card p-3"}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Linkedin className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">LinkedIn</span>
          <span className="block truncate text-xs text-muted-foreground">{info}</span>
        </span>
        <Badge variant={view.tone}>
          {connected ? <CheckCircle2 className="mr-1 size-3" aria-hidden /> : null}
          {view.label}
        </Badge>
        <Button
          size="sm"
          className="min-h-11"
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
            className="min-h-11"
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
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
