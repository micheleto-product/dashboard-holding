/**
 * Registro de experimentos e decisões de Growth (plano de negócios do Sinal:
 * validar rápido com CAC zero, registrar teste, aprendizado e próximo passo).
 * Custo ausente é "sem dado" (null), nunca zero fingido; custo zero explícito
 * é o teste CAC zero. Nada aqui inventa resultado: decisão só com aprendizado.
 */
export type ExperimentStatus = "ideia" | "rodando" | "pausado" | "concluido";
export type ExperimentDecision = "sem-decisao" | "escalar" | "manter" | "cortar";

export interface Experiment {
  id: string;
  title: string;
  hypothesis: string;
  brandId: string;
  channelId: string;
  metric: string;
  successCriterion: string;
  stopCriterion: string;
  costBRL: number | null;
  status: ExperimentStatus;
  result: string;
  learning: string;
  decision: ExperimentDecision;
  createdAt: string;
  updatedAt: string;
}

export const EXPERIMENT_STATUS_LABELS: Record<ExperimentStatus, string> = {
  ideia: "Ideia",
  rodando: "Rodando",
  pausado: "Pausado",
  concluido: "Concluído",
};
export const EXPERIMENT_DECISION_LABELS: Record<ExperimentDecision, string> = {
  "sem-decisao": "Sem decisão",
  escalar: "Escalar",
  manter: "Manter",
  cortar: "Cortar",
};

const STATUSES = Object.keys(EXPERIMENT_STATUS_LABELS) as ExperimentStatus[];
const DECISIONS = Object.keys(EXPERIMENT_DECISION_LABELS) as ExperimentDecision[];
const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

export function validateExperiment(input: Partial<Experiment>): string | null {
  if (!text(input.title, 120)) return "Dê um título ao experimento.";
  if (!text(input.hypothesis, 500)) return "Escreva a hipótese que o teste vai provar ou derrubar.";
  if (!text(input.metric, 120)) return "Escolha a métrica principal do teste.";
  if (!text(input.successCriterion, 300))
    return "Defina o critério de sucesso antes de rodar, para não mover a trave depois.";
  if (input.costBRL != null && (!Number.isFinite(input.costBRL) || input.costBRL < 0))
    return "Custo precisa ser zero ou positivo, ou ficar vazio como sem dado.";
  if (input.status && !STATUSES.includes(input.status)) return "Status inválido.";
  if (input.decision && !DECISIONS.includes(input.decision)) return "Decisão inválida.";
  if (
    (input.status === "concluido" || (input.decision && input.decision !== "sem-decisao")) &&
    !text(input.learning, 1000)
  )
    return "Concluir ou decidir exige aprendizado registrado, mesmo se o teste falhou.";
  return null;
}

export function normalizeExperiment(raw: unknown): Experiment | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Experiment>;
  const exp: Experiment = {
    id: text(r.id, 80) || `exp-${Math.abs(hash(text(r.title, 120)))}`,
    title: text(r.title, 120),
    hypothesis: text(r.hypothesis, 500),
    brandId: text(r.brandId, 60),
    channelId: text(r.channelId, 60),
    metric: text(r.metric, 120),
    successCriterion: text(r.successCriterion, 300),
    stopCriterion: text(r.stopCriterion, 300),
    costBRL:
      typeof r.costBRL === "number" && Number.isFinite(r.costBRL) && r.costBRL >= 0
        ? r.costBRL
        : null,
    status: STATUSES.includes(r.status as ExperimentStatus)
      ? (r.status as ExperimentStatus)
      : "ideia",
    result: text(r.result, 1000),
    learning: text(r.learning, 1000),
    decision: DECISIONS.includes(r.decision as ExperimentDecision)
      ? (r.decision as ExperimentDecision)
      : "sem-decisao",
    createdAt: text(r.createdAt, 40),
    updatedAt: text(r.updatedAt, 40),
  };
  return validateExperiment(exp) ? null : exp;
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export function parseExperiments(raw: string | null): Experiment[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    return list
      .map(normalizeExperiment)
      .filter((e): e is Experiment => {
        if (!e || seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
      })
      .slice(0, 200);
  } catch {
    return [];
  }
}

export function experimentSummary(list: Experiment[]) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<
    ExperimentStatus,
    number
  >;
  let knownCost = 0;
  let costKnownCount = 0;
  let cacZeroCount = 0;
  for (const e of list) {
    byStatus[e.status] += 1;
    if (e.costBRL != null) {
      knownCost += e.costBRL;
      costKnownCount += 1;
      if (e.costBRL === 0) cacZeroCount += 1;
    }
  }
  return {
    total: list.length,
    byStatus,
    decided: list.filter((e) => e.decision !== "sem-decisao").length,
    // Sem nenhum custo informado, total é sem dado (null), não zero.
    knownCost: costKnownCount ? knownCost : null,
    costKnownCount,
    cacZeroCount,
  };
}

const csvCell = (v: string | number | null) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // anti fórmula em planilha
  return `"${s.replaceAll('"', '""')}"`;
};

export function buildExperimentsCsv(list: Experiment[]): string {
  const head = [
    "titulo","hipotese","empresa","canal","metrica","criterio_sucesso","criterio_pausa",
    "custo_brl","status","resultado","aprendizado","decisao","criado_em","atualizado_em",
  ];
  const rows = list.map((e) =>
    [
      e.title, e.hypothesis, e.brandId, e.channelId, e.metric, e.successCriterion,
      e.stopCriterion, e.costBRL, EXPERIMENT_STATUS_LABELS[e.status], e.result, e.learning,
      EXPERIMENT_DECISION_LABELS[e.decision], e.createdAt, e.updatedAt,
    ]
      .map(csvCell)
      .join(";"),
  );
  return [head.join(";"), ...rows].join("\n");
}
