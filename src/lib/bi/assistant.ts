import { BRANDS } from "./brands";
import { getHoldingSummary, healthFromGoal } from "./holding";
import { formatValue, formatDelta } from "./format";
import { periodLabel, type PeriodState } from "./period";
import {
  metricValue,
  pillarSummaries,
  revenueReconciliation,
  type Fact,
  type GrowthDataset,
} from "./growth-data";
import { CHANNELS } from "./growth-taxonomy";
import { bestActions, datasetForecast } from "./forecast";

export type AssistantReply = {
  text: string;
  bullets?: string[] | undefined;
  recommendation?: string | undefined;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const validFacts = (facts: Fact[]) => facts.filter((f) => Number.isFinite(f.value) && f.value >= 0);
const brandName = (id: string) => BRANDS.find((b) => b.id === id)?.name ?? id;
const channelName = (id: string) => CHANNELS.find((c) => c.id === id)?.name ?? id;
const groupLabel = (brandId: string, channelId: string) =>
  `${brandName(brandId)} · ${channelName(channelId)}`;

type BrandChannelTotal = { brandId: string; channelId: string; value: number };

/**
 * Totais por empresa e canal a partir do dataset atual (importado ou
 * demonstração identificada). Presença do registro importa: um zero
 * explícito é dado confirmado; ausência do registro é "sem dado" e
 * nunca entra como zero.
 */
function totalsByBrandChannel(facts: Fact[], metricId: string): BrandChannelTotal[] {
  const groups = new Map<string, BrandChannelTotal>();
  for (const fact of validFacts(facts)) {
    if (fact.metricId !== metricId) continue;
    const key = `${fact.brandId}:${fact.channelId}`;
    const group = groups.get(key) ?? { brandId: fact.brandId, channelId: fact.channelId, value: 0 };
    group.value += fact.value;
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) =>
      b.value - a.value ||
      groupLabel(a.brandId, a.channelId).localeCompare(groupLabel(b.brandId, b.channelId)),
  );
}

const share = (value: number, total: number) =>
  total > 0
    ? `${formatValue((value / total) * 100, "percent")} do total`
    : "participação sem dado (total zero explícito)";

/**
 * Meta de receita só sobre escopos (empresa, canal, subcanal e campanha)
 * com receita confirmada atribuída e meta_receita maior que zero no mesmo
 * escopo. Receita sem meta e meta sem receita ficam fora do cálculo e
 * aparecem como cobertura parcial, nunca como zero.
 */
