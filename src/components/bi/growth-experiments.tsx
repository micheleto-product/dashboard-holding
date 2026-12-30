import { Download, FlaskConical, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Panel } from "@/components/bi/panel";
import { SINAL_API_URL, useAuth } from "@/components/bi/auth-state";
import { useGrowth } from "@/components/bi/growth-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { canEditData, canExport, canUseReports, canViewBrand } from "@/lib/bi/auth";
import { BRANDS } from "@/lib/bi/brands";
import {
  buildExperimentsCsv,
  EXPERIMENT_DECISION_LABELS,
  EXPERIMENT_STATUS_LABELS,
  experimentSummary,
  parseExperiments,
  validateExperiment,
  type Experiment,
  type ExperimentDecision,
  type ExperimentStatus,
} from "@/lib/bi/experiments";
import { downloadText } from "@/lib/bi/growth-data";
import { formatValue } from "@/lib/bi/format";

const KEY = "sinal:experiments:v1";
const empty = {
  title: "",
  hypothesis: "",
  brandId: "sinal",
  channelId: "",
  metric: "",
  successCriterion: "",
  stopCriterion: "",
  cost: "",
};

/**
 * Experimentos e decisões do plano: hipótese, critério antes de rodar,
 * aprendizado e decisão de escalar, manter ou cortar. Registro permanente
 * no servidor quando logado; neste aparelho só como reserva, e a tela diz
 * onde está guardado.
 */
