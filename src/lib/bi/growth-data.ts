import Papa from 'papaparse';
import { addDays, endOfDay, endOfMonth, endOfQuarter, endOfYear, format, startOfQuarter, startOfYear } from 'date-fns';
import { BRANDS, BRAND_IMPORT_ALIASES } from './brands';
import { getBrandSummary } from './holding';
import { type PeriodState } from './period';
import { CHANNELS, METRICS, NATURES, PILLARS, type Channel, type Metric, type Nature, type PillarId } from './growth-taxonomy';
import { canViewBrand, canViewGrowthChannel, hasFullAccess, type CorporateUser } from './auth';
export type Fact = { date: string; brandId: string; channelId: string; subchannelId: string; platform: string; nature: Nature; campaign: string; metricId: string; value: number; source: string; version: string };
export type RevenueEntry = { date: string; brandId: string; value: number; source: string };
export type GrowthDataset = { facts: Fact[]; revenue: RevenueEntry[]; mode: 'empty'|'sample'|'import'; version: string };
/**
 * Escopo da conta aplicado na origem: toda tela, relatório e assistente leem
 * só empresas/canais liberados, mesmo por URL direta. Receita do CRM não tem
 * canal, então conta restrita a canal não recebe o total da holding: fica
 * sem conferência no escopo dela, nunca vazando o número inteiro.
 */
export function scopeDatasetForUser(dataset: GrowthDataset, user: CorporateUser | null): GrowthDataset {
  if (!user || user.active === false) return { ...dataset, facts: [], revenue: [] };
  const fullChannels = hasFullAccess(user) || user.channels.includes('*');
  return {
    ...dataset,
    facts: dataset.facts.filter(f => canViewBrand(user, f.brandId) && (fullChannels || canViewGrowthChannel(user, f.channelId))),
    revenue: fullChannels ? dataset.revenue.filter(r => canViewBrand(user, r.brandId)) : [],
  };
}
export function periodRange(period: PeriodState, now = new Date()) {
  let from = now, to = now;
  switch (period.key) {
    case '7d': from = addDays(now,-6); break;
    case '30d': from = addDays(now,-29); break;
    case 'quarter': from = startOfQuarter(now); to = endOfQuarter(now); break;
    case 'year': from = startOfYear(now); to = endOfYear(now); break;
    case 'custom': from = period.range?.from ?? addDays(now,-29); to = period.range?.to ?? now; break;
  }
  return { from: format(from,'yyyy-MM-dd'), to: format(endOfDay(to),'yyyy-MM-dd') };
}
export function previousRange(range: { from: string; to: string }) {
  const start = new Date(`${range.from}T12:00:00`), end = new Date(`${range.to}T12:00:00`);
  const days = Math.round((end.getTime()-start.getTime()) / 86400000) + 1;
  return { from: format(addDays(start,-days),'yyyy-MM-dd'), to: format(addDays(start,-1),'yyyy-MM-dd') };
}
const validFacts = (facts: Fact[]) => facts.filter(f => Number.isFinite(f.value) && f.value >= 0);
const scopeKey = (f: Fact) => `${f.brandId}:${f.channelId}:${f.subchannelId}:${f.campaign.trim().toLowerCase()}`;
/**
 * Agregação confiável do Sinal:
 * - valores inválidos ou negativos nunca entram;
 * - razões só somam escopos (empresa, canal, subcanal e campanha) que têm
 *   numerador e denominador, para um canal sem denominador não inflar a taxa;
 * - estoque/única usa o snapshot mais recente por empresa, canal e subcanal,
 *   com desempate determinístico, nunca somando snapshots do mesmo dia.
 */
