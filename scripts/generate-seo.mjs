// Gera as páginas públicas de SEO do Sinal: artigos, índice e sitemap.
// Conteúdo original, sem dado, cliente ou resultado inventado.
// Exemplo numérico é sempre rotulado como ilustrativo.
// Rodar: node scripts/generate-seo.mjs  (também roda no build)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://sinal-tawny.vercel.app";
const DATE = "2026-12-30";
const DATE_BR = "30/12/2026";

const articles = [
  {
    slug: "o-que-e-cac-e-como-calcular",
    title: "O que é CAC e como calcular sem se enganar",
    description:
      "CAC é o custo de aquisição de cliente. Veja a fórmula, o que entra na conta, o erro mais comum e quando o CAC não pode ser calculado.",
    keyword: "CAC custo de aquisição de cliente",
    intro:
      "CAC significa custo de aquisição de cliente: quanto a empresa gasta, em média, para conquistar um cliente novo. É um dos números mais usados para decidir verba de marketing, e também um dos mais calculados errado.",
    sections: [
      ["A fórmula", [
        "CAC = investimento total de aquisição no período ÷ clientes novos conquistados no mesmo período.",
        "Exemplo ilustrativo: se a empresa investiu R$ 10.000 em mídia e ferramentas de aquisição em um mês e conquistou 50 clientes novos nesse mesmo mês, o CAC é R$ 200 por cliente. O exemplo serve só para mostrar a conta, não é resultado de nenhuma empresa.",
      ]],
      ["O que entra no investimento", [
        "Mídia paga, ferramentas usadas para captar, comissões de venda ligadas à aquisição e, em contas mais completas, o custo da equipe de marketing e vendas dedicado a conquistar cliente novo. O importante é definir a regra uma vez e manter a mesma regra todo mês, senão a comparação entre períodos perde o sentido.",
        "Custo de manter cliente atual não é CAC. Retenção tem conta própria, e misturar as duas esconde onde o dinheiro está indo.",
      ]],
      ["O erro mais comum: escopo diferente", [
        "Dividir o investimento de todos os canais pelos clientes de um canal só, ou o investimento de um mês pelos clientes de outro, gera um CAC bonito e falso. Numerador e denominador precisam estar no mesmo escopo: mesma empresa, mesmo canal ou conjunto de canais, mesmo período.",
        "Quando falta um dos lados da conta, o certo é mostrar Sem dado, nunca zero. CAC zero só existe quando o investimento foi zero de verdade e houve cliente novo, e mesmo assim vale conferir se não faltou registrar custo.",
      ]],
      ["Como usar o CAC na decisão", [
        "Compare o CAC com quanto o cliente vale ao longo do tempo. Se conquistar custa mais do que o cliente devolve, crescer acelera o prejuízo. Se custa bem menos, há espaço para investir mais no canal que traz cliente nesse custo, testando aos poucos e medindo de novo.",
        "Acompanhe o CAC por canal. A média da empresa pode esconder um canal barato sustentando um canal caro.",
      ]],
    ],
    related: ["como-calcular-roas-e-cpl", "cobertura-de-dados-de-marketing", "relatorio-de-growth-para-decidir-verba"],
  },
  {
    slug: "como-calcular-roas-e-cpl",
    title: "Como calcular ROAS e CPL, e a diferença entre eles",
    description:
      "ROAS mede retorno sobre investimento em mídia e CPL mede custo por lead. Fórmulas, exemplos ilustrativos e quando cada um ajuda a decidir verba.",
    keyword: "como calcular ROAS e CPL",
    intro:
      "ROAS e CPL aparecem em quase todo relatório de mídia paga, mas medem coisas diferentes. Confundir os dois leva a cortar canal bom e manter canal caro.",
    sections: [
      ["CPL: custo por lead", [
        "CPL = investimento no período ÷ leads gerados no mesmo período e escopo.",
        "Exemplo ilustrativo: R$ 3.000 investidos e 150 leads gerados dão CPL de R$ 20. Lead aqui é contato que demonstrou interesse, como formulário preenchido ou conversa iniciada, conforme a definição que a empresa adotar e mantiver.",
        "CPL baixo não é automaticamente bom. Lead barato que nunca vira cliente sai caro no fim. Por isso o CPL precisa andar junto com a taxa de conversão de lead para cliente.",
      ]],
      ["ROAS: retorno sobre o investimento em mídia", [
        "ROAS = receita atribuída ao investimento ÷ investimento em mídia. O resultado é um múltiplo: ROAS 4 significa R$ 4 de receita para cada R$ 1 de mídia, no período e escopo medidos.",
        "Exemplo ilustrativo: R$ 5.000 de mídia gerando R$ 20.000 de receita atribuída dão ROAS 4. Receita precisa ser receita de verdade, conferida na venda, não clique nem intenção. Sem receita conferida, o ROAS fica Sem dado, não zero.",
      ]],
      ["Qual usar em cada decisão", [
        "Use CPL para comparar canais de captação e ajustar campanha, criativo e público. Use ROAS para decidir se o investimento em mídia se paga e onde colocar o próximo real. E use o CAC, custo por cliente, para a decisão final de crescimento, porque é ele que conversa com a margem.",
        "Os três só valem com numerador e denominador no mesmo escopo. Receita de um canal dividida pelo investimento de todos os canais infla o ROAS e engana a decisão.",
      ]],
    ],
    related: ["o-que-e-cac-e-como-calcular", "atribuicao-ultimo-clique-nao-direto", "cobertura-de-dados-de-marketing"],
  },
  {
    slug: "cobertura-de-dados-de-marketing",
    title: "Cobertura de dados: por que Sem dado não é zero",
    description:
      "Relatório de marketing que mostra zero onde falta dado engana a decisão de verba. Entenda cobertura, ausência de dado e como ler um painel honesto.",
    keyword: "cobertura de dados de marketing",
    intro:
      "Um painel pode estar cheio de números e ainda assim esconder o principal: o que ele não sabe. Cobertura de dados é a medida de quanto do que deveria ser medido está de fato medido.",
    sections: [
      ["Zero e ausência são coisas diferentes", [
        "Zero é uma informação: o canal rodou, foi medido e o resultado foi zero. Ausência é outra informação: ninguém mediu, a conta não está conectada ou o dado não chegou. Mostrar zero onde há ausência faz a empresa cortar canal que talvez nem tenha sido ligado, ou comemorar custo zero que é só falta de registro.",
        "A regra simples: sem conta conectada e sem dado real, o painel mostra Sem dado. Número só aparece quando há fonte.",
      ]],
      ["Como ler a cobertura", [
        "Cobertura pode ser lida por canal, por empresa e por período. Se três de dez canais estão conectados, a leitura consolidada cobre só esses três, e o relatório precisa dizer isso na tela, com fonte e hora da última leitura.",
        "Antes de decidir verba pelo total, pergunte: quais contas faltam conectar nesta empresa? Um total sem essa lista parece completo sem ser.",
      ]],
      ["O que fazer com a lacuna", [
        "Conecte primeiro as contas gratuitas e oficiais: Analytics, Search Console, YouTube, Instagram, Facebook, anúncios e o CRM por webhook. Cada conexão oficial troca achismo por leitura com fonte.",
        "Enquanto a lacuna existir, decida só sobre o escopo coberto e registre a decisão como parcial. Experimento com critério de sucesso e de pausa ajuda a não transformar lacuna em aposta.",
      ]],
    ],
    related: ["google-analytics-4-e-search-console", "relatorio-de-growth-para-decidir-verba", "o-que-e-cac-e-como-calcular"],
  },
  {
    slug: "google-analytics-4-e-search-console",
    title: "Google Analytics 4 e Search Console: o que cada um mostra",
    description:
      "GA4 mostra o que acontece no site e o Search Console mostra como o site aparece na busca do Google. Como usar os dois juntos, de graça.",
    keyword: "Google Analytics 4 e Search Console",
    intro:
      "Analytics 4 e Search Console são gratuitos, oficiais do Google e se completam. Um olha para dentro do site, o outro olha para a busca. Usar só um deixa metade da história de fora.",
    sections: [
      ["Search Console: a busca", [
        "O Search Console mostra por quais termos o site aparece no Google, quantas vezes apareceu, quantos cliques recebeu e em que posição média. É a fonte oficial para saber se o SEO está trazendo visita e quais páginas e termos merecem atenção.",
        "Ele também avisa problemas de indexação, como página fora do índice ou erro de sitemap, que nenhum outro relatório mostra com a mesma autoridade.",
      ]],
      ["Analytics 4: o comportamento no site", [
        "O GA4 mostra sessões, origem do tráfego, páginas mais vistas e eventos de conversão, como clique em botão, envio de formulário ou compra, quando configurados. É onde a visita vira comportamento mensurável.",
        "Sem evento de conversão configurado, o GA4 mostra visita, não resultado. Configurar a conversão principal é o passo que transforma relatório de audiência em relatório de negócio.",
      ]],
      ["Os dois juntos", [
        "Termo que traz clique no Search Console e converte no GA4 é termo que merece mais conteúdo e melhor página. Termo com muita impressão e pouco clique pede título e descrição melhores. Página que recebe visita e não converte pede ajuste de oferta, velocidade ou clareza.",
        "Conectar os dois em um único login oficial, com leitura frequente e fonte e hora visíveis, mantém essa leitura sempre à mão sem planilha manual. É esse o caminho que o Sinal segue nas conexões gratuitas do Google, junto com YouTube e, quando o token de desenvolvedor é aprovado, Google Ads.",
      ]],
    ],
    related: ["cobertura-de-dados-de-marketing", "relatorio-de-growth-para-decidir-verba", "como-calcular-roas-e-cpl"],
  },
  {
    slug: "relatorio-de-growth-para-decidir-verba",
    title: "Relatório de Growth que serve para decidir verba",
    description:
      "O que um relatório de Growth precisa mostrar para decidir onde colocar o próximo real: cobertura, CAC, ROAS, CPL, experimento e próximo passo.",
    keyword: "relatório de Growth decisão de verba",
    intro:
      "Relatório bom não é o que tem mais gráfico. É o que responde, em poucos minutos, onde colocar o próximo real e o que parar de fazer.",
    sections: [
      ["Comece pela cobertura", [
        "Antes de qualquer número, o relatório mostra o que está conectado, o que falta e a hora da última leitura de cada fonte. Decisão tomada sobre cobertura parcial precisa ser marcada como parcial.",
      ]],
      ["Os números de decisão", [
        "Investimento, leads, clientes e receita conferida por canal e por empresa. Sobre eles, CPL, CAC e ROAS, sempre com numerador e denominador no mesmo escopo, e Sem dado onde falta um dos lados.",
        "Receita sem conferência na venda fica fora do ROAS confirmado. Intenção, clique e lead não são receita.",
      ]],
      ["Experimento, não opinião", [
        "Cada mudança de verba vira um experimento com hipótese, métrica, critério de sucesso e critério de pausa definidos antes de rodar. Ao fim, a decisão registrada é escalar, manter ou cortar, com o aprendizado escrito.",
        "Isso troca a discussão de gosto por leitura de resultado, e cria histórico para a próxima decisão.",
      ]],
      ["Formato para quem decide", [
        "Quem decide verba muitas vezes lê no celular, entre reuniões. Resumo curto, legível, com cobertura visível e demonstração identificada quando houver, vale mais que planilha gigante. Exportar o recorte em imagem ou PDF para compartilhar no WhatsApp ajuda a decisão a andar.",
      ]],
    ],
    related: ["cobertura-de-dados-de-marketing", "o-que-e-cac-e-como-calcular", "atribuicao-ultimo-clique-nao-direto"],
  },
  {
    slug: "atribuicao-ultimo-clique-nao-direto",
    title: "Atribuição de marketing: o último clique não direto",
    description:
      "Atribuição decide qual canal recebe o crédito pela conversão. Entenda o modelo do último clique não direto, seus limites e como não se enganar.",
    keyword: "atribuição de marketing último clique",
    intro:
      "Quando um cliente compra, vários canais podem ter participado: busca, rede social, e-mail, acesso direto. Atribuição é a regra que decide quem recebe o crédito, e ela muda o CAC e o ROAS de cada canal.",
    sections: [
      ["O problema do acesso direto", [
        "Muita conversão aparece como direta só porque a origem se perdeu no caminho: aplicativo, link copiado, navegador que bloqueia rastreio. Creditar tudo ao direto esconde o canal que realmente trouxe a pessoa.",
      ]],
      ["Último clique não direto", [
        "Nesse modelo, o crédito vai para o último canal conhecido antes da conversão, ignorando o acesso direto final quando houve um canal anterior. É um padrão simples, explicável e comum em ferramentas de análise.",
        "Ele não é a verdade absoluta: canais de descoberta, que apresentam a marca no começo, recebem pouco crédito. Por isso vale olhar também a primeira visita e a jornada, antes de cortar canal de topo.",
      ]],
      ["Como não se enganar", [
        "Defina o modelo uma vez, documente e compare períodos com o mesmo modelo. Trocar de modelo no meio da comparação fabrica crescimento ou queda que não existiu.",
        "E mantenha a regra de escopo: receita atribuída a um canal só entra no ROAS daquele canal, com o investimento dele. Sem dado de origem, o honesto é mostrar a lacuna na cobertura, não distribuir crédito no chute.",
      ]],
    ],
    related: ["como-calcular-roas-e-cpl", "google-analytics-4-e-search-console", "cobertura-de-dados-de-marketing"],
  },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const bySlug = Object.fromEntries(articles.map((a) => [a.slug, a]));
const cta = (slug) =>
  `${BASE}/?utm_source=artigo&utm_medium=organico&utm_campaign=seo&utm_content=${slug}`;

const style = `body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#07182E;color:#F4F8FC;margin:0;padding:24px;line-height:1.65}main{max-width:760px;margin:auto}a{color:#7FE3B1}h1{font-size:32px;line-height:1.2;letter-spacing:-.02em}h2{font-size:22px;margin-top:32px}.brand{display:flex;align-items:center;gap:12px;text-decoration:none;color:#F4F8FC}.brand img{border-radius:11px}.brand span{display:grid;line-height:1.15}.brand strong{font-size:24px;letter-spacing:-.02em}.brand small{color:#7FE3B1;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.meta{color:#B9C9DA;font-size:14px}.cta{display:inline-block;background:#1D6FE0;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;margin:16px 0}.card{border:1px solid #1E3A57;border-radius:14px;padding:16px 20px;margin:14px 0}.card a{text-decoration:none}footer{margin-top:48px;color:#B9C9DA;font-size:14px;border-top:1px solid #1E3A57;padding-top:16px}nav.crumbs{font-size:14px;color:#B9C9DA}`;

function shell({ title, description, canonical, jsonld, body }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Sinal</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#07182E">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Sinal">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${BASE}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Logo do Sinal: barras de sinal ascendentes com linha de decisão e nó no pico">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${BASE}/og-image.png">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link rel="icon" href="../icon-192.png" type="image/png" sizes="192x192">
<link rel="alternate icon" href="../favicon.ico">
<link rel="apple-touch-icon" href="../apple-touch-icon.png" sizes="180x180">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<style>${style}</style>
</head>
<body>
<main>
<p><a class="brand" href="../" aria-label="Sinal, voltar ao início"><img src="../icon.svg" alt="" width="48" height="48"><span><strong>Sinal</strong><small>Growth Intelligence</small></span></a></p>
${body}
<footer>
<p>O Sinal é um produto da Micheleto Company em produção aberta, ainda sem lançamento comercial. Sem conta conectada, sem número: ausência de dado aparece como ausência, nunca como zero inventado.</p>
<p><a href="./">Todos os artigos</a> · <a href="../privacidade.html">Privacidade</a> · <a href="../termos.html">Termos</a></p>
</footer>
</main>
</body>
</html>
`;
}

mkdirSync(join(root, "public", "artigos"), { recursive: true });

for (const a of articles) {
  const canonical = `${BASE}/artigos/${a.slug}.html`;
  const jsonld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: a.title,
        description: a.description,
        inLanguage: "pt-BR",
        datePublished: DATE,
        dateModified: DATE,
        author: { "@type": "Organization", name: "Micheleto Company" },
        publisher: { "@type": "Organization", name: "Micheleto Company" },
        mainEntityOfPage: canonical,
        image: `${BASE}/og-image.png`,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Sinal", item: `${BASE}/` },
          { "@type": "ListItem", position: 2, name: "Artigos", item: `${BASE}/artigos/` },
          { "@type": "ListItem", position: 3, name: a.title, item: canonical },
        ],
      },
    ],
  };
  const sections = a.sections
    .map(([h, ps]) => `<h2>${esc(h)}</h2>\n${ps.map((p) => `<p>${esc(p)}</p>`).join("\n")}`)
    .join("\n");
  const related = a.related
    .map((s) => `<div class="card"><a href="${s}.html"><strong>${esc(bySlug[s].title)}</strong></a><p>${esc(bySlug[s].description)}</p></div>`)
    .join("\n");
  const body = `<nav class="crumbs" aria-label="Você está aqui"><a href="../">Sinal</a> › <a href="./">Artigos</a> › ${esc(a.title)}</nav>
<article>
<h1>${esc(a.title)}</h1>
<p class="meta">Publicado em ${DATE_BR} · Micheleto Company · Leitura de Growth sem dado inventado</p>
<p>${esc(a.intro)}</p>
${sections}
<p><a class="cta" href="${cta(a.slug)}">Conhecer o Sinal</a></p>
<h2>Continue lendo</h2>
${related}
</article>`;
  writeFileSync(join(root, "public", "artigos", `${a.slug}.html`),
    shell({ title: a.title, description: a.description, canonical, jsonld, body }));
}

const indexCanonical = `${BASE}/artigos/`;
const indexJsonld = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "Artigos de Growth do Sinal",
  inLanguage: "pt-BR",
  url: indexCanonical,
  hasPart: articles.map((a) => ({
    "@type": "Article",
    headline: a.title,
    url: `${BASE}/artigos/${a.slug}.html`,
  })),
};
const indexBody = `<nav class="crumbs" aria-label="Você está aqui"><a href="../">Sinal</a> › Artigos</nav>
<h1>Artigos de Growth, sem dado inventado</h1>
<p>Guias curtos e diretos sobre CAC, ROAS, CPL, cobertura de dados, Google Analytics, Search Console e decisão de verba. Exemplo numérico é sempre ilustrativo, nunca resultado de cliente.</p>
${articles.map((a) => `<div class="card"><a href="${a.slug}.html"><strong>${esc(a.title)}</strong></a><p>${esc(a.description)}</p></div>`).join("\n")}
<p><a class="cta" href="${cta("indice")}">Conhecer o Sinal</a></p>`;
writeFileSync(join(root, "public", "artigos", "index.html"),
  shell({
    title: "Artigos de Growth",
    description: "Guias de Growth do Sinal: CAC, ROAS, CPL, cobertura de dados, GA4, Search Console, atribuição e decisão de verba, sem dado inventado.",
    canonical: indexCanonical,
    jsonld: indexJsonld,
    body: indexBody,
  }));

const urls = [
  [`${BASE}/`, "1.0"],
  [`${BASE}/artigos/`, "0.9"],
  ...articles.map((a) => [`${BASE}/artigos/${a.slug}.html`, "0.8"]),
  [`${BASE}/privacidade.html`, "0.3"],
  [`${BASE}/termos.html`, "0.3"],
  [`${BASE}/exclusao-de-conta.html`, "0.3"],
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, p]) => `  <url><loc>${u}</loc><lastmod>${DATE}</lastmod><priority>${p}</priority></url>`).join("\n")}
</urlset>
`;
writeFileSync(join(root, "public", "sitemap.xml"), sitemap);
console.log(`SEO gerado: ${articles.length} artigos, índice e sitemap com ${urls.length} URLs.`);
