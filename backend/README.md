# Back-end do Sinal

Servidor Node sem dependências externas (Node 20+) que guarda as integrações
oficiais do Sinal. Primeira integração: **LinkedIn na Micheleto Growth**,
com OAuth oficial e atualização automática por polling.

## Produção gratuita na Vercel (front + API mesma origem)

- Front: https://sinal-tawny.vercel.app (projeto `sinal`, plano Hobby)
- API serverless: https://sinal-tawny.vercel.app/api/health
  (rota de servidor `src/routes/api/$.ts` delegando para `backend/`;
  push na `main` dispara deploy automático)
- Login real: `POST /api/auth/login`; contas: `/api/accounts`;
  métricas: `/api/metrics/linkedin?brand=micheleto-growth`
- Redirect URI para cadastrar no app do LinkedIn (exatamente esta):
  `https://sinal-tawny.vercel.app/api/auth/linkedin/callback`
- Cron diário (limite do Hobby): `/api/cron/linkedin` às 12:00 UTC,
  protegido por `CRON_SECRET`. Polling fino continua sob demanda quando
  o dashboard pede métrica vencida.

Variáveis de ambiente do projeto na Vercel (Production; valores só lá,
nunca no chat nem no repositório): `SESSION_SECRET`, `ADMIN_API_KEY`,
`TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `LINKEDIN_CLIENT_ID`,
`LINKEDIN_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e, para o login do Dono persistir,
`CORPORATE_USERS_JSON` com `passwordHash` scrypt (gerar com
`printf 'senha' | node backend/src/hash-password.mjs` fora do chat).
Sem essas variáveis a API responde fail-closed (503/401), sem fingir login.

Limite honesto do serverless gratuito: o disco é `/tmp` efêmero por
instância. Contas criadas pela tela, token do LinkedIn e snapshots podem
resetar em cold start. O que persiste sem banco é o usuário vindo de
`CORPORATE_USERS_JSON`. Persistência completa pede banco gratuito
(ex.: Vercel Blob/KV ou Postgres free) ligado depois, sem mudar as rotas.

GitHub Pages continua como reserva do front, sem back-end: lá vale só o
acesso de apresentação.

## Como Guilherme autoriza o OAuth oficial do LinkedIn

1. Criar o app em https://www.linkedin.com/developers/apps (conta do
   Guilherme, associada à página Micheleto Company).
2. Na aba **Products**, adicionar **Sign In with LinkedIn using OpenID
   Connect** (libera `openid profile email`, sem aprovação).
3. Na aba **Auth**, cadastrar a Authorized redirect URL exatamente igual a
   `LINKEDIN_REDIRECT_URI` do servidor, por exemplo
   `https://SEU-BACKEND/auth/linkedin/callback`.
4. Copiar Client ID e Client Secret para as variáveis de ambiente do
   servidor (nunca para o chat, nunca para o repositório).
5. Gerar `TOKEN_ENCRYPTION_KEY` e `ADMIN_API_KEY` fortes e colocar no
   ambiente do servidor.
6. Chamar `POST /auth/linkedin/start` com a chave admin, abrir a
   `authorizeUrl` retornada logado como Guilherme e aprovar no LinkedIn.
7. O callback grava o token criptografado e a primeira sincronização roda
   sozinha. Depois disso, o polling atualiza a cada
   `SYNC_INTERVAL_MINUTES` (padrão 15).

## Limite real da API do LinkedIn (sem promessa falsa)

- O login OpenID Connect confirma a identidade do membro, mas a API
  oficial **não expõe analytics do perfil pessoal** (impressões,
  visualizações de perfil, curtidas dos posts pessoais). A permissão de
  leitura de posts pessoais (`r_member_social`) é fechada pelo LinkedIn.
- Analytics da **página da empresa** (seguidores, visitantes, impressões,
  curtidas e comentários dos posts da página) exige a **Community
  Management API**, com solicitação e aprovação do LinkedIn. Depois de
  aprovado, acrescente `r_organization_social rw_organization_admin` em
  `LINKEDIN_SCOPES` e autorize de novo.
- Não existe webhook de analytics: "tempo real" aqui é polling frequente
  (padrão a cada 15 minutos, configurável) mais atualização sob demanda
  quando o dashboard pede métrica vencida.
- Campo que a API não entregou fica `null` (sem dado), nunca zero
  inventado. Zero só aparece quando a API devolve zero.