export function GrowthExperiments() {
  const { user } = useAuth();
  const { channels } = useGrowth();
  const [list, setList] = useState<Experiment[]>([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [storage, setStorage] = useState<"carregando" | "servidor" | "aparelho">("carregando");
  const editable = canEditData(user);
  const summary = useMemo(() => experimentSummary(list), [list]);

  useEffect(() => {
    let local: Experiment[] = [];
    try {
      local = parseExperiments(localStorage.getItem(KEY));
    } catch {
      local = [];
    }
    setList(local);
    if (!SINAL_API_URL) {
      setStorage("aparelho");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${SINAL_API_URL}/experiments`, { credentials: "include" });
        if (!res.ok) throw new Error("experiments_unavailable");
        const data = (await res.json()) as { experiments?: unknown };
        const server = parseExperiments(JSON.stringify(data.experiments ?? []));
        if (cancelled) return;
        if (server.length > 0) {
          setList(server);
          try { localStorage.setItem(KEY, JSON.stringify(server)); } catch { /* reserva opcional */ }
          setStorage("servidor");
        } else if (local.length > 0 && editable) {
          // Migração única: o que estava só neste aparelho sobe para o servidor.
          const put = await fetch(`${SINAL_API_URL}/experiments`, {
            method: "PUT", credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ experiments: local }),
          });
          if (!cancelled) setStorage(put.ok ? "servidor" : "aparelho");
        } else {
          setStorage("servidor");
        }
      } catch {
        if (!cancelled) setStorage("aparelho");
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (next: Experiment[]) => {
    setList(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      setError("Não consegui guardar neste aparelho. Exporte o CSV para não perder.");
    }
    if (!SINAL_API_URL) { setStorage("aparelho"); return; }
    void fetch(`${SINAL_API_URL}/experiments`, {
      method: "PUT", credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ experiments: next }),
    })
      .then((res) => setStorage(res.ok ? "servidor" : "aparelho"))
      .catch(() => setStorage("aparelho"));
  };

  if (!canUseReports(user)) {
    return (
      <Panel title="Sem acesso a experimentos" subtitle="Produção só vê números do canal liberado.">
        <p className="text-sm text-muted-foreground">
          Registrar teste e decisão é de administrador, coadministrador, visualizador ou exportação.
        </p>
      </Panel>
    );
  }

  const add = () => {
    const now = new Date().toISOString();
    const exp: Experiment = {
      id: `exp-${Date.now().toString(36)}`,
      title: form.title,
      hypothesis: form.hypothesis,
      brandId: form.brandId,
      channelId: form.channelId || channels[0]?.id || "",
      metric: form.metric,
      successCriterion: form.successCriterion,
      stopCriterion: form.stopCriterion,
      costBRL: form.cost.trim() === "" ? null : Number(form.cost.replace(",", ".")),
      status: "ideia",
      result: "",
      learning: "",
      decision: "sem-decisao",
      createdAt: now,
      updatedAt: now,
    };
    const invalid = validateExperiment(exp);
    if (invalid) return setError(invalid);
    setError(null);
    save([exp, ...list]);
    setForm(empty);
  };

  const patch = (id: string, changes: Partial<Experiment>) => {
    const next = list.map((e) =>
      e.id === id ? { ...e, ...changes, updatedAt: new Date().toISOString() } : e,
    );
    const changed = next.find((e) => e.id === id);
    const invalid = changed ? validateExperiment(changed) : null;
    if (invalid) return setError(invalid);
    setError(null);
    save(next);
  };

  const field = (
    label: string,
    key: keyof typeof empty,
    props: { placeholder?: string; inputMode?: "decimal" } = {},
  ) => (
    <label className="grid min-w-0 gap-1.5 text-xs text-muted-foreground">
      <span>{label}</span>
      <Input
        aria-label={label}
        value={form[key]}
        placeholder={props.placeholder}
        inputMode={props.inputMode}
        disabled={!editable}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className="bg-card text-foreground"
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <Panel
        title="Experimentos e decisões"
        subtitle="Hipótese, critério de sucesso antes de rodar, aprendizado e decisão. Validar rápido, com CAC zero quando der."
      >
        <p role="note" className="rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
{storage === "servidor"
            ? "Guardado no servidor: o registro vale em qualquer aparelho, com backup junto das contas e conexões."
            : storage === "carregando"
              ? "Conferindo onde o registro está guardado..."
              : "Guardado neste aparelho por enquanto: não consegui falar com o servidor. Exporte o CSV para não perder."}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Experimentos", String(summary.total)],
            ["Rodando", String(summary.byStatus.rodando)],
            ["Com decisão", String(summary.decided)],
            [
              "Custo conhecido",
              summary.knownCost == null
                ? "Sem dado"
                : `${formatValue(summary.knownCost, "currency")} em ${summary.costKnownCount} teste(s)`,
            ],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-lg border bg-card p-4">
              <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</dt>
              <dd className="num mt-1 font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {canExport(user) && list.length > 0 && (
          <Button
            className="mt-4"
            variant="outline"
            onClick={() =>
              downloadText(buildExperimentsCsv(list), "sinal-experimentos.csv", "text/csv;charset=utf-8")
            }
          >
            <Download /> Exportar experimentos CSV
          </Button>
        )}
      </Panel>

      {editable && (
        <Panel title="Novo experimento" subtitle="Uma frente por vez. Critério definido antes, sem mover a trave depois.">
          <div className="grid gap-3 sm:grid-cols-2">
            {field("Título", "title", { placeholder: "Ex.: Post semanal prova governança" })}
            {field("Métrica principal", "metric", { placeholder: "Ex.: conversas qualificadas" })}
            <label className="grid min-w-0 gap-1.5 text-xs text-muted-foreground">
              <span>Empresa</span>
              <select
                aria-label="Empresa"
                value={form.brandId}
                onChange={(e) => setForm({ ...form, brandId: e.target.value })}
                className="h-9 rounded-md border bg-card px-2 text-sm text-foreground"
              >
                {BRANDS.filter((b) => canViewBrand(user, b.id)).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-xs text-muted-foreground">
              <span>Canal</span>
              <select
                aria-label="Canal"
                value={form.channelId || channels[0]?.id || ""}
                onChange={(e) => setForm({ ...form, channelId: e.target.value })}
                className="h-9 rounded-md border bg-card px-2 text-sm text-foreground"
              >
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            {field("Critério de sucesso", "successCriterion", { placeholder: "Ex.: 5 respostas úteis em 25 conexões" })}
            {field("Critério de pausa", "stopCriterion", { placeholder: "Ex.: 0 resposta após 2 semanas" })}
            {field("Custo em R$ (vazio = sem dado, 0 = CAC zero)", "cost", { inputMode: "decimal", placeholder: "0" })}
          </div>
          <label className="mt-3 grid gap-1.5 text-xs text-muted-foreground">
            <span>Hipótese</span>
            <Textarea
              aria-label="Hipótese"
              value={form.hypothesis}
              onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
              placeholder="Se mostrarmos prova concreta toda semana, investidores e gestores respondem mais."
              className="bg-card text-foreground"
            />
          </label>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          <Button className="mt-4" onClick={add}>
            <FlaskConical /> Registrar experimento
          </Button>
        </Panel>
      )}
      {!editable && error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="grid gap-3">
        {list.length === 0 && (
          <Panel title="Nenhum experimento ainda" subtitle="O primeiro teste do plano nasce aqui, com hipótese e critério.">
            <p className="text-sm text-muted-foreground">
              Sem registro, não há aprendizado comparável. Comece por um teste CAC zero.
            </p>
          </Panel>
        )}
        {list.map((e) => (
          <article key={e.id} className="min-w-0 rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-start gap-2">
              <h3 className="min-w-0 flex-1 font-semibold break-words">{e.title}</h3>
              <Badge variant={e.status === "rodando" ? "success" : "secondary"}>
                {EXPERIMENT_STATUS_LABELS[e.status]}
              </Badge>
              <Badge variant="outline">{EXPERIMENT_DECISION_LABELS[e.decision]}</Badge>
            </div>
            <p className="mt-2 text-sm text-muted-foreground break-words">{e.hypothesis}</p>
            <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-[11px] uppercase text-muted-foreground">Métrica</dt><dd className="break-words">{e.metric}</dd></div>
              <div><dt className="text-[11px] uppercase text-muted-foreground">Sucesso</dt><dd className="break-words">{e.successCriterion}</dd></div>
              <div><dt className="text-[11px] uppercase text-muted-foreground">Pausa</dt><dd className="break-words">{e.stopCriterion || "Sem dado"}</dd></div>
              <div><dt className="text-[11px] uppercase text-muted-foreground">Custo</dt><dd className="num">{e.costBRL == null ? "Sem dado" : formatValue(e.costBRL, "currency")}</dd></div>
            </dl>
            {editable && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs text-muted-foreground">
                  <span>Status</span>
                  <select
                    aria-label={`Status de ${e.title}`}
                    value={e.status}
                    onChange={(ev) => patch(e.id, { status: ev.target.value as ExperimentStatus })}
                    className="h-9 rounded-md border bg-card px-2 text-sm text-foreground"
                  >
                    {Object.entries(EXPERIMENT_STATUS_LABELS).map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs text-muted-foreground">
                  <span>Decisão</span>
                  <select
                    aria-label={`Decisão de ${e.title}`}
                    value={e.decision}
                    onChange={(ev) => patch(e.id, { decision: ev.target.value as ExperimentDecision })}
                    className="h-9 rounded-md border bg-card px-2 text-sm text-foreground"
                  >
                    {Object.entries(EXPERIMENT_DECISION_LABELS).map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs text-muted-foreground sm:col-span-2">
                  <span>Resultado observado</span>
                  <Textarea
                    aria-label={`Resultado de ${e.title}`}
                    defaultValue={e.result}
                    onBlur={(ev) => patch(e.id, { result: ev.target.value })}
                    className="bg-card text-foreground"
                  />
                </label>
                <label className="grid gap-1.5 text-xs text-muted-foreground sm:col-span-2">
                  <span>Aprendizado (exigido para concluir ou decidir)</span>
                  <Textarea
                    aria-label={`Aprendizado de ${e.title}`}
                    defaultValue={e.learning}
                    onBlur={(ev) => patch(e.id, { learning: ev.target.value })}
                    className="bg-card text-foreground"
                  />
                </label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-self-start text-destructive"
                  onClick={() => save(list.filter((x) => x.id !== e.id))}
                >
                  <Trash2 /> Excluir registro
                </Button>
              </div>
            )}
            {!editable && (e.result || e.learning) && (
              <p className="mt-3 text-sm break-words">
                {e.result && <>Resultado: {e.result}. </>}
                {e.learning && <>Aprendizado: {e.learning}</>}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
