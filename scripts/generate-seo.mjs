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
  {
    slug: "o-que-e-ltv-e-relacao-com-cac",
    title: "O que é LTV e como ele conversa com o CAC",
    description:
      "LTV é quanto o cliente vale ao longo do tempo. Veja como calcular, a relação LTV/CAC e por que os dois números decidem se crescer compensa.",
    keyword: "o que é LTV relação LTV CAC",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "CAC diz quanto custa conquistar um cliente. LTV, do inglês lifetime value, diz quanto esse cliente devolve ao longo da relação. Decidir verba olhando só um dos dois é decidir pela metade.",
    sections: [
      ["A conta do LTV", [
        "Na forma simples: LTV = receita média por cliente no período × tempo médio de permanência, ajustado pela margem quando a decisão é de lucro, não só de receita.",
        "Exemplo ilustrativo: cliente que paga R$ 100 por mês e fica em média 10 meses devolve R$ 1.000 de receita. Se a margem é metade disso, o valor que realmente sustenta a aquisição é R$ 500. O exemplo é só para mostrar a conta, não é resultado de nenhuma empresa.",
      ]],
      ["A relação LTV/CAC", [
        "Dividir o LTV pelo CAC mostra quantas vezes o cliente paga o próprio custo de aquisição. Relação perto de 1 significa que conquistar o cliente consome quase tudo que ele devolve, antes de pagar o resto da operação.",
        "Não existe número mágico válido para todo negócio: margem, prazo de retorno e caixa mudam a leitura. O que não muda é a regra de escopo: LTV e CAC precisam falar do mesmo tipo de cliente, canal e período comparável.",
      ]],
      ["Onde a conta costuma mentir", [
        "Usar receita bruta como se fosse lucro, supor permanência longa sem histórico e misturar cliente novo com cliente antigo infla o LTV. Sem histórico suficiente, o honesto é mostrar o LTV como Sem dado ou como estimativa identificada, com a premissa escrita.",
        "Tempo também importa: LTV que volta em três anos não paga a mídia deste mês. Para decidir verba, acompanhe em quantos meses o CAC se paga, além da relação final.",
      ]],
    ],
    related: ["o-que-e-cac-e-como-calcular", "como-calcular-roas-e-cpl", "relatorio-de-growth-para-decidir-verba"],
  },
  {
    slug: "taxa-de-conversao-do-funil",
    title: "Taxa de conversão do funil: onde o cliente some",
    description:
      "Taxa de conversão mede quantos avançam em cada etapa do funil. Como calcular por etapa, achar o gargalo e não confundir volume com resultado.",
    keyword: "taxa de conversão funil de vendas",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Funil é o caminho entre conhecer a empresa e virar cliente: visita, lead, conversa, proposta, compra. A taxa de conversão de cada etapa mostra onde as pessoas somem, e é ali que o próximo real costuma render mais.",
    sections: [
      ["Como calcular por etapa", [
        "Taxa da etapa = quantos avançaram para a etapa seguinte ÷ quantos entraram na etapa, no mesmo período e escopo.",
        "Exemplo ilustrativo: 1.000 visitas que geram 100 leads dão 10% de conversão de visita para lead. Se desses 100 leads 10 viram cliente, a conversão de lead para cliente é 10%, e a conversão total, de visita a cliente, é 1%. Exemplo só para mostrar a conta.",
      ]],
      ["Achar o gargalo antes de comprar mais tráfego", [
        "Dobrar o investimento em mídia com um gargalo no meio do funil dobra também o desperdício. Antes de escalar verba, compare as taxas entre canais e períodos: etapa que cai muito em um canal específico aponta problema de página, oferta, velocidade ou qualidade do lead daquele canal.",
        "Lead barato com conversão baixa para cliente pode sair mais caro que lead caro que compra. É por isso que CPL, taxa de conversão e CAC precisam ser lidos juntos.",
      ]],
      ["Cuidados de leitura", [
        "Definição de lead precisa ser uma só: formulário, conversa iniciada ou cadastro são coisas diferentes. Trocar a definição no meio fabrica melhora ou piora que não existiu.",
        "Etapa sem medição aparece como Sem dado, nunca como 100% nem como zero. Funil com etapa invisível pede conexão da fonte, como o CRM por webhook, antes de qualquer conclusão sobre aquela etapa.",
      ]],
    ],
    related: ["como-calcular-roas-e-cpl", "o-que-e-cac-e-como-calcular", "cobertura-de-dados-de-marketing"],
  },
  {
    slug: "experimentos-de-growth-com-criterio",
    title: "Experimentos de Growth com critério de sucesso e de pausa",
    description:
      "Experimento de Growth bom nasce com hipótese, métrica, critério de sucesso e critério de pausa. Como testar sem transformar verba em aposta.",
    keyword: "experimentos de Growth teste A/B critério",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Growth não é testar tudo ao mesmo tempo. É transformar cada mudança de verba, canal ou página em um experimento com regra definida antes de rodar, para a decisão final ser leitura de resultado, não opinião.",
    sections: [
      ["Antes de rodar: quatro definições", [
        "Hipótese: o que você espera que aconteça e por quê. Métrica: o número que prova ou refuta, como CPL, CAC ou taxa de conversão. Critério de sucesso: o valor que autoriza escalar. Critério de pausa: o valor ou prazo que manda parar e preservar caixa.",
        "Exemplo ilustrativo: testar um canal novo por 30 dias com teto de investimento definido, sucesso se o CPL ficar abaixo do CPL atual do canal principal e pausa se gastar o teto sem gerar lead qualificado. Os valores são de cada empresa, o exemplo só mostra a estrutura.",
      ]],
      ["Durante: uma variável por vez", [
        "Mudar canal, criativo, público e página ao mesmo tempo impede saber o que causou o resultado. Quando não der para isolar, registre o que mudou junto, para a leitura não fingir precisão que não tem.",
        "Acompanhe cobertura durante o teste: se a fonte de dados cair no meio, o período sem leitura é lacuna, não resultado zero.",
      ]],
      ["Depois: decidir e registrar", [
        "Ao fim, a decisão é uma de três: escalar, manter ou cortar, sempre com o aprendizado escrito. Experimento que não vira registro é gasto que a empresa paga de novo no próximo trimestre.",
        "Critério definido antes protege dos dois erros clássicos: escalar no entusiasmo de um dia bom e insistir por apego em canal que já mostrou que não entrega.",
      ]],
    ],
    related: ["relatorio-de-growth-para-decidir-verba", "taxa-de-conversao-do-funil", "cobertura-de-dados-de-marketing"],
  },
  {
    slug: "payback-do-cac-em-quantos-meses",
    title: "Payback do CAC: em quantos meses o cliente se paga",
    description:
      "Payback do CAC é o tempo para o cliente devolver o custo de aquisição. Como calcular com margem, por que o prazo importa tanto quanto o valor e o erro de usar receita bruta.",
    keyword: "payback CAC tempo de retorno aquisição",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Saber que o cliente vale mais do que custou não basta. Se ele devolve o investimento em três anos e o caixa aguenta três meses, a empresa quebra crescendo. Payback do CAC é a medida desse prazo.",
    sections: [
      ["A conta", [
        "Payback = CAC ÷ margem mensal média por cliente. O resultado sai em meses: é o tempo até o cliente pagar o próprio custo de aquisição.",
        "Exemplo ilustrativo: CAC de R$ 600 e margem de R$ 100 por mês por cliente dão payback de 6 meses. O exemplo serve só para mostrar a conta, não é resultado de nenhuma empresa.",
      ]],
      ["Margem, não receita", [
        "Usar a mensalidade cheia na conta encurta o payback no papel e esconde o custo de entregar o serviço. O que paga a aquisição é a margem: receita menos custo direto de atender aquele cliente.",
        "Sem margem conhecida, o payback honesto é Sem dado ou estimativa identificada com a premissa escrita. Número bonito sem premissa é chute com formato de relatório.",
      ]],
      ["Como usar na decisão de verba", [
        "Canal com CAC maior, mas cliente que paga mais rápido, pode ser melhor para o caixa do que canal barato com retorno lento. Compare os canais por CAC, payback e LTV juntos, sempre no mesmo escopo de empresa, canal e período.",
        "Defina um teto de payback que o caixa suporta antes de escalar investimento. Experimento de canal novo nasce com esse teto como critério de pausa: passou do prazo sem sinal de retorno, para e preserva caixa.",
      ]],
    ],
    related: ["o-que-e-ltv-e-relacao-com-cac", "o-que-e-cac-e-como-calcular", "experimentos-de-growth-com-criterio"],
  },
  {
    slug: "churn-e-retencao-de-clientes",
    title: "Churn e retenção: crescer sem encher balde furado",
    description:
      "Churn é a taxa de clientes que cancelam. Como calcular, a diferença para retenção e por que adquirir cliente novo sem cuidar de quem já é cliente sai caro.",
    keyword: "churn retenção de clientes taxa de cancelamento",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Toda empresa perde cliente. A pergunta é quantos, em quanto tempo e por quê. Churn mede essa perda, e ele decide se o investimento em aquisição constrói base ou só repõe quem saiu.",
    sections: [
      ["Como calcular o churn", [
        "Churn do período = clientes que cancelaram no período ÷ clientes ativos no início do período. Retenção é o complemento: quem ficou.",
        "Exemplo ilustrativo: começar o mês com 200 clientes e perder 10 dá churn de 5% no mês e retenção de 95%. Exemplo só para mostrar a conta, não é resultado de nenhuma empresa.",
      ]],
      ["Por que ele muda a conta de aquisição", [
        "Churn alto encurta o tempo de permanência, derruba o LTV e alonga o payback. Nesse cenário, cada real em mídia compra cliente que sai antes de se pagar, e escalar verba acelera a perda.",
        "Antes de aumentar investimento em canal novo, compare o churn entre canais e turmas de clientes. Canal que traz cliente que cancela rápido pode ter CAC barato e ainda assim ser o mais caro da operação.",
      ]],
      ["O que medir para agir", [
        "Motivo de cancelamento registrado, tempo até o primeiro valor entregue e uso nos primeiros dias são sinais que antecedem o cancelamento. Sem registrar motivo, a empresa só enxerga o número, nunca a causa.",
        "Cliente que nunca foi medido não entra na conta como retido: ausência de dado de cancelamento é lacuna de cobertura, não churn zero. Conectar o CRM ou o sistema de cobrança é o que transforma churn em número com fonte.",
      ]],
    ],
    related: ["o-que-e-ltv-e-relacao-com-cac", "payback-do-cac-em-quantos-meses", "cobertura-de-dados-de-marketing"],
  },
  {
    slug: "dados-de-marketing-atualizados-para-decidir",
    title: "Dado de marketing atualizado: fonte, hora da leitura e frescor",
    description:
      "Número sem fonte e sem hora da leitura engana a decisão de verba. Como separar leitura frequente de tempo real e quando tratar o dado como desatualizado.",
    keyword: "dados de marketing atualizados fonte e hora da leitura",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Um painel pode mostrar número real e ainda assim levar a decisão errada: basta a leitura ser antiga e ninguém avisar. Fonte, hora da leitura e frescor fazem parte do dado, não são detalhe de tela.",
    sections: [
      ["Leitura frequente não é tempo real", [
        "Muitas plataformas de marketing entregam dado por leitura programada, não por evento instantâneo. Chamar isso de tempo real cria confiança que o dado não sustenta.",
        "O honesto é mostrar a fonte oficial, a hora da última leitura e o período coberto. Assim quem decide sabe exatamente sobre qual foto do negócio está agindo.",
      ]],
      ["Quando o dado fica desatualizado", [
        "Se a rotina lê uma vez por dia e ao abrir o painel, uma leitura com mais de um dia e meio já merece aviso visível antes de mexer em verba. O número continua real, mas deixou de ser atual.",
        "Exemplo ilustrativo: campanha pausada ontem ainda aparecendo com investimento de dois dias atrás pode fazer a empresa cortar o canal errado. Exemplo só para mostrar o risco, não é caso de nenhum cliente.",
      ]],
      ["O que fazer antes de decidir", [
        "Confira conta conectada, período e hora da leitura; se estiver desatualizado, atualize a leitura na fonte oficial antes de comparar CAC, CPL ou ROAS entre canais.",
        "Canal sem conexão não entra com zero: fica Sem dado. Misturar ausência, leitura velha e leitura atual na mesma tabela é o que transforma relatório em chute com aparência de precisão.",
      ]],
    ],
    related: ["cobertura-de-dados-de-marketing", "relatorio-de-growth-para-decidir-verba", "google-analytics-4-e-search-console"],
  },
  {
    slug: "dashboard-de-marketing-o-que-medir",
    title: "Dashboard de marketing: o que medir para decidir, sem enfeite",
    description:
      "Um dashboard de marketing útil mostra cobertura, investimento, leads, receita conferida, CAC, CPL e ROAS por canal. O que entra, o que sai e como ordenar a leitura.",
    keyword: "dashboard de marketing o que medir",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Dashboard de marketing não é parede de gráfico. É a tela que responde, em poucos minutos, qual canal merece o próximo real, qual precisa de ajuste e qual ainda nem está medido.",
    sections: [
      ["Comece pela cobertura, não pelo gráfico", [
        "Antes de qualquer número, o painel precisa dizer quais contas estão conectadas, quais faltam, qual a fonte e a hora da última leitura. Canal sem conexão aparece como Sem dado, nunca como zero, porque zero é resultado medido e ausência é falta de medição.",
        "Ordenar a tabela por investimento, leads ou receita ajuda a enxergar quem puxa o resultado, desde que Sem dado fique por último e não seja tratado como o pior canal. Quem não foi medido não pode ser julgado.",
      ]],
      ["Os números que decidem verba", [
        "Por canal e por empresa: investimento, leads, clientes e receita conferida na venda. Sobre eles, CPL, CAC e ROAS, sempre com numerador e denominador no mesmo escopo e período. Faltou um lado da conta, a razão fica Sem dado.",
        "Exemplo ilustrativo: ordenar os canais por investimento mostra onde o dinheiro está; ordenar por leads mostra onde a resposta está. Se os dois rankings não conversam, ali mora a investigação. Exemplo só para mostrar a leitura, não é resultado de nenhuma empresa.",
      ]],
      ["O que deixar de fora", [
        "Métrica de vaidade sem ligação com decisão, como alcance solto sem clique, lead ou receita no mesmo recorte, ocupa a tela e atrasa a decisão. Ela pode existir na página do canal, com fonte e hora, mas não manda na verba sozinha.",
        "Também sai o número sem dono: toda métrica do painel precisa ter uma decisão associada, como escalar, manter, cortar ou conectar a conta que falta.",
      ]],
      ["Da leitura para a ação", [
        "Cada mudança de verba vira experimento com hipótese, métrica, critério de sucesso e de pausa definidos antes de rodar. O dashboard mostra o antes e o depois no mesmo escopo, e a decisão registrada fecha o ciclo.",
        "No celular, a mesma leitura precisa caber em cards legíveis, com ordenação simples e resumo compartilhável para quem decide entre reuniões. Painel que só funciona em monitor grande não acompanha o ritmo de quem decide.",
      ]],
    ],
    related: ["relatorio-de-growth-para-decidir-verba", "cobertura-de-dados-de-marketing", "dados-de-marketing-atualizados-para-decidir"],
  },
  {
    slug: "periodo-de-analise-de-marketing",
    title: "Período de análise de marketing: 7, 30 ou 90 dias?",
    description:
      "Escolher o período certo evita decidir verba por ruído. Quando olhar 7, 30 e 90 dias, como comparar com o período anterior e o que manter fixo.",
    keyword: "período de análise de marketing",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "O mesmo canal pode parecer ótimo em 7 dias e fraco em 30. Não é o canal que mudou de ideia: é a janela de leitura. Período curto mostra movimento, período longo mostra tendência, e misturar os dois sem critério gera decisão por ruído.",
    sections: [
      ["7 dias: movimento, não veredito", [
        "A semana serve para perceber quebra, pico ou queda brusca e investigar rápido: campanha pausada, página fora do ar, verba que acabou. Com poucos dias, um fim de semana forte ou um feriado distorce a média, então 7 dias pedem investigação, não corte definitivo de canal.",
        "Exemplo ilustrativo: um canal com 3 leads numa semana e 5 na anterior cresceu muito em percentual, mas continua pequeno em volume. Percentual sem volume engana. Exemplo só para mostrar a leitura, não é resultado de nenhuma empresa.",
      ]],
      ["30 dias: a janela da decisão de verba", [
        "Trinta dias equilibram volume e atualidade e combinam com o ciclo mensal de orçamento. É a janela padrão para comparar canais, calcular CPL, CAC e ROAS com numerador e denominador no mesmo escopo e decidir onde entra o próximo real.",
        "Compare sempre com os 30 dias anteriores, na mesma empresa e no mesmo canal. Comparar 30 dias com 7 dias, ou este mês com o mês de outro canal, produz variação falsa.",
      ]],
      ["90 dias: tendência e sazonalidade", [
        "O trimestre mostra se o crescimento se sustenta, se o CAC está subindo aos poucos e se um mês bom foi só sazonalidade. Decisão estrutural, como abrir canal novo ou encerrar um canal, pede essa janela mais longa, junto com a cobertura: canal sem dado conectado continua Sem dado em qualquer período.",
      ]],
      ["Mantenha a régua fixa", [
        "Defina a janela padrão da empresa, registre a escolha e reabra a leitura sempre nela. Trocar de período a cada reunião até achar o número que agrada é o caminho mais curto para decidir errado com gráfico bonito.",
        "Quando mudar a janela de propósito, diga o motivo na leitura: investigar uma queda, fechar o trimestre ou comparar campanhas. Período é parte do método, não enfeite do relatório.",
      ]],
    ],
    related: ["dashboard-de-marketing-o-que-medir", "relatorio-de-growth-para-decidir-verba", "dados-de-marketing-atualizados-para-decidir"],
  },
  {
    slug: "rotina-semanal-de-growth",
    title: "Rotina semanal de Growth: a reunião que decide verba",
    description:
      "Uma rotina semanal curta de Growth: o que olhar, em que ordem, como registrar a decisão e o que nunca decidir sem dado conectado.",
    keyword: "rotina semanal de growth",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Growth não é um relatório bonito no fim do mês. É uma rotina curta e repetida: olhar os mesmos números, na mesma ordem, e sair com uma decisão registrada. Sem rotina, cada reunião vira opinião nova sobre gráfico velho.",
    sections: [
      ["Antes da reunião: dado fresco e cobertura", [
        "Confira a hora da última leitura de cada canal e a cobertura: canal sem conta conectada aparece como Sem dado e fica fora da decisão, nunca como zero. Decidir verba sobre leitura velha ou canal ausente é decidir no escuro.",
        "Mantenha a janela padrão, por exemplo 30 dias comparados com os 30 anteriores, e reabra sempre nela. Trocar de período até achar o número que agrada quebra a rotina.",
      ]],
      ["A ordem da leitura", [
        "Comece pelo resultado: receita conferida, leads e investimento no mesmo escopo. Depois a eficiência: CPL, CAC e ROAS só com numerador e denominador juntos. Por último, canal a canal, ordenado pelo que mais pesou no resultado, não pelo que mais chamou atenção.",
        "Exemplo ilustrativo: se o CPL subiu mas os leads qualificados subiram junto, a decisão pode ser manter e testar a página, não cortar o canal. Exemplo só para mostrar a leitura, não é resultado de nenhuma empresa.",
      ]],
      ["Toda decisão vira experimento", [
        "Escalar, manter ou cortar entra como experimento com hipótese, métrica, critério de sucesso e de pausa definidos antes. Na semana seguinte, a rotina confere o critério, não a memória de quem estava na sala.",
        "Aprendizado registrado vale mais que acerto esquecido: anote o que foi testado, o que aconteceu e o que muda na próxima semana, mesmo quando o resultado foi neutro.",
      ]],
      ["Feche com dono e prazo", [
        "Cada decisão sai com responsável e data de revisão. Rotina sem dono vira conversa; conversa sem registro não acumula aprendizado nem prova método para quem investe ou compra.",
      ]],
    ],
    related: ["experimentos-de-growth-com-criterio", "periodo-de-analise-de-marketing", "relatorio-de-growth-para-decidir-verba"],
  },
  {
    slug: "compartilhar-relatorio-de-marketing-mesma-leitura",
    title: "Compartilhar relatório de marketing sem cada um ver um número",
    description:
      "Empresa, canal, período, fonte e hora da leitura: o recorte que precisa viajar junto com o relatório para a reunião decidir sobre o mesmo número.",
    keyword: "compartilhar relatório de marketing",
    date: "2026-12-31",
    dateBr: "31/12/2026",
    intro:
      "Boa parte das reuniões de marketing trava numa discussão que não é sobre o canal: é sobre qual número vale. Um olhou 7 dias, outro olhou 30, um terceiro abriu outra empresa do grupo. Compartilhar relatório é compartilhar o recorte, não só a tela.",
    sections: [
      ["O recorte que precisa viajar junto", [
        "Empresa, canal ou conjunto de canais, período e comparação com o período anterior formam o recorte. Sem isso, CPL, CAC e ROAS mudam de valor conforme quem abre, porque numerador e denominador saem do mesmo escopo.",
        "Exemplo ilustrativo: o mesmo canal com CPL de R$ 20 em 30 dias pode mostrar R$ 35 nos últimos 7 dias de uma semana fraca. Os dois números podem estar certos; a decisão muda conforme a janela combinada. Exemplo só para mostrar a leitura, não é resultado de nenhuma empresa.",
      ]],
      ["Fonte e hora da leitura", [
        "Junto do recorte vão a fonte e a hora da última leitura de cada canal. Canal sem conta conectada aparece como Sem dado, nunca como zero, e leitura velha pede atualização antes de decidir verba.",
        "Quem recebe o relatório precisa saber se está vendo dado real de conta conectada, importação ou demonstração identificada. Misturar os três sem rótulo destrói a confiança no painel inteiro.",
      ]],
      ["Link do recorte em vez de print solto", [
        "Print congela o número e perde o contexto. Link que abre na mesma empresa e no mesmo período deixa cada pessoa conferir o canal, a cobertura e o período anterior antes de opinar.",
        "O link do recorte não precisa carregar dado nem senha: só empresa e período. Quem abre entra com a própria conta e vê apenas o que a permissão dela permite, então compartilhar a visão não compartilha acesso.",
      ]],
      ["Feche a leitura com decisão registrada", [
        "Mesmo recorte, mesma fonte e mesma hora transformam a reunião em decisão: escalar, manter ou cortar, com hipótese, critério de sucesso e de pausa registrados como experimento. Na semana seguinte, confere-se o critério, não a lembrança de cada um.",
      ]],
    ],
    related: ["rotina-semanal-de-growth", "periodo-de-analise-de-marketing", "relatorio-de-growth-para-decidir-verba"],
  },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const bySlug = Object.fromEntries(articles.map((a) => [a.slug, a]));
