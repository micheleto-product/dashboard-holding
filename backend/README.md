# Back-end do Sinal

Servidor Node sem dependências externas (Node 20+) que guarda as integrações
oficiais do Sinal. Primeira integração: **LinkedIn na Micheleto Growth**,
com OAuth oficial e atualização automática por polling.

O front continua no GitHub Pages. O back-end precisa rodar em um servidor
com HTTPS (o LinkedIn exige redirect URI pública e segura), por exemplo
Cloudflare, Render, Railway, Fly.io ou uma VPS. GitHub Pages sozinho não
roda back-end nem guarda segredo.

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
| POST | `/auth/holding` | primeira conta ou chave admin | cria holding + administrador |
| POST | `/auth/login` | conta corporativa | login individual com sessão segura |
| GET | `/api/accounts` | administrador/coadministrador | contas da mesma holding |
| POST | `/api/accounts` | administrador/coadministrador | cria conta ligada à holding |
| PATCH | `/api/accounts/:id` | administrador/coadministrador | altera nível, escopo ou ativa/desativa |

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