Enquanto a aprovação não sai, os números reais já lidos do perfil pessoal
continuam no front como leitura registrada com data, identificados.

## Google gratuito em um toque (Analytics 4, Search Console, YouTube, Ads)

Um único OAuth oficial do Google por empresa, somente leitura. Ativação
única e gratuita do dono, sem cartão:

1. Em https://console.cloud.google.com criar o projeto "Sinal" (grátis).
2. Ativar as APIs: Google Analytics Admin API, Google Analytics Data API,
   Google Search Console API, YouTube Data API v3 e YouTube Analytics API
   (e Google Ads API, para depois).
3. Em "Tela de consentimento OAuth", tipo Externo, nome Sinal, e adicionar
   o próprio e-mail como usuário de teste enquanto o app não é verificado.
4. Em "Credenciais", criar ID do cliente OAuth (aplicativo da Web) com o
   redirect exatamente `https://sinal-tawny.vercel.app/api/auth/google/callback`.
5. Salvar `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` nas variáveis da
   Vercel (nunca no chat nem no repositório) e redeployar.
6. No Sinal, Conectar contas, expandir o serviço, tocar Conectar, autorizar
   no Google e escolher a propriedade/site/canal da empresa.

Google Ads: além do OAuth, a API exige token de desenvolvedor aprovado
(grátis, com solicitação no Google Ads). Sem `GOOGLE_ADS_DEVELOPER_TOKEN`
no servidor, o Ads aparece como "Aguardando token do Ads", nunca conectado,
e o escopo do Ads nem é pedido no consentimento.

Atualização: cron diário `/api/cron/google` (12:05 UTC) e leitura ao abrir
quando o snapshot passa de `SYNC_INTERVAL_MINUTES`. Leitura frequente com
fonte e hora no snapshot; Search Console atrasa alguns dias na fonte.
Desconectar revoga no Google e zera conexão e snapshots só daquela empresa.

## Meta gratuita em um toque (Instagram, Facebook, Meta Ads)

Um único Facebook Login oficial por empresa, somente leitura. Ativação
única e gratuita do dono, sem cartão:

1. Em https://developers.facebook.com criar o app "Sinal" (grátis) já
   com os casos de uso Instagram e Página. App criado só com Facebook
   Login clássico não recebe essas permissões depois.
2. Em Facebook Login for Business, salvar o redirect exatamente
   `https://sinal-tawny.vercel.app/api/auth/meta/callback` e criar uma
   configuração de login somente leitura (token de usuário; ativos
   Página, Instagram e conta de anúncios; permissões do Sinal).
3. Salvar `META_APP_ID`, `META_APP_SECRET` e `META_LOGIN_CONFIG_ID`
   nas variáveis da Vercel (nunca no chat nem no repositório) e redeployar.
   Com `META_LOGIN_CONFIG_ID`, o Sinal manda `config_id` e não manda
   `scope`; sem ele, usa o fluxo clássico por `scope`.
4. No Sinal, Conectar contas, expandir Instagram, Facebook ou Meta Ads,
   tocar Conectar, autorizar na Meta e escolher página/perfil/conta.

Permissões além do básico (`instagram_manage_insights`, `ads_read`,
`pages_read_engagement`) podem pedir revisão do app na Meta para valer
para outras pessoas; para a conta do dono do app, funciona em modo de
desenvolvimento. Token de página nunca é guardado nem vai ao navegador.
Atualização no mesmo cron diário do Google e leitura ao abrir. Desconectar
revoga as permissões na Meta e zera conexão e snapshots só daquela empresa.

## TikTok gratuito em um toque (Login Kit somente leitura)

Login Kit v2 oficial por empresa, somente leitura: perfil, estatísticas
e lista de vídeos (`user.info.basic`, `user.info.stats`, `video.list`).
Ativação única e gratuita do dono, sem cartão:

1. Em https://developers.tiktok.com criar o app "Sinal" (grátis).
2. Adicionar os produtos Login Kit e Display API ao app.
3. Pedir os escopos `user.info.basic`, `user.info.stats` e `video.list`.
4. No Login Kit, cadastrar o redirect exatamente
   `https://sinal-tawny.vercel.app/api/auth/tiktok/callback`.
5. Salvar `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET` nas variáveis da
   Vercel (nunca no chat nem no repositório) e redeployar.
