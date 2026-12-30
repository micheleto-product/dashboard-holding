import { BRANDS, type Brand } from "./brands";
import { periodBuckets, periodFactor, periodSeed, type PeriodState } from "./period";
import { seeded } from "./rng";
import type { Tone } from "./types";

export type Health = { label: "Saudável" | "Atenção" | "Crítico"; tone: Tone };

/** Health badge from goal attainment: ≥95% healthy, ≥80% attention, below that critical. */
export function healthFromGoal(goalPct: number): Health {
  if (goalPct >= 95) return { label: "Saudável", tone: "success" };
  if (goalPct >= 80) return { label: "Atenção", tone: "warning" };
  return { label: "Crítico", tone: "danger" };
}

export type BrandSummary = {
  brand: Brand;
  revenue: number;
  investment: number;
  leads: number;
  qualifiedLeads: number;
  customers: number;
  cac: number;
  roas: number;
  goalPct: number;
  health: Health;
  revenueSeries: number[];
  investmentSeries: number[];
  change: { revenue: number; investment: number; cac: number; roas: number; leads: number };
};

export function getBrandSummary(brand: Brand, period: PeriodState): BrandSummary {
  const rng = seeded(`summary:${brand.id}:${periodSeed(period)}`);
  const vol = brand.scale * periodFactor(period);
  const revenue = rng.vary(2_350_000, 0.05) * vol * (brand.goalBias / 100);
  const investment = rng.vary(310_000, 0.06) * vol;
  const leads = Math.round(rng.vary(5200, 0.08) * vol);
  const qualifiedLeads = Math.round(leads * rng.range(0.36, 0.46));
  const customers = Math.max(1, Math.round(qualifiedLeads * rng.range(0.14, 0.2) * (brand.goalBias / 100)));
  const goalPct = Math.round(brand.goalBias * rng.vary(1, 0.025) * 10) / 10;
  const n = periodBuckets(period).length;
  const shape = (total: number, trend: number) => {
    const raw = Array.from({ length: n }, (_, i) => (1 + trend * (i / Math.max(1, n - 1) - 0.5)) * rng.vary(1, 0.14));
    const s = raw.reduce((a, b) => a + b, 0);
    return raw.map((r) => (r / s) * total);
  };
  const bias = (brand.goalBias - 90) / 3;
  const revenueSeries = shape(revenue, 0.3 + bias / 40);
  const investmentSeries = shape(investment, 0.15);
  const leadsSeries = shape(leads, 0.2);
  const customersSeries = shape(customers, 0.2);
  // Variacao da demonstracao derivada das proprias series, no mesmo escopo:
  // segunda metade do periodo contra a primeira, nunca sorteada a parte.
  // CAC e ROAS de cada metade usam numerador e denominador da mesma metade.
  const half = Math.max(1, Math.floor(n / 2));
  const sumSlice = (series: number[], from: number, to: number) =>
    series.slice(from, to).reduce((a, b) => a + b, 0);
  const pctChange = (before: number, after: number) =>
    before > 0 ? Math.round(((after - before) / before) * 1000) / 10 : 0;
  // Media por bucket: metades podem ter tamanhos diferentes (ex.: 15 buckets).
  const seriesChange = (series: number[]) =>
    pctChange(sumSlice(series, 0, half) / half, sumSlice(series, half, n) / (n - half));
  const ratioChange = (numerator: number[], denominator: number[]) => {
    const beforeDen = sumSlice(denominator, 0, half);
    const afterDen = sumSlice(denominator, half, n);
    if (beforeDen <= 0 || afterDen <= 0) return 0;
    return pctChange(
      sumSlice(numerator, 0, half) / beforeDen,
      sumSlice(numerator, half, n) / afterDen,
    );
  };
  return {
    brand,
    revenue,
    investment,
    leads,
    qualifiedLeads,
    customers,
    cac: customers > 0 ? investment / customers : 0,
    roas: investment > 0 ? revenue / investment : 0,
    goalPct,
    health: healthFromGoal(goalPct),
    revenueSeries,
    investmentSeries,
    change: {
      revenue: seriesChange(revenueSeries),
      investment: seriesChange(investmentSeries),
      cac: ratioChange(investmentSeries, customersSeries),
      roas: ratioChange(revenueSeries, investmentSeries),
      leads: seriesChange(leadsSeries),
    },
  };
}

export function getHoldingSummary(period: PeriodState, brands: Brand[] = BRANDS) {
  const items = brands.map((b) => getBrandSummary(b, period));
  const sum = (f: (s: BrandSummary) => number) => items.reduce((a, s) => a + f(s), 0);
  const revenue = sum((s) => s.revenue);
  const investment = sum((s) => s.investment);
  const weighted = (f: (s: BrandSummary) => number, w: (s: BrandSummary) => number) => {
    const totalWeight = sum(w);
    return totalWeight > 0 ? sum((s) => f(s) * w(s)) / totalWeight : 0;
  };
  return {
    items,
    totals: {
      revenue,
      investment,
      cac: sum((s) => s.customers) > 0 ? investment / sum((s) => s.customers) : 0,
      roas: investment > 0 ? revenue / investment : 0,
      qualifiedLeads: sum((s) => s.qualifiedLeads),
    },
    change: {
      revenue: weighted((s) => s.change.revenue, (s) => s.revenue),
      investment: weighted((s) => s.change.investment, (s) => s.investment),
      cac: weighted((s) => s.change.cac, (s) => s.qualifiedLeads),
      roas: weighted((s) => s.change.roas, (s) => s.revenue),
      leads: weighted((s) => s.change.leads, (s) => s.qualifiedLeads),
    },
  };
}