const cta = (slug) =>
  `${BASE}/?utm_source=artigo&utm_medium=organico&utm_campaign=seo&utm_content=${slug}`;

const style = `*{box-sizing:border-box}html{color-scheme:dark}body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#07182E;color:#F4F8FC;margin:0;padding:24px;line-height:1.65;overflow-wrap:break-word}main{max-width:760px;margin:auto}a{color:#7FE3B1;text-underline-offset:3px}a:focus-visible{outline:3px solid #7FE3B1;outline-offset:3px;border-radius:4px}.skip{position:absolute;left:16px;top:-80px;background:#F4F8FC;color:#07182E;font-weight:700;padding:12px 16px;border-radius:10px;z-index:10}.skip:focus{top:16px}h1{font-size:clamp(28px,7vw,36px);line-height:1.2;letter-spacing:-.02em}h2{font-size:22px;margin-top:32px}.brand{display:flex;align-items:center;gap:12px;text-decoration:none;color:#F4F8FC;min-height:48px}.brand img{border-radius:11px;flex:none}.brand span{display:grid;line-height:1.15}.brand strong{font-size:24px;letter-spacing:-.02em}.brand small{color:#7FE3B1;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.meta{color:#B9C9DA;font-size:14px}.cta{display:inline-flex;align-items:center;min-height:48px;background:#1D6FE0;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;margin:16px 0}.card{border:1px solid #1E3A57;border-radius:14px;padding:16px 20px;margin:14px 0}.card a{display:inline-flex;align-items:center;min-height:44px}footer{margin-top:48px;color:#B9C9DA;font-size:14px;border-top:1px solid #1E3A57;padding-top:16px}footer a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px}nav.crumbs{font-size:14px;color:#B9C9DA}nav.crumbs a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px}@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important;animation:none!important}}@media (forced-colors:active){a,.cta{forced-color-adjust:auto}}`;

