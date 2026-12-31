import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Loader2, PlugZap, RefreshCw, Unplug, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SINAL_API_URL, useAuth } from "./auth-state";
import { useAppState } from "./app-state";
import { BRANDS } from "@/lib/bi/brands";
import {
  META_API_PATHS,
  metaMetricRows,
  metaSelectionLabel,
  metaStatusLabel,
  isMetaAuthorizeUrl,
  parseMetaSnapshot,
  type MetaConnectionStatus,
  type MetaServiceId,
  type MetaSnapshot,
} from "@/lib/bi/one-touch-connectors";

type Option = { id: string; name: string };
type Options = Record<"facebook" | "instagram" | "metaAds", Option[]>;

const OPTION_KEY: Record<MetaServiceId, keyof Options> = {
  instagram: "instagram",
  facebook: "facebook",
  "meta-ads": "metaAds",
};
const SELECT_FIELD: Record<MetaServiceId, string> = {
  instagram: "instagramId",
  facebook: "pageId",
  "meta-ads": "adAccountId",
};

let metaReturnHandled = false;

/* Linha da Meta: Instagram, Facebook e Meta Ads em um Facebook Login oficial, por empresa. */
export function MetaConnect({
  service,
  name,
  info,
  icon: Icon,
  expanded,
  onToggle,
}: {
  service: MetaServiceId;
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
  const [status, setStatus] = useState<MetaConnectionStatus | null>(null);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [snapshot, setSnapshot] = useState<MetaSnapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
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
      const res = await fetch(`${SINAL_API_URL}${META_API_PATHS.status}?brand=${brandId}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.meta) throw new Error("status");
      setStatus({ ...data.meta, selection: data.meta.selection || {} });
      setError("");
    } catch {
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
    void refresh();
    if (!metaReturnHandled) {
      metaReturnHandled = true;
      const params = new URLSearchParams(window.location.search);
      const result = params.get("meta");
      if (result === "conectado")
        toast.success("Meta conectada. Agora escolha a conta de cada serviço.");
      else if (result === "recusado") toast("Conexão cancelada");
      if (result) {
        params.delete("meta");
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
      const res = await fetch(`${SINAL_API_URL}${META_API_PATHS.metrics}?brand=${brandId}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setSnapshot(parseMetaSnapshot(data.snapshot));
    } catch {
      /* mantém a última leitura real com a hora dela */
    }
    if (canConnect) {
      try {
        const res = await fetch(`${SINAL_API_URL}${META_API_PATHS.options}?brand=${brandId}`, {
          credentials: "include",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error("options");
        setOptions(data.options?.[OPTION_KEY[service]] || []);
        // Conta única autorizada pode ter sido selecionada no servidor:
        // reflete na tela sem pedir reconectar.
        if (data.selection) {
          setStatus((prev) => (prev ? { ...prev, selection: data.selection } : prev));
          if (data.snapshot) setSnapshot(parseMetaSnapshot(data.snapshot));
        }
      } catch {
        // Seletor continua visível com o erro, nunca some em silêncio.
        setOptions([]);
        setError("Não consegui listar as contas agora. Toque em Reconectar ou tente de novo.");
      }
    }
  }, [brandId, canConnect, service]);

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
      const { res, data } = await post(META_API_PATHS.start, { brand: brandId });
      if (res.status === 503 || data.error === "oauth_not_configured") {
        setStatus((s) => (s ? { ...s, configured: false } : s));
        setError("Ativação pendente.");
        return;
      }
      if (!res.ok || !isMetaAuthorizeUrl(data.authorizeUrl)) throw new Error("start_failed");
      window.location.assign(data.authorizeUrl);
    } catch {
      setError("Não consegui abrir a Meta agora.");
    } finally {
      setBusy(null);
    }
  }

  async function select(id: string) {
    if (!SINAL_API_URL || !status) return;
    setBusy("select");
    setError("");
    try {
      // Só o campo deste serviço: os outros mantêm a escolha atual.
      const { res, data } = await post(META_API_PATHS.select, {
        brand: brandId,
        [SELECT_FIELD[service]]: id || null,
      });
      if (!res.ok) throw new Error("select_failed");
      setSnapshot(parseMetaSnapshot(data.snapshot));
      await refresh();
      toast.success(`${name} ligado à ${brandName}`);
    } catch {
      setError("Não consegui salvar a escolha agora.");
    } finally {
      setBusy(null);
    }
  }

  async function update() {
    if (!SINAL_API_URL) return;
    setBusy("update");
    setError("");
    try {
      if (canConnect) await post(META_API_PATHS.sync, { brand: brandId });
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
      const { res } = await post(META_API_PATHS.disconnect, { brand: brandId });
      if (!res.ok) throw new Error("disconnect_failed");
      toast.success(`Meta desconectada da ${brandName} e zerado`);
      setSnapshot(null);
      setOptions(null);
      await refresh();
    } catch {
      setError("Não consegui desconectar agora.");
    } finally {
      setBusy(null);
    }
  }

  const view = metaStatusLabel(service, status);
  const connected = Boolean(status?.connected);
  const chosen = metaSelectionLabel(service, status?.selection);
  const rows = metaMetricRows(service, snapshot);
  const readAt = snapshot
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(snapshot.fetchedAt))
    : null;
  const selectedId =
    service === "instagram"
      ? status?.selection.instagramId
      : service === "facebook"
        ? status?.selection.pageId
        : status?.selection.adAccountId;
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
  const panelId = `conectar-${service}`;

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
          <span className="block text-xs leading-snug text-muted-foreground">{chosen || info}</span>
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
              ? `Conta da Meta ligada à ${brandName}${status?.accountName ? `: ${status.accountName}` : ""}.`
              : `Um toque abre a Meta para autorizar a ${brandName}. Sem senha no Sinal.`}
          </p>
          {connected && canConnect && (
            <label className="mt-3 block text-sm">
              <span className="mb-1 block text-muted-foreground">Conta da {brandName}</span>
              <select
                className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
                value={selectedId || ""}
                disabled={busy !== null || options === null}
                onChange={(e) => void select(e.target.value)}
                aria-label={`Escolher conta do ${name} para a ${brandName}`}
              >
                <option value="">{options === null ? "Carregando contas…" : "Escolher…"}</option>
                {(options || []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              {options !== null && options.length === 0 && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  Nenhuma conta encontrada neste login da Meta.
                </span>
              )}
            </label>
          )}
          {connected && chosen && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">
                Fonte: API oficial da Meta{readAt ? ` · lido em ${readAt}` : " · lendo agora"}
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
            {connected && chosen && (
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
                aria-label={`Desconectar Meta da ${brandName}`}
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
