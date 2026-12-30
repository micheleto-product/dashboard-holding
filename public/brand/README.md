# Identidade do Sinal

Logo própria do Sinal, criada em 30/12/2026. O Sinal é um produto da
Micheleto Company, mas a marca do aplicativo não usa o M da holding.

## Conceito

Quatro barras de sinal ascendentes em azul tecnológico e verde leve, ligadas
por uma linha de decisão branca. O nó sobre o terceiro pico marca o ponto de
decisão de Growth (onde manter, onde cortar e o que testar); o ponto verde no
topo emite os arcos do sinal. Leitura em tamanho pequeno: barras subindo e
diagonal de decisão continuam reconhecíveis em 16 px.

## Cores

- Azul profundo `#07182E` — fundo e texto sobre claro
- Azul sinal `#1D6FE0` — barras e ação
- Ciano `#22B8CF` — transição tecnológica
- Verde leve `#7FE3B1` — pico, sinal e confirmação
- Branco `#F4F8FC` — linha de decisão e texto sobre escuro

Tipografia: Sora nos títulos e no nome, Inter em texto e interface.

## Arquivos

- `sinal-mark.svg` / `sinal-mark.png` — símbolo transparente
- `sinal-logo-dark-bg.svg` / `.png` — assinatura para fundo escuro
- `sinal-logo-light-bg.svg` / `.png` — assinatura para fundo claro
- `feature-graphic.png` — gráfico de destaque 1024×500 para lojas
- `sinal-brand-sheet.png` — folha de marca com tamanhos e paleta

Na raiz de `public/` ficam os arquivos do aplicativo: `icon.svg`,
`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`,
`apple-touch-icon.png`, `favicon.ico`, `og-image.png` (1200×630) e as telas
`splash-*.png`.

## Regras de uso

- Não usar o M da Micheleto Company como logo, avatar ou ícone do Sinal.
- Não redesenhar, girar, achatar nem trocar as cores do símbolo.
- Respiro mínimo ao redor: altura de uma barra do símbolo.
- Sobre foto ou fundo claro, usar a assinatura de fundo claro ou o símbolo
  dentro do bloco azul profundo.
- Os PNG/ICO são gerados no build por `npm run brand:assets`
  (`scripts/generate-brand-assets.mjs`, sem dependências), porque o
  conector de publicação do repositório só aceita arquivos de texto.
  Depois de qualquer ajuste aprovado na geometria, regenerar e conferir
  a folha de marca.