function shell({ title, description, canonical, jsonld, body, published, modified }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Sinal</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#07182E">
<meta name="color-scheme" content="dark">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="alternate" type="application/rss+xml" title="Artigos de Growth do Sinal" href="../artigos.xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Sinal">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">${published ? `\n<meta property="article:published_time" content="${published}">\n<meta property="article:modified_time" content="${modified || published}">\n<meta property="article:section" content="Growth">` : ""}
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
<a class="skip" href="#conteudo">Ir para o conteúdo</a>
<main id="conteudo" tabindex="-1">
<p><a class="brand" href="../" aria-label="Sinal, voltar ao início"><img src="../icon.svg" alt="" width="48" height="48"><span><strong>Sinal</strong><small>Growth Intelligence</small></span></a></p>
${body}
<footer>
<p>O Sinal é um produto da Micheleto Company em produção aberta, ainda sem lançamento comercial. Sem conta conectada, sem número: ausência de dado aparece como ausência, nunca como zero inventado.</p>
<p><a href="./">Todos os artigos</a> · <a href="../artigos.xml">RSS dos artigos</a> · <a href="../privacidade.html">Privacidade</a> · <a href="../termos.html">Termos</a></p>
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
        datePublished: a.date || DATE,
        dateModified: a.date || DATE,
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
<p class="meta">Publicado em <time datetime="${a.date || DATE}">${a.dateBr || DATE_BR}</time> · Micheleto Company · Leitura de Growth sem dado inventado</p>
<p>${esc(a.intro)}</p>
${sections}
<p><a class="cta" href="${cta(a.slug)}">Conhecer o Sinal</a></p>
<h2>Continue lendo</h2>
${related}
</article>`;
  writeFileSync(join(root, "public", "artigos", `${a.slug}.html`),
    shell({ title: a.title, description: a.description, canonical, jsonld, body, published: a.date || DATE, modified: a.date || DATE }));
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
  ...articles.map((a) => [`${BASE}/artigos/${a.slug}.html`, "0.8", a.date || DATE]),
  [`${BASE}/privacidade.html`, "0.3"],
  [`${BASE}/termos.html`, "0.3"],
  [`${BASE}/exclusao-de-conta.html`, "0.3"],
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, p, d]) => `  <url><loc>${u}</loc><lastmod>${d || DATE}</lastmod><priority>${p}</priority></url>`).join("\n")}
</urlset>
`;
writeFileSync(join(root, "public", "sitemap.xml"), sitemap);

// llms.txt: resumo legível por assistentes de IA, gerado da mesma fonte dos
// artigos para nunca ficar para trás. Sem dado, cliente ou resultado inventado.
const llms = `# Sinal

> Sinal é um produto da Micheleto Company, em produção aberta e ainda sem lançamento comercial. Recebe dados dos canais de marketing de uma empresa ou holding e devolve leitura de Growth para decidir verba: investimento, leads, clientes e receita conferida por canal, com CAC, CPL e ROAS só quando numerador e denominador estão no mesmo escopo. Sem conta conectada, sem número: ausência de dado aparece como Sem dado, nunca como zero inventado.

## Páginas principais

- [Sinal](${BASE}/): aplicativo, com login; conectar contas em um toque pelas APIs oficiais (Google, Meta, TikTok, LinkedIn e CRM por webhook), somente leitura.
- [Artigos de Growth](${BASE}/artigos/): guias curtos e diretos, exemplo numérico sempre ilustrativo.
- [RSS dos artigos](${BASE}/artigos.xml): feed dos mesmos artigos.
- [Privacidade](${BASE}/privacidade.html)
- [Termos](${BASE}/termos.html)
- [Exclusão de conta](${BASE}/exclusao-de-conta.html)

## Artigos

${articles.map((a) => `- [${a.title}](${BASE}/artigos/${a.slug}.html): ${a.description}`).join("\n")}

## Regras de leitura dos números

- CAC, CPL e ROAS só com numerador e denominador no mesmo escopo (empresa, canal, período).
- Receita sem conferência na venda fica fora do ROAS confirmado.
- Cobertura visível: o relatório diz quais contas faltam conectar e a hora da última leitura de cada fonte.
`;
writeFileSync(join(root, "public", "llms.txt"), llms);
// Feed RSS dos artigos: mesma fonte, sem dado inventado. Datas em UTC ao
// meio-dia para não trocar de dia no fuso de Sao Paulo.
const xmlEsc = (t) => esc(t).replace(/"/g, "&quot;");
const rssDate = (d) => new Date(`${d}T12:00:00Z`).toUTCString();
const rssItems = [...articles]
  .sort((x, y) => (y.date || DATE).localeCompare(x.date || DATE))
  .map((a) => `    <item>
      <title>${xmlEsc(a.title)}</title>
      <link>${BASE}/artigos/${a.slug}.html</link>
      <guid isPermaLink="true">${BASE}/artigos/${a.slug}.html</guid>
      <description>${xmlEsc(a.description)}</description>
      <pubDate>${rssDate(a.date || DATE)}</pubDate>
      <category>Growth</category>
    </item>`)
  .join("\n");
const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Artigos de Growth do Sinal</title>
    <link>${BASE}/artigos/</link>
    <atom:link href="${BASE}/artigos.xml" rel="self" type="application/rss+xml"/>
    <description>Guias curtos e diretos de Growth da Micheleto Company, sem dado, cliente ou resultado inventado. Exemplo numérico é sempre ilustrativo.</description>
    <language>pt-BR</language>
    <lastBuildDate>${rssDate(articles.reduce((m, a) => ((a.date || DATE) > m ? a.date || DATE : m), DATE))}</lastBuildDate>
${rssItems}
  </channel>
</rss>
`;
writeFileSync(join(root, "public", "artigos.xml"), rss);
console.log(`SEO gerado: ${articles.length} artigos, índice, RSS, llms.txt e sitemap com ${urls.length} URLs.`);