export function aggregateMetric(facts: Fact[], metric: Metric): number | null {
  const valid = validFacts(facts);
  if (metric.type === 'ratio') {
    const numerator = new Map<string,number>(), denominator = new Map<string,number>();
    for (const fact of valid) {
      if (fact.metricId === metric.numerator) numerator.set(scopeKey(fact), (numerator.get(scopeKey(fact)) ?? 0) + fact.value);
      if (fact.metricId === metric.denominator) denominator.set(scopeKey(fact), (denominator.get(scopeKey(fact)) ?? 0) + fact.value);
    }
    let num = 0, den = 0;
    for (const [scope, value] of denominator) {
      if (value > 0 && numerator.has(scope)) { den += value; num += numerator.get(scope) ?? 0; }
    }
    return den > 0 ? num / den * (metric.unit === 'percent' ? 100 : 1) : null;
  }
  const matching = valid.filter(f => f.metricId === metric.id);
  if (!matching.length) return null;
  if (metric.type === 'stock' || metric.type === 'unique') {
    const latest = new Map<string,Fact>();
    for (const fact of matching) {
      const key = `${fact.brandId}:${fact.channelId}:${fact.subchannelId}`;
      const old = latest.get(key);
      const wins = !old || fact.date > old.date ||
        (fact.date === old.date && `${fact.version}:${fact.source}` > `${old.version}:${old.source}`);
      if (wins) latest.set(key, fact);
    }
    return [...latest.values()].reduce((a,f) => a+f.value,0);
  }
  return matching.reduce((a,f) => a+f.value,0);
}
export type PillarSummary = { pillarId: PillarId; name: string; metricsTotal: number; metricsWithData: number; coveragePercent: number; records: number; channelsCovered: number };
/** Cobertura por pilar: ausência de dado aparece como cobertura, não como zero. */
export function pillarSummaries(facts: Fact[]): PillarSummary[] {
  const valid = validFacts(facts);
  return PILLARS.map(pillar => {
    const metrics = METRICS.filter(metric => metric.pillar === pillar.id);
    const ids = new Set(metrics.map(metric => metric.id));
    const scoped = valid.filter(fact => ids.has(fact.metricId));
    const metricsWithData = metrics.filter(metric => aggregateMetric(valid, metric) !== null).length;
    return {
      pillarId: pillar.id, name: pillar.name,
      metricsTotal: metrics.length, metricsWithData,
      coveragePercent: metrics.length ? Math.round(metricsWithData / metrics.length * 100) : 0,
      records: scoped.length,
      channelsCovered: new Set(scoped.map(fact => fact.channelId)).size,
    };
  });
}
export function metricValue(facts: Fact[], id: string) {
  const metric = METRICS.find(m => m.id === id);
  return metric ? aggregateMetric(facts,metric) : null;
}
/** Reconcile each company and day independently; never spend another company's revenue allowance. */
export function reconcileRevenue(dataset: GrowthDataset): GrowthDataset {
  const totals = new Map<string,number>();
  const attributed = new Map<string,number>();
  for (const r of dataset.revenue) {
    if (!Number.isFinite(r.value) || r.value < 0) continue;
    const key = `${r.brandId}:${r.date}`;
    totals.set(key, (totals.get(key) ?? 0) + r.value);
  }
  const raw = validFacts(dataset.facts).filter(f => !(f.metricId === 'receita' && f.channelId === 'nao-atribuido'));
  for (const f of raw) if(f.metricId === 'receita') attributed.set(`${f.brandId}:${f.date}`,(attributed.get(`${f.brandId}:${f.date}`) ?? 0)+f.value);
  const facts = raw.flatMap(f => {
    if(f.metricId !== 'receita') return [f];
    const key = `${f.brandId}:${f.date}`;
    // Sem receita_real do CRM/e-commerce para empresa e data, a receita
    // atribuída continua sem conferência: ela sai da métrica confirmada
    // em vez de virar zero, e o ROAS desse escopo fica sem dado.
    if (!totals.has(key)) return [];
    const reported = attributed.get(key) ?? 0, confirmed = totals.get(key) ?? 0;
    return [{...f,value: f.value * (reported > confirmed && reported > 0 ? confirmed / reported : 1)}];
  });
  for(const [key,real] of totals) {
    const index = key.indexOf(':');
    facts.push({ brandId:key.slice(0,index), date:key.slice(index+1), channelId:'nao-atribuido', subchannelId:'s4', platform:'Não atribuído', nature:'orgânico', campaign:'Reconciliação CRM', metricId:'receita', value:Math.max(0,real-(attributed.get(key) ?? 0)),source:'CRM / e-commerce',version:dataset.version });
  }
  return {...dataset,facts};
}

