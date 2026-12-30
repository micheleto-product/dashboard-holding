<p align="center">
  <img src="public/brand/sinal-logo-light-bg.svg" alt="Sinal · Growth Intelligence" width="520">
</p>

# Sinal · Growth Intelligence

Produto da Micheleto Company em produção aberta, ainda sem lançamento comercial.
Recebe dados dos canais de marketing e devolve leitura de Growth para decidir
verba: onde manter, onde cortar e o que testar.

- Produção: https://sinal-tawny.vercel.app
- Reserva/apresentação: https://micheleto-product.github.io/dashboard-holding/
- Plano e estado das frentes: `roadmap.md`
- Identidade própria (30/12/2026): quatro barras de sinal ascendentes
  ligadas por uma linha de decisão, com nó de decisão e ponto de sinal no
  pico, sem o M da Micheleto Company. Paleta azul profundo `#07182E`, azul
  sinal `#1D6FE0`, ciano `#22B8CF` e verde leve `#7FE3B1`; Sora em títulos
  e números de decisão, Inter em texto e interface. Arquivos e regras de
  uso em `public/brand/`; regenerar os raster com
  `npm run brand:assets`.

## Instalável (PWA)

Manifest com PNG 192/512 e maskable, splash, favicon e service worker em
`public/` deixam o Sinal
instalável no celular e pronto para empacotar (TWA/Capacitor) quando houver
conta de desenvolvedor. O service worker é network-first e nunca cacheia
dado, API ou sessão: sem rede, mostra página offline honesta.

## Regras do dado

- Ausência de dado aparece como ausência de dado, nunca como zero fingido.
- Demonstração é sempre identificada; dado real e demonstração não se misturam
  no mesmo card sem separação clara.
- Razão (CAC, CPL, ROAS) só com numerador e denominador no mesmo escopo.
- Integração honesta: conectado, aguardando aprovação, sem conexão e leitura
  manual são estados diferentes. Tempo real só com fonte oficial ligada e hora
  da última sincronização visível.
- Mobile sem rolagem horizontal: tabela vira card empilhado.

## Desenvolvimento

Requer Node.js 20+ e npm.

```sh
npm i
npm run dev        # front
npm test           # testes do front (vitest)
npm run typecheck
npm run lint
npm run build
npm run build:pages  # build de reserva do GitHub Pages em /dashboard-holding/
```

Back-end (API mesma origem na Vercel, login, contas e LinkedIn) em `backend/`:

```sh
cd backend
npm test
```

Variáveis do servidor estão documentadas em `backend/.env.example`, sem
valores reais. Segredo nunca entra no repositório nem no chat.

Este projeto nasceu no [Lovable](https://lovable.dev); pushes na `main`
sincronizam com o editor. Não reescrever o histórico publicado.