function goalReply(dataset: GrowthDataset, sourceLabel: string): AssistantReply {
  type Scope = {
    brandId: string;
    channelId: string;
    revenue: number;
    hasRevenue: boolean;
    goal: number;
    hasGoal: boolean;
  };
  const scopes = new Map<string, Scope>();
  for (const fact of validFacts(dataset.facts)) {
    if (fact.channelId === "nao-atribuido") continue;
    if (fact.metricId !== "receita" && fact.metricId !== "meta_receita") continue;
    const key = `${fact.brandId}:${fact.channelId}:${fact.subchannelId}:${fact.campaign.trim().toLowerCase()}`;
    const scope = scopes.get(key) ?? {
      brandId: fact.brandId,
      channelId: fact.channelId,
      revenue: 0,
      hasRevenue: false,
      goal: 0,
      hasGoal: false,
    };
    if (fact.metricId === "receita") {
      scope.revenue += fact.value;
      scope.hasRevenue = true;
    } else {
      scope.goal += fact.value;
      scope.hasGoal = true;
    }
    scopes.set(key, scope);
  }
  const matched = [...scopes.values()].filter((s) => s.hasRevenue && s.hasGoal && s.goal > 0);
  const revenueWithoutGoal = [...scopes.values()].filter(
    (s) => s.hasRevenue && !(s.hasGoal && s.goal > 0),
  ).length;
  const goalWithoutRevenue = [...scopes.values()].filter(
    (s) => s.hasGoal && s.goal > 0 && !s.hasRevenue,
  ).length;
  if (!matched.length) {
    return {
      text: `Meta de receita sem dado em ${sourceLabel}: nenhum escopo tem receita confirmada atribuída e meta_receita maior que zero ao mesmo tempo, então o Sinal não calcula atingimento.`,
      bullets: [
        `Escopos com receita e sem meta válida: ${revenueWithoutGoal}`,
        `Escopos com meta e sem receita confirmada atribuída: ${goalWithoutRevenue}`,
      ],
      recommendation:
        "Importe meta_receita na mesma empresa, canal, subcanal e campanha da receita, com receita_real do CRM/e-commerce para conferir a receita.",
    };
  }
  const groups = new Map<
    string,
    { brandId: string; channelId: string; revenue: number; goal: number }
  >();
  for (const scope of matched) {
    const key = `${scope.brandId}:${scope.channelId}`;
    const group = groups.get(key) ?? {
      brandId: scope.brandId,
      channelId: scope.channelId,
      revenue: 0,
      goal: 0,
    };
    group.revenue += scope.revenue;
    group.goal += scope.goal;
    groups.set(key, group);
  }
  const revenue = matched.reduce((sum, s) => sum + s.revenue, 0);
  const goal = matched.reduce((sum, s) => sum + s.goal, 0);
  const partial = revenueWithoutGoal + goalWithoutRevenue;
  return {
    text: `Meta de receita em ${sourceLabel}: ${formatValue((revenue / goal) * 100, "percent")} de atingimento (${formatValue(revenue, "currency")} de ${formatValue(goal, "currency")}), só sobre escopos com receita confirmada e meta no mesmo escopo.`,
    bullets: [...groups.values()]
      .sort((a, b) => a.revenue / a.goal - b.revenue / b.goal)
      .map(
        (g) =>
          `${groupLabel(g.brandId, g.channelId)}: ${formatValue((g.revenue / g.goal) * 100, "percent")} da meta (${formatValue(g.revenue, "currency")} de ${formatValue(g.goal, "currency")}) — ${healthFromGoal((g.revenue / g.goal) * 100).label}`,
      ),
    recommendation:
      dataset.mode === "sample"
        ? "Leitura de demonstração: não use para decidir meta ou verba real."
        : partial
          ? `Cobertura parcial: ${partial} escopo(s) ficaram fora por faltar meta válida ou receita confirmada; não compare empresas ou canais sem meta importada.`
          : "Confira a cobertura dos 9 pilares antes de transformar o atingimento em decisão de verba.",
  };
}

function leadsReply(dataset: GrowthDataset, sourceLabel: string): AssistantReply {
  const leads = totalsByBrandChannel(dataset.facts, "leads");
  if (!leads.length) {
    return {
      text: `Leads sem dado em ${sourceLabel}: nenhum registro de leads por empresa e canal foi encontrado, e ausência não vira zero.`,
      recommendation:
        "Importe leads (e mql, se quiser qualificação) por empresa, canal, subcanal e campanha.",
    };
  }
  const mql = new Map(
    totalsByBrandChannel(dataset.facts, "mql").map((g) => [`${g.brandId}:${g.channelId}`, g.value]),
  );
  const total = leads.reduce((sum, g) => sum + g.value, 0);
  return {
    text: `Leads em ${sourceLabel}: ${formatValue(total, "number", { compact: false })} no total, somados por empresa e canal do dataset atual.`,
    bullets: leads.map((g) => {
      const qualified = mql.get(`${g.brandId}:${g.channelId}`);
      const qualification =
        qualified === undefined
          ? "MQL sem dado neste recorte"
          : g.value > 0
            ? `MQL ${formatValue(qualified, "number", { compact: false })} (${formatValue((qualified / g.value) * 100, "percent")} dos leads)`
            : `MQL ${formatValue(qualified, "number", { compact: false })} (taxa sem dado: leads zero explícito)`;
      return `${groupLabel(g.brandId, g.channelId)}: ${formatValue(g.value, "number", { compact: false })} leads (${share(g.value, total)}) · ${qualification}`;
    }),
    recommendation:
      dataset.mode === "sample"
        ? "Leitura de demonstração: não use para decidir verba real."
        : "Para custo por lead, pergunte o CPL: ele só calcula onde investimento e leads estão no mesmo escopo.",
  };
}

