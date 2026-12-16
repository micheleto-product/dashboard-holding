# Ajustes ao plano Sinal
- [x] Modelar catálogo, nove pilares, métricas e agregação confiável: integridade do catálogo validada (16 canais, 9 pilares), razões só sobre escopos com numerador e denominador, estoque pelo snapshot mais recente e cobertura por pilar na tela, com testes automatizados.
- [x] Reorganizar navegação por canal, pilar, plataforma e mapa de calor; separar RevOps: sidebar agrupada em Visão Corporativa, Growth, RevOps e canais da empresa, com testes de navegação e rotas.
- [x] Oferecer importação universal validada e relatórios com filtros e exportação: relatório filtra por empresa, canal, pilar, métrica e busca, mostra prévia e totais do recorte e exporta CSV rastreável somente com os registros filtrados, com testes automatizados.
- [x] Conferir receita, testes e uso em telas grandes e pequenas: receita sem `receita_real` do CRM/e-commerce fica sem conferência e fora da receita confirmada/ROAS, zero explícito continua zero, resumo de conferência aparece nos relatórios e painéis, tabelas, gráficos, cabeçalho e filtros foram ajustados para telas pequenas sem perder a leitura em telas grandes.

- [x] Confirmar último clique não direto como atribuição padrão.
- [x] Preparar build reproduzível para GitHub Pages em `/dashboard-holding/`, sem alterar o build padrão do Lovable.
- [x] Validar importação universal com CSV por vírgula ou ponto e vírgula, BOM, valores em reais, duplicidades, razões calculadas e reconciliação de receita, com testes automatizados.
- [x] Conectar assistente aos dados do Sinal: cobertura dos 9 pilares, receita conferida ou sem conferência, ROAS/CAC/CPL só com numerador e denominador e demonstração identificada, com testes automatizados.
- [x] Ligar metas, leads e investimento do assistente ao dataset atual por empresa e canal: meta de receita importável (`meta_receita`) só calcula atingimento sobre escopos com receita confirmada e meta juntos, leads e investimento somam o dataset importado ou a demonstração identificada, ausência aparece como sem dado e zero explícito continua zero, com testes automatizados.
- [x] Nomes reais da Micheleto Company no dashboard: Sinal, Consullex, Abrigo, Binah e Nexo substituem Empresa A/B/C, holding identificada como Micheleto Company, dados de demonstração continuam identificados e CSV antigo com Empresa A/B/C segue aceito na importação.
- [x] Áudio no assistente de IA: botão de microfone com Web Speech API do navegador em pt-BR, transcrição ao vivo e envio automático da pergunta falada, com fallback claro quando o navegador não suporta ou o microfone não é liberado.
