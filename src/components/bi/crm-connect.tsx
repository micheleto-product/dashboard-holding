import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Copy, Loader2, PlugZap, Unplug, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import { useAppState } from "./app-state";
import { BRANDS } from "@/lib/bi/brands";
import {
  CRM_API_PATHS,
  crmMetricRows,
  crmStatusLabel,
  parseCrmSnapshot,
  type CrmConnectionStatus,
  type CrmSnapshot,
} from "@/lib/bi/one-touch-connectors";

/* Linha do CRM: webhook gratuito por empresa, sem senha do CRM no Sinal. */
export function CrmConnect({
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
  const [status, setStatus] = useState<CrmConnectionStatus | null>(null);
  const [snapshot, setSnapshot] = useState<CrmSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Endereço + chave aparecem uma única vez, para colar no CRM.
  const [setup, setSetup] = useState<{ url: string; secret: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!SINAL_API_URL) {
      setStatus({ configured: true, connected: false, sourceName: null });
      return;
    }
    try {
      const res = await fetch(`${SINAL_API_URL}${CRM_API_PATHS.status}?brand=${brandId}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.crm) throw new Error("status");
      setStatus(data.crm);
      setError("");
    } catch {
      setStatus((prev) =>
        prev
          ? { ...prev, unknown: !prev.connected }
          : { configured: true, connected: false, sourceName: null, unknown: true },
      );
      setError("Não consegui conferir agora.");
    }
  }, [brandId]);

  useEffect(() => {
    setSnapshot(null);
    setStatus(null);
    setSetup(null);
    void refresh();
  }, [refresh]);

  const loadDetail = useCallback(async () => {
    if (!SINAL_API_URL) return;
    try {
      const res = await fetch(`${SINAL_API_URL}${CRM_API_PATHS.metrics}?brand=${brandId}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setSnapshot(parseCrmSnapshot(data.snapshot));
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
      const { res, data } = await post(CRM_API_PATHS.connect, { brand: brandId });
      if (!res.ok || typeof data.secret !== "string") throw new Error("connect_failed");
      setSetup({ url: `${SINAL_API_URL}${data.webhookPath}`, secret: data.secret });
      toast.success("Chave do CRM gerada. Copie agora: ela aparece uma vez.");
      await refresh();
    } catch {
      setError("Não consegui gerar a chave agora.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!SINAL_API_URL) return;
    setBusy("disconnect");
    setError("");
    try {
      const { res } = await post(CRM_API_PATHS.disconnect, { brand: brandId });
      if (!res.ok) throw new Error("disconnect_failed");
      toast.success(`CRM desconectado da ${brandName} e zerado`);
      setSnapshot(null);
      setSetup(null);
      await refresh();
    } catch {
      setError("Não consegui desconectar agora.");
    } finally {
      setBusy(null);
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado.`);
    } catch {
      toast("Selecione e copie o texto mostrado.");
    }
  }

  const view = crmStatusLabel(status);
  const connected = Boolean(status?.connected);
  const rows = crmMetricRows(snapshot);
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
  const panelId = "conectar-crm";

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
            {connected && status?.sourceName ? status.sourceName : info}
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
              ? `CRM ligado à ${brandName} por webhook${status?.sourceName ? `: ${status.sourceName}` : ""}.`
              : `Um toque gera o endereço e a chave da ${brandName}. Cole no seu CRM ou automação; sem senha do CRM no Sinal e sem custo.`}
          </p>
          {setup && (
            <div className="mt-3 space-y-2 rounded-md border bg-background p-3">
              <p className="text-xs text-muted-foreground">
                Cole no CRM como webhook (POST JSON). A chave aparece uma vez: guarde agora.
              </p>
              <div>
                <p className="text-xs font-medium">Endereço</p>
                <p className="break-all text-xs text-muted-foreground">{setup.url}</p>
                <Button size="sm" variant="outline" className="mt-1 min-h-11" onClick={() => void copy(setup.url, "Endereço")}>
                  <Copy aria-hidden /> Copiar endereço
                </Button>
              </div>
              <div>
                <p className="text-xs font-medium">Chave secreta (cabeçalho x-sinal-crm-token)</p>
                <p className="break-all text-xs text-muted-foreground">{setup.secret}</p>
                <Button size="sm" variant="outline" className="mt-1 min-h-11" onClick={() => void copy(setup.secret, "Chave")}>
                  <Copy aria-hidden /> Copiar chave
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Eventos: lead_created, deal_created, deal_won (com amount em reais) e deal_lost.
                Envie também um id único por evento para não contar duas vezes.
              </p>
            </div>
          )}
          {connected && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">
                Fonte: webhook do CRM{readAt ? ` · último evento em ${readAt}` : " · aguardando o primeiro evento"}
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
                  Sem dado ainda. Assim que o CRM enviar o primeiro evento, o número aparece aqui.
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
              aria-label={connected ? `Gerar nova chave do ${name}` : `Conectar ${name}`}
            >
              {busy === "connect" ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <PlugZap aria-hidden />
              )}
              {connected ? "Nova chave" : "Conectar"}
            </Button>
            {connected && canConnect && (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 flex-1 sm:flex-none sm:px-6"
                onClick={() => void disconnect()}
                disabled={busy !== null}
                aria-label={`Desconectar CRM da ${brandName}`}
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