function investmentReply(dataset: GrowthDataset, sourceLabel: string): AssistantReply {
  const investment = totalsByBrandChannel(dataset.facts, "investimento");
  if (!investment.length) {
    return {
      text: `Investimento sem dado em ${sourceLabel}: nenhum registro de investimento por empresa e canal foi encontrado, e ausência não vira zero.`,
      recommendation:
        "Importe investimento por empresa, canal, subcanal e campanha para o Sinal ler verba sem achismo.",
    };
  }
  const total = investment.reduce((sum, g) => sum + g.value, 0);
  return {
    text: `Investimento em ${sourceLabel}: ${formatValue(total, "currency")} no total, somado por empresa e canal do dataset atual.`,
    bullets: investment.map(
      (g) =>
        `${groupLabel(g.brandId, g.channelId)}: ${formatValue(g.value, "currency")} (${share(g.value, total)})`,
    ),
    recommendation:
      dataset.mode === "sample"
        ? "Leitura de demonstração: não use para realocar verba real."
        : "Antes de realocar, confira ROAS, CAC e CPL, que só calculam sobre escopos com numerador e denominador.",
  };
}

function forecastReply(dataset: GrowthDataset, sourceLabel: string, q: string): AssistantReply {
  const metricId = q.includes("lead")
    ? "leads"
    : q.includes("invest") || q.includes("verba")
      ? "investimento"
      : "receita";
  const format = metricId === "leads" ? "number" : "currency";
  const forecast = datasetForecast(dataset, metricId);
  const actions = bestActions(dataset).slice(0, 3);
  if (!forecast)
    return {
      text: `Previsão sem dado suficiente em ${sourceLabel}: preciso de pelo menos 7 dias com registro de ${metricId}; ausência não vira zero e o Sinal não inventa futuro.`,
      recommendation:
        "Importe série diária real ou conecte a fonte oficial para liberar previsão, probabilidade e cenários.",
    };
  return {
    text: `Data storytelling para C-Level em ${sourceLabel}: ${forecast.story} Cenário base dos próximos 30 dias: ${formatValue(forecast.scenario.base, format)}.`,
    bullets: [
      `Probabilidade de subir vs. janela recente: ${forecast.probabilityUp}% · confiança do modelo: ${forecast.confidence}%`,
      `Cenário pessimista: ${formatValue(forecast.scenario.pessimistic, format)}`,
      `Cenário base: ${formatValue(forecast.scenario.base, format)}`,
      `Cenário otimista: ${formatValue(forecast.scenario.optimistic, format)}`,
      ...actions.map(
        (a, i) =>
          `${i + 1}ª melhor ação observada: ${a.label}${a.roas !== null ? ` · ROAS ${formatValue(a.roas, "multiplier")}` : ""}${a.cpl !== null ? ` · CPL ${formatValue(a.cpl, "currency")}` : ""}`,
      ),
    ],
    recommendation:
      dataset.mode === "sample"
        ? `${forecast.recommendation} Leitura de demonstração: não use para decidir verba real.`
        : forecast.recommendation,
  };
}

