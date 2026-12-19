export const PILLARS = [
  { id: 'alcance', name: 'Alcance e marca' }, { id: 'aquisicao', name: 'Aquisição' },
  { id: 'conversao', name: 'Ativação e conversão' }, { id: 'receita', name: 'Receita' },
  { id: 'engajamento', name: 'Engajamento' }, { id: 'retencao', name: 'Retenção e fidelização' },
  { id: 'indicacao', name: 'Indicação e advocacia' }, { id: 'eficiencia', name: 'Eficiência e investimento' },
  { id: 'dados', name: 'Dados e atribuição' },
] as const;
export type PillarId = typeof PILLARS[number]['id'];
export const NATURES = ['próprio', 'orgânico', 'pago', 'ganho', 'parceiro'] as const;
export type Nature = typeof NATURES[number];
export type Subchannel = { id: string; name: string; platform: string };
export type Channel = { id: string; name: string; nature: Nature; pillars: PillarId[]; subchannels: Subchannel[] };
const sub = (names: string[]): Subchannel[] => names.map((name, i) => ({ id: `s${i + 1}`, name, platform: name.split(' — ')[0] ?? name }));
const channel = (id: string, name: string, nature: Nature, pillars: PillarId[], names: string[]): Channel => ({ id, name, nature, pillars, subchannels: sub(names) });
export const CHANNELS: Channel[] = [
  channel('sociais', 'Mídias Sociais', 'orgânico', ['alcance','aquisicao','engajamento','indicacao','retencao','receita'], [
    'Instagram — Feed, Reels, Stories, Lives, Direct e transmissão','Facebook — Página, Grupos, Reels e Lives','LinkedIn — Página, executivos, newsletter, Lives e Grupos','TikTok — Vídeos e Lives','X','Threads','Pinterest','Snapchat','Kwai','Reddit — Perfil e comunidades','Twitch','Bluesky e redes emergentes']),
  channel('seo', 'SEO e Conteúdo', 'próprio', ['alcance','aquisicao','conversao','engajamento','receita','indicacao'], [
    'Site institucional','Blog','Landing pages','SEO técnico e on-page','SEO off-page — Link building e digital PR','Google — Perfil da Empresa e Maps','YouTube — Canal, Shorts e Lives','Podcast próprio','Materiais ricos — E-books, whitepapers, templates e relatórios','Webinars gravados e cursos','Ferramentas e calculadoras gratuitas','Central de ajuda e base de conhecimento','ASO — Busca em lojas de aplicativos','SEO em marketplaces','Busca por IA — AEO e GEO']),
  channel('paga', 'Mídia Paga', 'pago', ['alcance','aquisicao','conversao','receita','eficiencia','engajamento','retencao'], [
    'Google Ads — Busca paga','Microsoft Advertising — Busca paga','Display e programática — Remarketing e native','YouTube — Ads','TV conectada e streaming','Instagram — Ads (Meta)','Facebook — Ads (Meta)','TikTok — Ads','LinkedIn — Ads','X — Ads','Pinterest — Ads','Snapchat — Ads','Kwai — Ads','Reddit — Ads','Shopping e comparadores','Mercado Livre — Ads','Amazon — Ads','Shopee — Ads','Retail media','Aplicativos e Apple Search Ads','Spotify e podcasts — Áudio pago','Mídia direta — Newsletters, publieditorial e portais','WhatsApp e Direct — Mensageria paga','Games e experiências imersivas']),
  channel('email', 'E-mail Marketing', 'próprio', ['aquisicao','conversao','engajamento','retencao','receita','eficiencia'], ['Newsletter','Campanhas promocionais','Nutrição e automação','Boas-vindas e onboarding','Carrinho e checkout abandonados','Pós-compra e recompra','Reativação','Transacional','E-mails de eventos','Pesquisa e NPS','Parcerias de e-mail — Co-registro e listas de terceiros']),
  channel('mensageria', 'Mensageria e Notificações', 'próprio', ['aquisicao','conversao','engajamento','retencao','receita','eficiencia'], ['WhatsApp — API, campanhas, automações, catálogo, Canais e Comunidades','SMS','RCS','Push web','Push de aplicativo','Mensagens in-app','Chatbots e DM automatizado — Instagram e Messenger','Telegram — Bots','Ligações automatizadas por voz']),
  channel('parcerias', 'Parcerias, Afiliados e Influência', 'parceiro', ['alcance','aquisicao','receita','indicacao','eficiencia'], ['Programa de afiliados','Influenciadores — Celebridades, macro, micro e nano','Criadores e UGC contratado','Embaixadores de marca','Co-marketing e conteúdos conjuntos','Cross-promo e troca de bases','Parcerias de canal e revendas','Integrações e ecossistema','Patrocínio de comunidades e criadores','Cupons e cashback','Parcerias B2B2C']),
  channel('comunidade', 'Comunidade, Indicação e Reputação', 'próprio', ['indicacao','engajamento','retencao','aquisicao','receita'], ['Comunidade própria — WhatsApp, Telegram, Discord, Slack, Circle e Facebook','Comunidades externas e fóruns','Programa de indicação','Programa de embaixadores','Conteúdo gerado por usuários','Avaliações — Google, Reclame Aqui, Trustpilot, G2, Capterra e apps','Depoimentos e estudos de caso','Clube de clientes e fidelidade']),
  channel('eventos', 'Eventos e Field Marketing', 'próprio', ['aquisicao','engajamento','conversao','receita','retencao','indicacao'], ['Webinars e lives','Workshops e treinamentos','Eventos próprios presenciais','Feiras e congressos','Patrocínio de eventos','Eventos de relacionamento','Lançamentos e ativações de marca','Roadshows','Eventos híbridos','Eventos de parceiros','Eventos de clientes']),
  channel('pr', 'Relações Públicas e Comunicação', 'ganho', ['alcance','indicacao','aquisicao','engajamento'], ['Assessoria de imprensa e mídia espontânea','Mídia setorial','Liderança de pensamento','Prêmios, rankings e certificações','Comunicação institucional e ESG','Gestão de crise e reputação','Relações com jornalistas e influenciadores','Comunicados','Relações institucionais e governamentais']),
  channel('endomarketing', 'Endomarketing e Employer Branding', 'próprio', ['engajamento','retencao','aquisicao','indicacao'], ['Comunicação interna — Intranet, murais e newsletters','Campanhas de cultura e engajamento','Eventos internos','Programas de reconhecimento','Treinamento e onboarding','Advocacia de colaboradores','Employer branding — Carreiras, vagas, Glassdoor e LinkedIn','Pesquisas de clima e eNPS','Indicação de talentos']),
  channel('produto', 'Produto, Site Transacional e Customer Marketing', 'próprio', ['conversao','engajamento','retencao','receita','indicacao'], ['Site transacional e checkout — CRO','Onboarding e ativação no produto','Teste grátis e freemium','Marketing in-app','Loops virais e convites','Aplicativo próprio','Customer education','Customer marketing — Cases, upsell e cross-sell','Fidelidade e gamificação','Páginas de preço e planos','Pesquisa e feedback — NPS e CSAT','Experimentação — Testes A/B']),
  channel('outbound', 'Vendas Ativas e ABM', 'próprio', ['aquisicao','conversao','receita','eficiencia'], ['Prospecção outbound — E-mail, ligação, LinkedIn e WhatsApp','ABM — Campanhas por conta','SDR, BDR e inside sales','Social selling','Vendas consultivas e de campo','Televendas','Demonstrações e provas de conceito','Cadências de follow-up']),
  channel('atendimento', 'Canais Diretos e Atendimento', 'próprio', ['aquisicao','conversao','receita','retencao','engajamento'], ['Telefone e call tracking','WhatsApp — Receptivo','Chat ao vivo e chatbots do site','Formulários e agendamentos','Lojas físicas, showrooms e unidades','Boca a boca e origem declarada','Atendimento e SAC','Social care']),
  channel('marketplaces', 'Marketplaces e Social Commerce', 'parceiro', ['receita','aquisicao','conversao','eficiencia','indicacao'], ['Marketplaces — Mercado Livre, Amazon, Shopee, Magalu e SEO','Instagram — Shopping','Facebook — Shops','TikTok — Shop','Live commerce','Comparadores e Google Merchant Center','Apps de delivery','Distribuidores, revendas e trade','Franquias e unidades','Venda direta e representantes']),
  channel('offline', 'Mídia Offline e Out-of-Home', 'pago', ['alcance','aquisicao','receita','eficiencia'], ['TV aberta e por assinatura','Rádio','Jornal e revista','OOH e DOOH','Cinema','Mala direta e impressos','Proximidade — Wi-Fi, beacons e QR','Patrocínios esportivos e culturais','Brindes e promoções','Trade marketing e PDV','Branded content e product placement','Ações de guerrilha']),
  channel('nao-atribuido', 'Direto, Dark Social e Não Atribuído', 'orgânico', ['aquisicao','receita','dados'], ['Tráfego direto','Compartilhamento privado — Dark social','Boca a boca sem origem identificada','Tráfego sem UTM']),
];
export type Metric = { id: string; name: string; pillar: PillarId; type: 'additive'|'ratio'|'stock'|'unique'; unit: 'number'|'currency'|'percent'|'multiplier'; better: 'higher'|'lower'; formula: string; source: string; numerator?: string; denominator?: string };
const m = (id: string, name: string, pillar: PillarId, type: Metric['type'], unit: Metric['unit'], formula: string, source: string, better: Metric['better'] = 'higher'): Metric => ({ id,name,pillar,type,unit,formula,source,better });
const ratio = (id: string, name: string, pillar: PillarId, unit: Metric['unit'], numerator: string, denominator: string, better: Metric['better'] = 'higher'): Metric => ({ ...m(id,name,pillar,'ratio',unit,`${numerator} ÷ ${denominator}${unit === 'percent' ? ' × 100' : ''}`,'Calculada',better),numerator,denominator });
export const METRICS: Metric[] = [
  m('impressoes','Impressões','alcance','additive','number','Soma de impressões','Plataforma'),
  m('alcance','Alcance somado, com sobreposição','alcance','unique','number','Último alcance por subcanal; soma com sobreposição','Plataforma'),
  m('cliques','Cliques','aquisicao','additive','number','Soma de cliques','Plataforma'),
  m('sessoes','Sessões','aquisicao','additive','number','Soma de sessões','Analytics'),
  m('leads','Leads','aquisicao','additive','number','Soma de leads','CRM'),
  m('mql','MQL','aquisicao','additive','number','Soma de leads qualificados','CRM'),
  m('sql','SQL','conversao','additive','number','Soma de SQL','CRM'),
  m('clientes','Clientes adquiridos','conversao','additive','number','Soma de novos clientes com origem exclusiva','CRM'),
  m('receita','Receita confirmada atribuída','receita','additive','currency','Receita com origem validada no CRM/e-commerce','CRM / e-commerce'),
  m('receita_plataforma','Receita reportada pela plataforma','receita','additive','currency','Receita declarada; não somar à receita confirmada','Plataforma'),
  m('meta_receita','Meta de receita','receita','additive','currency','Meta de receita do mesmo escopo da receita confirmada','Planejamento'),
  m('interacoes','Interações','engajamento','additive','number','Soma de interações','Plataforma'),
  m('seguidores','Seguidores','engajamento','stock','number','Último valor do período por subcanal','Plataforma'),
  m('base_ativa','Base ativa','retencao','stock','number','Último valor do período por subcanal','CRM'),
  m('retidos','Clientes retidos','retencao','additive','number','Clientes elegíveis retidos na coorte','CRM'),
  m('elegiveis','Clientes elegíveis','retencao','additive','number','Clientes da coorte de retenção','CRM'),
  m('indicacoes','Indicações','indicacao','additive','number','Soma de indicações','CRM'),
  m('investimento','Investimento','eficiencia','additive','currency','Soma de investimento','Plataforma / financeiro','lower'),
  m('utm','Leads com UTM','dados','additive','number','Leads com origem rastreada','CRM'),
  ratio('ctr','CTR','aquisicao','percent','cliques','impressoes'),
  ratio('cpl','CPL','eficiencia','currency','investimento','leads','lower'),
  ratio('cac','CAC','eficiencia','currency','investimento','clientes','lower'),
  ratio('roas','ROAS','eficiencia','multiplier','receita','investimento'),
  ratio('atingimento_meta','Atingimento da meta de receita','receita','percent','receita','meta_receita'),
  ratio('conversao','Conversão lead → cliente','conversao','percent','clientes','leads'),
  ratio('engajamento','Taxa de engajamento','engajamento','percent','interacoes','impressoes'),
  ratio('retencao','Retenção','retencao','percent','retidos','elegiveis'),
  ratio('cobertura','Cobertura de UTM','dados','percent','utm','leads'),
];
export const VIEWS = [{ id:'pilares', name:'Por pilar' },{ id:'canais', name:'Por canal' },{ id:'plataformas', name:'Por plataforma' },{ id:'mapa', name:'Mapa canal × pilar' },{ id:'catalogo', name:'Catálogo e métricas' },{ id:'importar', name:'Importação universal' },{ id:'relatorios', name:'Construtor de relatórios' },{ id:'experimentos', name:'Experimentos e decisões' }] as const;
export const ATTRIBUTION_MODELS = ['Último clique não direto','Primeiro toque','Linear'] as const;
export type AttributionModel = typeof ATTRIBUTION_MODELS[number];
export function channelFromMedium(medium: string): string {
  const groups: Record<string,string[]> = { paga:['cpc','ppc','search','paid_social','social_ads','display','programmatic','native','video','ctv'], seo:['organic','seo'], sociais:['social','organic_social'], email:['email'], mensageria:['sms','whatsapp','push','rcs','inapp'], parcerias:['affiliate','influencer','partner','cupom'], comunidade:['referral_program','community','review'], eventos:['event','webinar'], pr:['pr','press'], outbound:['outbound','abm'], offline:['qr','offline','ooh','tv','radio'], marketplaces:['marketplace','shop'] };
  return Object.entries(groups).find(([,values]) => values.includes(medium.trim().toLowerCase()))?.[0] ?? 'nao-atribuido';
}

