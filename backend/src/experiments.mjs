/**
 * Experimentos e decisões de Growth no servidor (mesmas regras da tela):
 * hipótese e critério antes de rodar, aprendizado para concluir/decidir,
 * custo ausente é sem dado (null), nunca zero fingido. Lista fechada de
 * campos: nada além do registro entra no armazenamento.
 */
const STATUSES = ["ideia", "rodando", "pausado", "concluido"];
const DECISIONS = ["sem-decisao", "escalar", "manter", "cortar"];
export const MAX_EXPERIMENTS = 200;
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function normalizeExperiment(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const exp = {
    id: text(raw.id, 80),
    title: text(raw.title, 120),
    hypothesis: text(raw.hypothesis, 500),
    brandId: text(raw.brandId, 60),
    channelId: text(raw.channelId, 60),
    metric: text(raw.metric, 120),
    successCriterion: text(raw.successCriterion, 300),
    stopCriterion: text(raw.stopCriterion, 300),
    costBRL:
      typeof raw.costBRL === "number" && Number.isFinite(raw.costBRL) && raw.costBRL >= 0
        ? raw.costBRL
        : null,
    status: STATUSES.includes(raw.status) ? raw.status : null,
    result: text(raw.result, 1000),
    learning: text(raw.learning, 1000),
    decision: DECISIONS.includes(raw.decision) ? raw.decision : null,
    createdAt: text(raw.createdAt, 40),
    updatedAt: text(raw.updatedAt, 40),
  };
  if (!exp.id || !exp.title || !exp.hypothesis || !exp.metric || !exp.successCriterion) return null;
  if (!exp.status || !exp.decision) return null;
  if ((exp.status === "concluido" || exp.decision !== "sem-decisao") && !exp.learning) return null;
  return exp;
}

/** Lista inteira válida ou nada: registro inválido recusa a gravação. */
export function validateExperiments(list) {
  if (!Array.isArray(list) || list.length > MAX_EXPERIMENTS) return null;
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const exp = normalizeExperiment(raw);
    if (!exp || seen.has(exp.id)) return null;
    seen.add(exp.id);
    out.push(exp);
  }
  return out;
}