export type RevenueReconciliation = {
  confirmed: number | null;
  attributed: number | null;
  unattributed: number | null;
  ledgerEntries: number;
  status: 'sem-conferencia' | 'conferida' | 'com-nao-atribuido';
};

/** Resumo da conferência de receita para a tela não fingir precisão. */
export function revenueReconciliation(dataset: GrowthDataset): RevenueReconciliation {
  const ledger = dataset.revenue.filter(r => Number.isFinite(r.value) && r.value >= 0);
  if (!ledger.length) {
    return { confirmed: null, attributed: null, unattributed: null, ledgerEntries: 0, status: 'sem-conferencia' };
  }
  const confirmed = ledger.reduce((sum, r) => sum + r.value, 0);
  const revenueFacts = validFacts(dataset.facts).filter(f => f.metricId === 'receita');
  const unattributed = revenueFacts.filter(f => f.channelId === 'nao-atribuido').reduce((sum, f) => sum + f.value, 0);
  const attributed = revenueFacts.filter(f => f.channelId !== 'nao-atribuido').reduce((sum, f) => sum + f.value, 0);
  return {
    confirmed,
    attributed,
    unattributed,
    ledgerEntries: ledger.length,
    status: unattributed > 0.005 ? 'com-nao-atribuido' : 'conferida',
  };
}
export function emptyDataset(): GrowthDataset { return { facts: [], revenue: [], mode: 'empty', version: 'empty-v1' }; }
export function sampleDataset(period: PeriodState): GrowthDataset {
  const range = periodRange(period);
  const start = new Date(`${range.from}T12:00:00`), end = new Date(`${range.to}T12:00:00`);
  const days = Math.round((end.getTime()-start.getTime()) / 86400000)+1;
  const facts: Fact[] = [], revenue: RevenueEntry[] = [];
  const seeds = [['sociais','s2',0.05],['sociais','s1',0.09],['sociais','s3',0.04],['sociais','s4',0.03],['seo','s1',0.15],['seo','s7',0.04],['paga','s1',0.19],['paga','s6',0.18],['email','s1',0.06],['parcerias','s1',0.05],['eventos','s1',0.04],['produto','s1',0.03]] as const;
  for(const brand of BRANDS) {
    const summary = getBrandSummary(brand,period);
    for(let day = 0; day < days; day++) {
      const date = format(addDays(start,day),'yyyy-MM-dd');
      revenue.push({brandId:brand.id,date,value:summary.revenue/days,source:'CRM de demonstração'});
      seeds.forEach(([channelId,subchannelId,weight],i) => {
        const channel = CHANNELS.find(c => c.id === channelId), subchannel = channel?.subchannels.find(s => s.id === subchannelId);
        if(!channel || !subchannel) return;
        const base: Omit<Fact,'metricId'|'value'> = { date,brandId:brand.id,channelId,subchannelId,platform:subchannel.platform,nature:channel.nature,campaign:`${subchannel.platform} · ${format(start,'MMM yyyy')}`,source:'Demonstração',version:'demo-v1' };
        const leads = summary.leads*weight/days, impressions = leads*95;
        const values: Record<string,number> = { impressoes:impressions, alcance:impressions*days*0.65, cliques:leads*5.5, sessoes:leads*4.2, leads, mql:summary.qualifiedLeads*weight/days, sql:summary.qualifiedLeads*weight*0.45/days, clientes:summary.customers*weight/days, receita:summary.revenue*weight/days, receita_plataforma:summary.revenue*weight*(1.13+i*0.01)/days, meta_receita:summary.revenue/(summary.goalPct/100)*weight/days, investimento:summary.investment*weight/0.98/days, interacoes:impressions*0.035, seguidores:(24000+i*3200+day*12)*brand.scale, base_ativa:(8500+i*900+day*4)*brand.scale, elegiveis:80*brand.scale/days, retidos:68*brand.scale/days, indicacoes:leads*0.06, utm:leads*0.91 };
        for(const [metricId,value] of Object.entries(values)) {
          const metric = METRICS.find(m => m.id === metricId);
          if(metric && (channel.pillars.includes(metric.pillar) || metric.pillar === 'eficiencia' || metric.pillar === 'dados')) facts.push({...base,metricId,value});
        }
      });
    }
  }
  return reconcileRevenue({facts,revenue,mode:'sample',version:'demo-v1'});
}
const normalize = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export const IMPORT_COLUMNS = ['data','empresa','canal','subcanal','natureza','campanha','métrica','valor'];
function parseImportValue(raw: string): number {
  const cleaned = raw.trim().replace(/^R\$\s*/i, '').replace(/%$/, '').replace(/\s/g, '');
  if (!cleaned) return Number.NaN;
  return Number(cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned);
}
export function parseUniversalCsv(text: string, channels: Channel[], version = 'import-v1'): { dataset: GrowthDataset | null; errors: string[] } {
  const cleanText = text.replace(/^\uFEFF/, '');
  const firstLine = cleanText.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const result = Papa.parse<Record<string,string>>(cleanText,{header:true,delimiter,skipEmptyLines:'greedy',transformHeader:normalize});
  const errors = result.errors.map(e => `Linha ${(e.row ?? 0)+2}: ${e.message}`);
  for(const name of IMPORT_COLUMNS.map(normalize)) if(!result.meta.fields?.includes(name)) errors.push(`Coluna obrigatória: ${name}`);
  const facts: Fact[] = [], revenue: RevenueEntry[] = [], seen = new Set<string>();
  if(!result.data.length) errors.push('Arquivo sem registros.');
  result.data.forEach((row,i) => {
    const fail = (reason: string) => errors.push(`Linha ${i+2}: ${reason}`);
    const date = (row['data'] ?? '').trim(), brand = BRANDS.find(b => [b.id,b.name].some(s => normalize(s) === normalize(row['empresa'] ?? ''))) ?? BRANDS.find(b => b.id === BRAND_IMPORT_ALIASES[normalize(row['empresa'] ?? '')]);
    const channel = channels.find(c => [c.id,c.name].some(s => normalize(s) === normalize(row['canal'] ?? '')));
    const metric = METRICS.find(m => [m.id,m.name].some(s => normalize(s) === normalize(row['metrica'] ?? '')));
    const nature = NATURES.find(n => normalize(n) === normalize(row['natureza'] ?? ''));
    const rawValue = (row['valor'] ?? '').trim();
    const value = parseImportValue(rawValue);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0,10) !== date) fail('Data inválida; use AAAA-MM-DD.');
    if(!brand) fail('Empresa desconhecida.');
    if(!nature) fail('Natureza inválida.');
    if(!rawValue || !Number.isFinite(value) || value < 0) fail('Valor deve ser numérico e não negativo.');
    const isLedger = normalize(row['canal'] ?? '') === 'revops' && normalize(row['subcanal'] ?? '') === 'crm' && normalize(row['metrica'] ?? '') === 'receita_real';
    const campaign = (row['campanha'] ?? '').trim();
    if(!campaign) fail('Campanha obrigatória.');
    const key = [date,brand?.id,normalize(row['canal'] ?? ''),normalize(row['subcanal'] ?? ''),nature,normalize(campaign),normalize(row['metrica'] ?? '')].join('|');
    if(seen.has(key)) fail('Registro duplicado.');
    seen.add(key);
    if(isLedger) {
      if(brand) revenue.push({date,brandId:brand.id,value,source:'CRM importado'});
      return;
    }
    if(!channel) fail('Canal desconhecido.');
    const subchannel = channel?.subchannels.find(s => [s.id,s.name].some(n => normalize(n) === normalize(row['subcanal'] ?? '')));
    if(!subchannel) fail('Subcanal desconhecido.');
    if(!metric) fail('Métrica desconhecida.');
    if(metric?.type === 'ratio') fail('Importe o numerador e denominador, não a razão pronta.');
    if(metric && channel && !channel.pillars.includes(metric.pillar) && !['eficiencia','dados'].includes(metric.pillar)) fail('Pilar da métrica não aplicável ao canal.');
    if(brand && channel && subchannel && metric && nature) facts.push({date,brandId:brand.id,channelId:channel.id,subchannelId:subchannel.id,platform:subchannel.platform,nature,campaign,metricId:metric.id,value,source:(row['fonte'] ?? '').trim() || 'CSV importado',version});
  });
  if(errors.length) return {dataset:null,errors};
  return {dataset:reconcileRevenue({facts,revenue,mode:'import',version}),errors:[]};
}
export function exampleCsv(pillarId = 'receita') {
  const date = format(new Date(),'yyyy-MM-dd');
  const metricIds = METRICS.filter(m => m.pillar === pillarId && m.type !== 'ratio').map(m => m.id);
  const channel = CHANNELS.find(c => c.pillars.includes(pillarId as typeof c.pillars[number])) ?? CHANNELS[0];
  if(!channel) return '';
  return Papa.unparse({fields:IMPORT_COLUMNS,data:[...metricIds.map(id => [date,'sinal',channel.id,'s1',channel.nature,'Campanha exemplo',id,id === 'receita' ? 800 : 100]),[date,'sinal','revops','crm','próprio','Receita total CRM','receita_real',1000]]});
}
export type ReportFilters = {
  brandId?: string;
  channelId?: string;
  pillarId?: string;
  metricId?: string;
  query?: string;
};

