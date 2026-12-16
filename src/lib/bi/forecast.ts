import type { Fact, GrowthDataset } from "./growth-data";
import { BRANDS } from "./brands";
import { CHANNELS } from "./growth-taxonomy";

export type ForecastPoint = { date: string; value: number };
export type ForecastResult = {
  metricId: string;
  points: number;
  history: number;
  next: number;
  low: number;
  high: number;
  trendPercent: number;
  confidence: number;
  probabilityUp: number;
  scenario: { pessimistic: number; base: number; optimistic: number };
  story: string;
  recommendation: string;
};
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
function erf(x: number) {
  const s = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
    0.254829592 * t * Math.exp(-x * x);
  return s * y;
}
const normalCdf = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

/** Série diária real do dataset. Ausência de dia não vira zero: só dias com registro entram. */
export function dailySeries(facts: Fact[], metricId: string): ForecastPoint[] {
  const by = new Map<string, number>();
  for (const f of facts)
    if (f.metricId === metricId && Number.isFinite(f.value) && f.value >= 0)
      by.set(f.date, (by.get(f.date) ?? 0) + f.value);
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
}

/**
 * Previsão transparente: regressão linear + média móvel exponencial.
 * Sem histórico suficiente, retorna null em vez de inventar futuro.
 * Probabilidades vêm dos resíduos observados, não de promessa comercial.
 */
export function forecastSeries(
  points: ForecastPoint[],
  metricId = "receita",
  horizonDays = 30,
): ForecastResult | null {
  const clean = points.filter((p) => Number.isFinite(p.value) && p.value >= 0);
  if (clean.length < 7) return null;
  const y = clean.map((p) => p.value),
    n = y.length,
    xMean = (n - 1) / 2,
    yMean = mean(y);
  const den = y.reduce((s, _, i) => s + (i - xMean) ** 2, 0),
    slope = den ? y.reduce((s, v, i) => s + (i - xMean) * (v - yMean), 0) / den : 0;
  const intercept = yMean - slope * xMean;
  let ewma = y[0] ?? 0;
  for (const v of y.slice(1)) ewma = 0.35 * v + 0.65 * ewma;
  const linearNext = Math.max(0, intercept + slope * (n - 1 + horizonDays));
  const ewmaNext = Math.max(0, ewma + slope * horizonDays * 0.6);
  const next = 0.6 * linearNext + 0.4 * ewmaNext;
  const residuals = y.map((v, i) => v - (intercept + slope * i));
  const sigma = Math.sqrt(mean(residuals.map((r) => r * r))) || Math.max(1, yMean * 0.05);
  const uncertainty = sigma * Math.sqrt(1 + horizonDays / Math.max(7, n));
  const low = Math.max(0, next - 1.28 * uncertainty),
    high = next + 1.28 * uncertainty;
  const recent = mean(y.slice(-7)),
    previous = mean(y.slice(-14, -7).length ? y.slice(-14, -7) : y.slice(0, Math.max(1, n - 7)));
  const trendPercent = previous > 0 ? ((recent - previous) / previous) * 100 : 0;
  const cv = yMean > 0 ? sigma / yMean : 1;
  const confidence = Math.round(clamp(35 + Math.min(35, n) - cv * 45, 15, 92));
  const probabilityUp = Math.round(
    clamp(normalCdf((next - recent) / Math.max(1, uncertainty)) * 100, 2, 98),
  );
  const direction =
    trendPercent > 3 ? "aceleração" : trendPercent < -3 ? "desaceleração" : "estabilidade";
  return {
    metricId,
    points: n,
    history: yMean * horizonDays,
    next: next * horizonDays,
    low: low * horizonDays,
    high: high * horizonDays,
    trendPercent,
    confidence,
    probabilityUp,
    scenario: {
      pessimistic: low * horizonDays,
      base: next * horizonDays,
      optimistic: high * horizonDays,
    },
    story: `Os últimos ${n} dias com registro mostram ${direction} de ${Math.abs(trendPercent).toFixed(1)}% na janela recente. A previsão combina tendência e nível recente, com intervalo pela variação observada.`,
    recommendation:
      probabilityUp >= 65
        ? "Melhor ação: proteger o que está puxando a tendência e testar aumento pequeno de verba só onde CAC, CPL ou ROAS têm numerador e denominador no mesmo escopo."
        : probabilityUp <= 40
          ? "Melhor ação: não escalar verba agora. Corrigir cobertura, oferta e canal com pior eficiência antes do próximo teste."
          : "Melhor ação: manter verba, rodar um teste controlado e revisar quando entrarem novos dias reais.",
  };
}