6. No Sinal, Conectar contas, expandir TikTok, tocar Conectar e autorizar
   na tela oficial do TikTok. Não há escolha de conta: vale a conta que
   autorizou, ligada à empresa aberta na tela.

Sem essas variáveis a tela diz "Ativação pendente", sem número e nunca
conectado. Para outras pessoas conectarem as próprias contas, o TikTok
pode pedir revisão do app; para a conta do dono do app, funciona antes
da revisão. O access token vale 24h e o servidor renova sozinho pelo
refresh token (365 dias) antes de ler. Atualização no mesmo cron diário
do Google e leitura ao abrir quando o snapshot envelhece; leitura
frequente com fonte e hora, sem fingir tempo real instantâneo. A soma de
visualizações, curtidas, comentários e compartilhamentos vale só para os
últimos vídeos lidos, não é total da conta. Desconectar revoga no TikTok
e zera conexão e snapshots só daquela empresa.

## CRM gratuito via webhook

Sem ativação de plataforma e sem custo: em Conectar contas, expandir CRM
e tocar Conectar gera o endereço do webhook da empresa e uma chave
secreta que aparece uma única vez. Cole os dois no CRM ou na automação
(HubSpot, Pipedrive, RD Station, n8n, Make etc.) como POST JSON com o
cabeçalho `x-sinal-crm-token: <chave>` (ou assinatura
`x-sinal-signature: sha256=<HMAC do corpo com a chave>`). Eventos:
`lead_created`, `deal_created`, `deal_won` (com `amount` em reais) e
`deal_lost`, sempre com um `id` único por evento para reenvio não contar
duas vezes. A chave fica criptografada no servidor e nunca volta em
status/métrica. Sem evento real, sem número: contador nunca recebido é
Sem dado, não zero. Nova chave invalida a anterior mantendo os totais;
desconectar apaga chave, totais e snapshots só daquela empresa.

## Endpoints

| Método | Rota | Quem pode | O que faz |
| --- | --- | --- | --- |
| GET | `/health` | público | saúde do serviço |
| GET | `/api/status` | autenticado | estado da conexão, sem segredos |
| POST | `/auth/linkedin/start` | admin | gera URL de autorização OAuth |
| GET | `/auth/linkedin/callback` | LinkedIn | recebe o código e conecta |
| POST | `/api/sync/linkedin` | admin | sincroniza agora |
| POST | `/api/disconnect/linkedin` | admin | apaga a conexão |
| GET | `/api/metrics/linkedin?brand=micheleto-growth` | admin ou viewer da empresa | snapshot mais recente |
| GET | `/api/metrics/linkedin/history?brand=...&limit=50` | admin ou viewer da empresa | histórico de snapshots |
| POST | `/auth/google/start` | admin/co-admin da empresa | gera URL oficial do Google |
| GET | `/auth/google/callback` | Google | recebe o código e conecta a empresa |
| GET | `/api/google/status?brand=...` | escopo da empresa | estado real, sem segredos |
| GET | `/api/google/options?brand=...` | admin/co-admin | propriedades, sites e canais da conta |
| POST | `/api/google/select` | admin/co-admin | escolhe conta e lê o dado real |
| GET | `/api/metrics/google?brand=...` | escopo da empresa | snapshot com fonte e hora |
| POST | `/api/disconnect/google` | admin/co-admin | revoga e zera a empresa |
| POST | `/auth/meta/start` | admin/co-admin da empresa | gera URL oficial da Meta |
| GET | `/auth/meta/callback` | Meta | recebe o código e conecta a empresa |
| GET | `/api/meta/status?brand=...` | escopo da empresa | estado real, sem segredos |
| GET | `/api/meta/options?brand=...` | admin/co-admin | páginas, perfis e contas de anúncios |
| POST | `/api/meta/select` | admin/co-admin | escolhe conta e lê o dado real |
| GET | `/api/metrics/meta?brand=...` | escopo da empresa | snapshot com fonte e hora |
| POST | `/api/disconnect/meta` | admin/co-admin | revoga e zera a empresa |
| POST | `/auth/tiktok/start` | admin/co-admin da empresa | gera URL oficial do TikTok |
| GET | `/auth/tiktok/callback` | TikTok | recebe o código e conecta a empresa |
| GET | `/api/tiktok/status?brand=...` | escopo da empresa | estado real, sem segredos |
| POST | `/api/sync/tiktok` | admin/co-admin | renova o token se venceu e lê agora |
| GET | `/api/metrics/tiktok?brand=...` | escopo da empresa | snapshot com fonte e hora |
| POST | `/api/disconnect/tiktok` | admin/co-admin | revoga e zera a empresa |
| POST | `/api/crm/connect` | admin/co-admin da empresa | gera endereço + chave secreta do webhook (uma vez) |
| GET | `/api/crm/status?brand=...` | escopo da empresa | estado real, sem a chave |
| GET | `/api/metrics/crm?brand=...` | escopo da empresa | totais reais com fonte e hora do último evento |
| POST | `/api/crm/webhook?brand=...` | CRM com a chave ou assinatura HMAC | recebe evento de lead/negócio/receita |
| POST | `/api/disconnect/crm` | admin/co-admin | apaga chave e zera a empresa |
| POST | `/auth/holding` | primeira conta ou chave admin | cria holding + administrador |
| POST | `/auth/login` | conta corporativa | login individual com sessão segura |
| GET | `/api/accounts` | administrador/coadministrador | contas da mesma holding |
| POST | `/api/accounts` | administrador/coadministrador | cria conta ligada à holding |
| PATCH | `/api/accounts/:id` | administrador/coadministrador | altera nível, escopo ou ativa/desativa |
| GET | `/api/whatsapp/webhook` | Meta | verificação do webhook (hub.challenge) |
| POST | `/api/whatsapp/webhook` | Meta, assinatura HMAC | recebe mensagens, registra opt-in/opt-out, janela de 24h e auditoria mascarada |
| GET | `/api/whatsapp/status` | admin | estado honesto da conexão, sem segredos |
| GET/POST | `/api/whatsapp/opt-ins` | admin | lista mascarada e registro de opt-in com escopo e prova de consentimento |
| POST | `/api/whatsapp/send` | admin | envia texto na janela de 24h ou template aprovado, só com opt-in no escopo |