/** Filtros do relatório exportável: o CSV sai exatamente do recorte conferido na tela. */
export function filterReportFacts(facts: Fact[], filters: ReportFilters): Fact[] {
  const query = normalize(filters.query ?? "");
  return validFacts(facts)
    .filter((fact) => {
      const metric = METRICS.find((item) => item.id === fact.metricId);
      if (filters.brandId && filters.brandId !== "todas" && fact.brandId !== filters.brandId)
        return false;
      if (
        filters.channelId &&
        filters.channelId !== "todos" &&
        fact.channelId !== filters.channelId
      )
        return false;
      if (filters.pillarId && filters.pillarId !== "todos" && metric?.pillar !== filters.pillarId)
        return false;
      if (filters.metricId && filters.metricId !== "todas" && fact.metricId !== filters.metricId)
        return false;
      if (query && !normalize(`${fact.campaign} ${fact.platform} ${fact.source}`).includes(query))
        return false;
      return true;
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.brandId.localeCompare(b.brandId) ||
        a.channelId.localeCompare(b.channelId) ||
        a.metricId.localeCompare(b.metricId) ||
        a.campaign.localeCompare(b.campaign),
    );
}

export function buildReportCsv(
  facts: Fact[],
  channels: Channel[],
  dataset: Pick<GrowthDataset, "mode" | "version">,
): string {
  const fields = [
    "data",
    "empresa",
    "empresa_id",
    "canal",
    "canal_id",
    "subcanal",
    "subcanal_id",
    "plataforma",
    "natureza",
    "campanha",
    "pilar",
    "métrica",
    "métrica_id",
    "valor",
    "fonte",
    "origem_dados",
    "versão_dados",
  ];
  const data = facts.map((fact) => {
    const brand = BRANDS.find((item) => item.id === fact.brandId);
    const channel = channels.find((item) => item.id === fact.channelId);
    const subchannel = channel?.subchannels.find((item) => item.id === fact.subchannelId);
    const metric = METRICS.find((item) => item.id === fact.metricId);
    const pillar = PILLARS.find((item) => item.id === metric?.pillar);
    return [
      fact.date,
      brand?.name ?? fact.brandId,
      fact.brandId,
      channel?.name ?? fact.channelId,
      fact.channelId,
      subchannel?.name ?? fact.subchannelId,
      fact.subchannelId,
      fact.platform,
      fact.nature,
      fact.campaign,
      pillar?.name ?? "",
      metric?.name ?? fact.metricId,
      fact.metricId,
      fact.value,
      fact.source,
      dataset.mode === "sample" ? "demonstração" : dataset.mode === "empty" ? "sem dado" : "importado nesta sessão",
      dataset.version,
    ];
  });
  // Anti-fórmula: campanha/fonte importada começando com = + - @ não vira
  // fórmula executável quando o relatório abre em planilha.
  const safeData = data.map((row) =>
    row.map((cell) =>
      typeof cell === "string" && /^\s*[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell,
    ),
  );
  return Papa.unparse({ fields, data: safeData });
}

export function downloadText(content: string, filename: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