export function datasetForecast(dataset: GrowthDataset, metricId = "receita") {
  return forecastSeries(dailySeries(dataset.facts, metricId), metricId);
}

/** Ranking de ação por eficiência observada; sem denominador, canal fica fora. */
export function bestActions(dataset: GrowthDataset) {
  type G = {
    brandId: string;
    channelId: string;
    investment: number;
    leads: number;
    revenue: number;
  };
  const map = new Map<string, G>();
  for (const f of dataset.facts) {
    if (!["investimento", "leads", "receita"].includes(f.metricId) || f.value < 0) continue;
    const k = `${f.brandId}:${f.channelId}`;
    const g = map.get(k) ?? {
      brandId: f.brandId,
      channelId: f.channelId,
      investment: 0,
      leads: 0,
      revenue: 0,
    };
    if (f.metricId === "investimento") g.investment += f.value;
    if (f.metricId === "leads") g.leads += f.value;
    if (f.metricId === "receita") g.revenue += f.value;
    map.set(k, g);
  }
  return [...map.values()]
    .filter((g) => g.investment > 0 && (g.leads > 0 || g.revenue > 0))
    .map((g) => ({
      ...g,
      roas: g.revenue > 0 ? g.revenue / g.investment : null,
      cpl: g.leads > 0 ? g.investment / g.leads : null,
      score:
        (g.revenue > 0 ? g.revenue / g.investment : 0) +
        (g.leads > 0 ? Math.min(3, 100 / Math.max(1, g.investment / g.leads)) : 0),
      label: `${BRANDS.find((b) => b.id === g.brandId)?.name ?? g.brandId} · ${CHANNELS.find((c) => c.id === g.channelId)?.name ?? g.channelId}`,
    }))
    .sort((a, b) => b.score - a.score);
}

/** Aprendizado com uso: feedback local ajusta peso de recomendação, sem enviar dado para fora. */
export type LearningState = { accepted: number; rejected: number; weight: number };
export function learnFromFeedback(state: LearningState, accepted: boolean): LearningState {
  const acceptedCount = state.accepted + (accepted ? 1 : 0),
    rejected = state.rejected + (accepted ? 0 : 1);
  const total = acceptedCount + rejected;
  return {
    accepted: acceptedCount,
    rejected,
    weight: total ? Math.round((0.5 + acceptedCount / total) * 100) / 100 : 1,
  };
}
export const LEARNING_KEY = "sinal-learning-v1";
export function readLearning(
  storage: Pick<Storage, "getItem"> | undefined = typeof localStorage !== "undefined"
    ? localStorage
    : undefined,
): LearningState {
  try {
    const raw = storage?.getItem(LEARNING_KEY);
    if (raw) {
      const p = JSON.parse(raw) as LearningState;
      if (
        [p.accepted, p.rejected, p.weight].every(Number.isFinite) &&
        p.accepted >= 0 &&
        p.rejected >= 0 &&
        p.weight >= 0.5 &&
        p.weight <= 1.5
      )
        return p;
    }
  } catch {
    /* memória local opcional */
  }
  return { accepted: 0, rejected: 0, weight: 1 };
}
export function saveLearning(
  state: LearningState,
  storage: Pick<Storage, "setItem"> | undefined = typeof localStorage !== "undefined"
    ? localStorage
    : undefined,
) {
  try {
    storage?.setItem(LEARNING_KEY, JSON.stringify(state));
  } catch {
    /* sem bloquear UX */
  }
}
