import { describe, expect, it } from 'vitest';
import { answer } from '@/lib/bi/assistant';
import { parseUniversalCsv, type Fact, type GrowthDataset } from '@/lib/bi/growth-data';
import { CHANNELS } from '@/lib/bi/growth-taxonomy';
const period = { key: '30d' } as const;
const fact = (metricId: string, value: number, overrides: Partial<Fact> = {}): Fact => ({ date:'2026-12-15', brandId:'empresa-a', channelId:'paga', subchannelId:'s1', platform:'Google Ads', nature:'pago' as const, campaign:'Teste', metricId, value, source:'Importação', version:'import-v1', ...overrides });
const imported = (facts: Fact[]): GrowthDataset => ({ facts, revenue:[], mode:'import', version:'import-v1' });
describe('assistente conectado aos dados do Sinal', () => {
  it('mostra cobertura sem transformar ausência em zero', () => {
    const dataset: GrowthDataset = { facts:[fact('investimento',100)], revenue:[], mode:'import', version:'import-v1' };
    const reply = answer('Qual é a cobertura dos pilares?', period, dataset);
    expect(reply.text).toContain('dados importados');
    expect(reply.bullets?.join(' ')).toContain('0%');
    expect(reply.recommendation).toContain('Antes de decidir verba');
  });
  it('não calcula ROAS sem receita conferida no mesmo escopo', () => {
    const dataset: GrowthDataset = { facts:[fact('investimento',100)], revenue:[], mode:'import', version:'import-v1' };
    expect(answer('Qual o ROAS?', period, dataset).text).toContain('sem dado');
  });
  it('identifica demonstração e não recomenda verba real', () => {
    const dataset: GrowthDataset = { facts:[fact('investimento',100), fact('receita',300)], revenue:[{date:'2026-12-15',brandId:'empresa-a',value:300,source:'CRM de demonstração'}], mode:'sample', version:'demo-v1' };
    const reply = answer('Qual o ROAS?', period, dataset);
    expect(reply.text).toContain('dados de demonstração');
    expect(reply.recommendation).toContain('não use para realocar verba real');
  });
  it('lê leads importados por empresa e canal, com MQL ausente como sem dado', () => {
    const dataset = imported([
      fact('leads', 10), fact('mql', 4),
      fact('leads', 30, { brandId:'empresa-b', channelId:'seo', platform:'Site institucional', nature:'próprio' }),
    ]);
    const reply = answer('Como está a geração de leads por empresa e canal?', period, dataset);
    expect(reply.text).toContain('dados importados');
    expect(reply.text).toContain('40 no total');
    expect(reply.bullets?.[0]).toContain('Empresa B · SEO e Conteúdo: 30 leads');
    expect(reply.bullets?.[0]).toContain('MQL sem dado neste recorte');
    expect(reply.bullets?.join(' ')).toContain('Empresa A · Mídia Paga: 10 leads');
    expect(reply.bullets?.join(' ')).toContain('MQL 4 (40,0% dos leads)');
  });
  it('leads ausentes são sem dado, não zero', () => {
    const reply = answer('Quantos leads?', period, imported([fact('investimento', 100)]));
    expect(reply.text).toContain('Leads sem dado');
    expect(reply.text).toContain('ausência não vira zero');
  });
  it('lê investimento importado por empresa e canal e respeita zero explícito', () => {
    const dataset = imported([
      fact('investimento', 300),
      fact('investimento', 100, { brandId:'empresa-b', channelId:'seo', platform:'Site institucional', nature:'próprio' }),
    ]);
    const reply = answer('Qual o investimento por empresa e canal?', period, dataset);
    expect(reply.text).toContain('dados importados');
    expect(reply.bullets?.[0]).toContain('Empresa A · Mídia Paga');
    expect(reply.bullets?.[0]).toContain('75,0% do total');
    const zero = answer('Qual o investimento?', period, imported([fact('investimento', 0)]));
    expect(zero.text).not.toContain('sem dado');
    expect(zero.bullets?.join(' ')).toContain('participação sem dado');
  });
  it('investimento ausente é sem dado, não zero', () => {
    expect(answer('Qual a verba?', period, imported([fact('leads', 10)])).text).toContain('Investimento sem dado');
  });
  it('meta só calcula sobre escopo com receita e meta_receita juntos', () => {
    const dataset = imported([
      fact('receita', 80), fact('meta_receita', 100),
      fact('receita', 1000, { campaign:'Sem meta' }),
      fact('meta_receita', 500, { brandId:'empresa-b', channelId:'seo', platform:'Site institucional', nature:'próprio', campaign:'Só meta' }),
    ]);
    const reply = answer('Como está a meta de receita?', period, dataset);
    expect(reply.text).toContain('80,0% de atingimento');
    expect(reply.bullets?.join(' ')).toContain('Empresa A · Mídia Paga: 80,0% da meta');
    expect(reply.recommendation).toContain('Cobertura parcial');
  });
  it('meta sem meta_receita importada é sem dado', () => {
    const reply = answer('Quais empresas estão abaixo da meta?', period, imported([fact('receita', 80)]));
    expect(reply.text).toContain('Meta de receita sem dado');
    expect(reply.recommendation).toContain('meta_receita');
  });
  it('meta_receita entra pela importação universal e alimenta o assistente', () => {
    const csv = [
      'data,empresa,canal,subcanal,natureza,campanha,métrica,valor',
      '2026-12-15,empresa-a,paga,s1,pago,Teste,receita,80',
      '2026-12-15,empresa-a,paga,s1,pago,Teste,meta_receita,100',
      '2026-12-15,empresa-a,revops,crm,próprio,Receita total CRM,receita_real,80',
    ].join('\n');
    const { dataset, errors } = parseUniversalCsv(csv, CHANNELS);
    expect(errors).toEqual([]);
    expect(dataset).not.toBeNull();
    expect(answer('Como está a meta?', period, dataset!).text).toContain('80,0% de atingimento');
  });
  it('resumo importado não mistura demonstração', () => {
    const reply = answer('Resuma os resultados', period, imported([fact('investimento', 100), fact('leads', 10)]));
    expect(reply.text).toContain('dados importados');
    expect(reply.bullets?.join(' ')).toContain('Receita: sem conferência');
    expect(reply.bullets?.join(' ')).toContain('Leads: 10');
    expect(reply.bullets?.join(' ')).toContain('ROAS: sem dado');
  });
  it('leads de demonstração continuam identificados', () => {
    const dataset: GrowthDataset = { facts:[fact('leads', 10)], revenue:[], mode:'sample', version:'demo-v1' };
    const reply = answer('Quantos leads?', period, dataset);
    expect(reply.text).toContain('dados de demonstração');
    expect(reply.recommendation).toContain('demonstração');
  });
});