/** Responde a partir do dataset atual; sem dataset, usa a demonstração identificada. */
export function answer(
  question: string,
  period: PeriodState,
  dataset?: GrowthDataset,
): AssistantReply {
  const q = norm(question);
  const p = periodLabel(period).toLowerCase();
  const sourceLabel =
    dataset?.mode === "import" ? "dados importados nesta sessão" : "dados de demonstração";
  if (
    dataset &&
    (q.includes("previs") ||
      q.includes("futuro") ||
      q.includes("probabilidade") ||
      q.includes("cenario") ||
      q.includes("melhor acao") ||
      q.includes("o que fazer") ||
      q.includes("storytelling") ||
      q.includes("machine learning") ||
      q.includes("aprend"))
  )
    return forecastReply(dataset, sourceLabel, q);
  if (
    dataset &&
    (q.includes("cobertura") ||
      q.includes("qualidade") ||
      q.includes("confiavel") ||
      q.includes("faltando") ||
      q.includes("sem dado"))
  ) {
    const pillars = pillarSummaries(dataset.facts);
    const weak = [...pillars].sort((a, b) => a.coveragePercent - b.coveragePercent).slice(0, 3);
    return {
      text: `Cobertura dos 9 pilares em ${sourceLabel}: ausência aparece como cobertura, não como zero.`,
      bullets: pillars.map(
        (x) =>
          `${x.name}: ${x.coveragePercent}% (${x.metricsWithData}/${x.metricsTotal} métricas, ${x.channelsCovered} canais)`,
      ),
      recommendation: `Antes de decidir verba, complete primeiro ${weak.map((x) => x.name).join(", ")}.`,
    };
  }
  if (
    dataset &&
    ((/\bmetas?\b/.test(q) && !q.includes("meta ads")) ||
      q.includes("saude") ||
      q.includes("risco") ||
      q.includes("critic") ||
      q.includes("atencao"))
  ) {
    return goalReply(dataset, sourceLabel);
  }
  if (dataset && q.includes("lead")) return leadsReply(dataset, sourceLabel);
  if (dataset && (q.includes("invest") || q.includes("verba") || q.includes("orcamento")))
    return investmentReply(dataset, sourceLabel);
  if (dataset && (q.includes("receita") || q.includes("conferencia") || q.includes("crm"))) {
    const r = revenueReconciliation(dataset);
    if (r.status === "sem-conferencia")
      return {
        text: `Receita sem conferência em ${sourceLabel}: sem receita_real do CRM/e-commerce, o Sinal não confirma receita nem ROAS desse escopo.`,
        recommendation: "Importe a receita_real por empresa e data para fechar a conferência.",
      };
    return {
      text: `Receita conferida em ${sourceLabel}: ${formatValue(r.confirmed ?? 0, "currency")} confirmados no CRM/e-commerce.`,
      bullets: [
        `Atribuída a canais: ${formatValue(r.attributed ?? 0, "currency")}`,
        `Não atribuída: ${formatValue(r.unattributed ?? 0, "currency")}`,
      ],
      recommendation:
        r.status === "com-nao-atribuido"
          ? "Investigue a receita não atribuída antes de realocar verba."
          : undefined,
    };
  }
  if (
    dataset &&
    (q.includes("roas") ||
      q.includes("retorno") ||
      q.includes("cac") ||
      q.includes("custo de aquisicao") ||
      q.includes("cpl"))
  ) {
    const id =
      q.includes("roas") || q.includes("retorno")
        ? "roas"
        : q.includes("cac") || q.includes("custo de aquisicao")
          ? "cac"
          : "cpl";
    const value = metricValue(dataset.facts, id);
    const label = id.toUpperCase();
    if (value === null)
      return {
        text: `${label} sem dado em ${sourceLabel}: falta numerador ou denominador no mesmo escopo, então o Sinal não calcula a razão.`,
        recommendation:
          "Complete investimento e resultado da mesma empresa, canal, subcanal e campanha.",
      };
    return {
      text: `${label} de ${formatValue(value, id === "roas" ? "multiplier" : "currency")} em ${sourceLabel}, calculado só sobre escopos com numerador e denominador.`,
      recommendation:
        dataset.mode === "sample"
          ? "Leitura de demonstração: não use para realocar verba real."
          : "Confira a cobertura dos pilares antes de transformar em decisão de verba.",
    };
  }
  if (dataset) {
    const reconciliation = revenueReconciliation(dataset);
    const investment = totalsByBrandChannel(dataset.facts, "investimento");
    const leads = totalsByBrandChannel(dataset.facts, "leads");
    const roas = metricValue(dataset.facts, "roas");
    return {
      text: `Resumo em ${sourceLabel}: o Sinal lê só o dataset atual, sem misturar demonstração com importação.`,
      bullets: [
        reconciliation.status === "sem-conferencia"
          ? "Receita: sem conferência (sem receita_real do CRM/e-commerce)"
          : `Receita conferida: ${formatValue(reconciliation.confirmed ?? 0, "currency")}`,
        investment.length
          ? `Investimento: ${formatValue(
              investment.reduce((sum, g) => sum + g.value, 0),
              "currency",
            )}`
          : "Investimento: sem dado",
        leads.length
          ? `Leads: ${formatValue(
              leads.reduce((sum, g) => sum + g.value, 0),
              "number",
              { compact: false },
            )}`
          : "Leads: sem dado",
        roas === null
          ? "ROAS: sem dado (falta numerador ou denominador no mesmo escopo)"
          : `ROAS: ${formatValue(roas, "multiplier")} (só escopos com numerador e denominador)`,
      ],
      recommendation:
        "Pergunte sobre meta de receita, leads ou investimento por empresa e canal para aprofundar.",
    };
  }

  const { items, totals, change } = getHoldingSummary(period);
  const by = <K extends keyof (typeof items)[number]>(k: K, asc = false) =>
    [...items].sort((a, b) => (asc ? 1 : -1) * ((a[k] as number) - (b[k] as number)));

  if (q.includes("roas") || q.includes("retorno")) {
    const r = by("roas");
    return {
      text: `Dados de demonstração, período (${p}): o ROAS global da holding é ${formatValue(totals.roas, "multiplier")} (${formatDelta(change.roas)} vs. período anterior).`,
      bullets: r.map(
        (s, i) =>
          `${i + 1}º ${s.brand.name}: ${formatValue(s.roas, "multiplier")} — investimento de ${formatValue(s.investment, "currency")}`,
      ),
      recommendation: "Leitura de demonstração: não use para realocar verba real.",
    };
  }
  if (q.includes("cac") || q.includes("custo de aquisicao")) {
    const r = by("cac", true);
    return {
      text: `Dados de demonstração: o CAC médio ponderado do grupo está em ${formatValue(totals.cac, "currency")} (${formatDelta(change.cac)}).`,
      bullets: r.map(
        (s) => `${s.brand.name}: ${formatValue(s.cac, "currency")} (${formatDelta(s.change.cac)})`,
      ),
      recommendation: "Leitura de demonstração: não use para decidir verba real.",
    };
  }
  if (
    q.includes("meta") ||
    q.includes("saude") ||
    q.includes("risco") ||
    q.includes("critic") ||
    q.includes("atencao")
  ) {
    const r = by("goalPct", true);
    const risk = r.filter((s) => s.health.tone !== "success");
    return {
      text: risk.length
        ? `Dados de demonstração: ${risk.length} de ${items.length} empresas estão abaixo da meta no período (${p}).`
        : `Dados de demonstração: todas as empresas estão dentro da meta no período (${p}).`,
      bullets: r.map(
        (s) => `${s.brand.name}: ${formatValue(s.goalPct, "percent")} da meta — ${s.health.label}`,
      ),
      recommendation:
        "Leitura de demonstração: importe meta_receita e receita conferida para ler a meta real.",
    };
  }
  if (q.includes("lead")) {
    const r = by("qualifiedLeads");
    return {
      text: `Dados de demonstração: a holding gerou ${formatValue(totals.qualifiedLeads, "number", { compact: false })} leads qualificados (${formatDelta(change.leads)}).`,
      bullets: r.map(
        (s) =>
          `${s.brand.name}: ${formatValue(s.qualifiedLeads, "number", { compact: false })} leads qualificados de ${formatValue(s.leads, "number", { compact: false })} totais`,
      ),
      recommendation:
        "Leitura de demonstração: importe leads por empresa e canal para ler o dado real.",
    };
  }
  if (q.includes("invest") || q.includes("verba") || q.includes("orcamento")) {
    const r = by("investment");
    return {
      text: `Dados de demonstração: o investimento total em marketing foi de ${formatValue(totals.investment, "currency")} (${formatDelta(change.investment)}).`,
      bullets: r.map(
        (s) =>
          `${s.brand.name}: ${formatValue(s.investment, "currency")} — ${share(s.investment, totals.investment)}`,
      ),
      recommendation:
        "Leitura de demonstração: importe investimento por empresa e canal para ler o dado real.",
    };
  }
  const r = by("revenue");
  return {
    text: `Dados de demonstração, resumo do período (${p}): receita consolidada de ${formatValue(totals.revenue, "currency")} (${formatDelta(change.revenue)}), com ROAS de ${formatValue(totals.roas, "multiplier")} e CAC médio de ${formatValue(totals.cac, "currency")}.`,
    bullets: r.map(
      (s) =>
        `${s.brand.name}: ${formatValue(s.revenue, "currency")} de receita · ${formatValue(s.goalPct, "percent")} da meta · ${s.health.label}`,
    ),
    recommendation:
      "Pergunte sobre ROAS, CAC, metas, leads ou investimento para aprofundar a análise.",
  };
}
