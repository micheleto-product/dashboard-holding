import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Linkedin, Loader2, PlugZap, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import {
  isLinkedInAuthorizeUrl,
  linkedInStatusLabel,
  type LinkedInConnectionStatus,
} from "@/lib/bi/one-touch-connectors";

/**
 * Botão Conectar LinkedIn em um toque.
 *
 * Clique, tela oficial do LinkedIn, entrar na própria conta, autorizar e
 * voltar conectado. Nenhuma senha, token ou configuração técnica é pedida
 * aqui. Estado real vem do servidor: sem autorização, nunca diz conectado.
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
      const res = await fetch(`${SINAL_API_URL}/api/status`, { credentials: "include" });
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
      setError("Não consegui conferir a conexão agora. Tente de novo em instantes.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    // Volta da tela oficial do LinkedIn: confirma o resultado e limpa a URL.
    const params = new URLSearchParams(window.location.search);
    const result = params.get("linkedin");
    if (result === "conectado") {
      toast.success("LinkedIn conectado", {
        description: "Autorização recebida. O Sinal já pode ler o que você liberou.",
      });
    } else if (result === "recusado") {
      toast("Conexão cancelada no LinkedIn", {
        description: "Nada foi ligado. Quando quiser, toque em Conectar LinkedIn de novo.",
      });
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
      const res = await fetch(`${SINAL_API_URL}/auth/linkedin/start`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 503 || data.error === "oauth_not_configured") {
        setStatus((s) => (s ? { ...s, configured: false, connected: false } : s));
        setError(
          "A ativação única da plataforma ainda está pendente com o dono do Sinal. Assim que ela concluir, este botão abre a tela oficial do LinkedIn.",
        );
        return;
      }
      if (!res.ok || !isLinkedInAuthorizeUrl(data.authorizeUrl)) {
        throw new Error(data.error || "start_failed");
      }
      // Direto para a tela oficial: entrar, autorizar e voltar conectado.
      window.location.assign(data.authorizeUrl);
    } catch {
      setError("Não consegui abrir a tela do LinkedIn agora. Confira sua conexão e tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!SINAL_API_URL) return;
    setBusy("disconnect");
    setError("");
    try {
      const res = await fetch(`${SINAL_API_URL}/api/disconnect/linkedin`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw new Error("disconnect_failed");
      toast.success("LinkedIn desconectado", {
        description: "O acesso foi revogado e o Sinal parou de ler a conta.",
      });
      await refresh();
    } catch {
      setError("Não consegui desconectar agora. Tente de novo em instantes.");
    } finally {
      setBusy(null);
    }
  }

  const view = linkedInStatusLabel(status);
  const connected = Boolean(status?.connected);

  return (
    <div className={compact ? "space-y-2" : "space-y-3 rounded-lg border bg-card p-4"}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Linkedin className="size-4" />
        </span>
        <span className="text-sm font-medium">LinkedIn</span>
        <Badge variant={view.tone}>
          {connected ? <CheckCircle2 className="mr-1 size-3" /> : null}
          {view.label}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">{view.detail}</p>
      {!compact && (
        <p className="text-xs text-muted-foreground">
          Você entra na sua conta do LinkedIn e toca em autorizar. O Sinal lê só o que você liberar,
          nunca posta por você e nunca pede a sua senha.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {canConnect ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => void connect()}
            disabled={busy !== null || status === null}
          >
            {busy === "connect" ? <Loader2 className="animate-spin" /> : <PlugZap />}
            {connected ? "Reconectar LinkedIn" : "Conectar LinkedIn"}
          </Button>
          {connected && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void disconnect()}
              disabled={busy !== null}
            >
              {busy === "disconnect" ? <Loader2 className="animate-spin" /> : <Unplug />}
              Desconectar
            </Button>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Quem conecta as contas é o administrador da empresa. Peça para ele tocar em Conectar
          LinkedIn aqui.
        </p>
      )}
    </div>
  );
}