export type CatalogIssue = { code: string; message: string };
/** Integridade do catálogo: o Sinal não agrega sobre uma taxonomia quebrada. */
export function validateCatalog(channels: Channel[] = CHANNELS, metrics: Metric[] = METRICS): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  const pillarIds = new Set<string>(PILLARS.map(p => p.id));
  const seenChannels = new Set<string>();
  for (const channel of channels) {
    if (seenChannels.has(channel.id)) issues.push({ code: 'canal-duplicado', message: `Canal duplicado: ${channel.id}` });
    seenChannels.add(channel.id);
    if (!channel.subchannels.length) issues.push({ code: 'canal-sem-subcanal', message: `Canal sem subcanais: ${channel.name}` });
    const seenSubs = new Set<string>();
    for (const subchannel of channel.subchannels) {
      if (seenSubs.has(subchannel.id)) issues.push({ code: 'subcanal-duplicado', message: `Subcanal duplicado em ${channel.name}: ${subchannel.id}` });
      seenSubs.add(subchannel.id);
      if (!subchannel.platform.trim()) issues.push({ code: 'subcanal-sem-plataforma', message: `Subcanal sem plataforma em ${channel.name}: ${subchannel.name}` });
    }
    for (const pillar of channel.pillars) if (!pillarIds.has(pillar)) issues.push({ code: 'pilar-desconhecido', message: `Pilar desconhecido em ${channel.name}: ${pillar}` });
    if (!channel.pillars.length) issues.push({ code: 'canal-sem-pilar', message: `Canal sem pilar aplicável: ${channel.name}` });
  }
  const byId = new Map(metrics.map(metric => [metric.id, metric]));
  if (byId.size !== metrics.length) issues.push({ code: 'metrica-duplicada', message: 'Há métricas com identificador duplicado.' });
  for (const metric of metrics) {
    if (!pillarIds.has(metric.pillar)) issues.push({ code: 'metrica-pilar-desconhecido', message: `Métrica ${metric.id} aponta para pilar desconhecido.` });
    if (metric.type === 'ratio') {
      for (const ref of [metric.numerator, metric.denominator]) {
        const target = ref ? byId.get(ref) : undefined;
        if (!target) issues.push({ code: 'razao-sem-referencia', message: `Razão ${metric.id} referencia métrica inexistente: ${ref ?? 'vazia'}` });
        else if (target.type === 'ratio') issues.push({ code: 'razao-de-razao', message: `Razão ${metric.id} não pode usar outra razão (${target.id}) como entrada.` });
      }
      if (metric.numerator === metric.denominator) issues.push({ code: 'razao-circular', message: `Razão ${metric.id} usa a mesma métrica dos dois lados.` });
    }
  }
  for (const pillar of PILLARS) {
    if (!metrics.some(metric => metric.pillar === pillar.id)) issues.push({ code: 'pilar-sem-metrica', message: `Pilar sem métricas: ${pillar.name}` });
    if (!channels.some(channel => channel.pillars.includes(pillar.id)) && !['eficiencia','dados'].includes(pillar.id)) {
      issues.push({ code: 'pilar-sem-canal', message: `Pilar sem canal aplicável: ${pillar.name}` });
    }
  }
  return issues;
}