Níveis de acesso: `admin` administra tudo, `co-admin` administra junto e
cria contas comuns, `exporter` vê e exporta o escopo, `viewer` só
visualiza e `production` só vê números, sem exportar nem mexer. Cargo,
empresa (`brands`) e canal (`channels`) são separados do nível.

Autenticação: header `x-api-key` (ou `Authorization: Bearer`). Admin usa
`ADMIN_API_KEY`. Leitura por empresa usa `VIEWER_API_KEYS` no formato
`chave:empresa1,empresa2;outra:empresa3`.

## Rodar local

```bash
cd backend
cp .env.example .env   # preencher só no seu servidor
npm test
npm start
```

## Segurança

Ver [SECURITY.md](SECURITY.md): autenticação, autorização por empresa,
OAuth com state de uso único, tokens criptografados, rate limit, headers,
logs sem segredo e checklist de produção.

# Persistência permanente opcional (Vercel KV/Upstash Redis REST)
# KV_REST_API_URL=
# KV_REST_API_TOKEN=
# Alternativa: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN

## WhatsApp Business (base oficial, aguardando aprovação)

Preparado e **não conectado**: falta Guilherme aprovar conta WhatsApp
Business, número que não seja o pessoal e custo por conversa na Meta.
Nunca usar o WhatsApp pessoal nem automatizar número pessoal.

Quando aprovar: criar o app na Meta, cadastrar o webhook
`https://sinal-tawny.vercel.app/api/whatsapp/webhook` com o mesmo
`WHATSAPP_VERIFY_TOKEN` do servidor, aprovar template em pt-BR, salvar
`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`
nas variáveis da Vercel (nunca no chat nem no repositório) e registrar os
primeiros opt-ins com empresa/canal de cada pessoa.

Regras já no código: opt-in explícito com prova de consentimento e escopo
por empresa/canal (escopo vazio não recebe nada), SAIR/PARAR/CANCELAR
revoga na hora, texto livre só na janela de 24h da última mensagem
recebida, fora dela só template aprovado, auditoria com telefone
mascarado e sem corpo da mensagem. A IA do Sinal só responde com dado
real do escopo autorizado; sem dado real conectado no servidor, a decisão
é fallback humano, nunca número inventado. Auto-resposta
(`WHATSAPP_AUTO_REPLY=true`) fica desligada até a aprovação de custo.
