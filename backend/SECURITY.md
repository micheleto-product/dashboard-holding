# Cibersegurança do back-end do Sinal

Objetivo: nenhum hacker entrando, nenhum segredo vazando, nenhum dado
inventado. Segurança desde a primeira linha, não remendo depois.

## O que já está implementado

- **Autenticação fail-closed**: sem `ADMIN_API_KEY` no ambiente, a API não
  autentica ninguém. Chaves comparadas em tempo constante.
- **Autorização por empresa**: viewer só lê as empresas da própria chave;
  admin lê tudo e é o único que inicia OAuth, sincroniza e desconecta.
- **Segredos só em variáveis de ambiente**: Client Secret, chaves e chave
  de criptografia nunca vão para o repositório, para o front ou para o
  chat. `.env` e `data/` estão no `.gitignore`.
- **OAuth seguro**: fluxo oficial authorization code, `state` aleatório de
  32 bytes, uso único, expira em 10 minutos, início só por admin, troca de
  código só no servidor. Senha do LinkedIn nunca passa pelo Sinal.
- **Tokens criptografados em repouso**: AES-256-GCM com
  `TOKEN_ENCRYPTION_KEY`; arquivo com permissão 0600; token nunca é
  devolvido por endpoint nenhum.
- **Validação de entrada**: empresa precisa estar na lista conhecida,
  limite de histórico limitado, corpo máximo de 16 KB, rotas fixas (sem
  caminho montado com entrada do usuário).
- **Rate limit**: 60 req/min por IP+rota; 10 req/min nas rotas de auth.
- **Bloqueio de força bruta**: 5 falhas de login por conta+IP travam por
  15 min (teto de 20 por conta contra ataque distribuído), sem revelar se
  a conta existe; sucesso limpa o par conta+IP. Contador compartilhado no KV
  (atômico via Lua, chave anonimizada por HMAC); memória é só camada se o KV cair.
- **Revogação de sessão**: cada conta tem versão de sessão; desativar ou
  revogar sobe a versão e cookie antigo morre na hora, mesmo assinado.
- **Política de senha**: 12+ caracteres, fora de lista de senhas comuns e
  sem repetir nome ou e-mail da conta; frase longa é bem-vinda.
- **Headers de segurança**: CSP fechada, `X-Frame-Options: DENY`,
  `nosniff`, HSTS, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- **CORS restrito**: só a origem exata do front (`FRONTEND_ORIGIN`).
- **Logs sem segredo**: redação automática de tokens, códigos, chaves e
  Authorization antes de qualquer log; erros genéricos para o cliente.
- **Sem automação de engajamento**: o back-end só lê métricas permitidas;
  nada de curtir, comentar, convidar ou mandar mensagem pelo LinkedIn.
- **Backup criptografado e recuperação testada**: export só para admin
  (`GET /api/backup/export`), envelope AES-256-GCM com checksum SHA-256,
  restauração só por comando do dono com confirmação escrita
  (`backend/src/backup-cli.mjs`), plano em `backend/INCIDENTE.md`.
  Cópia automática para fora do servidor segue aberta.
- **Testes de segurança básicos**: autenticação obrigatória, autorização
  por empresa, state inválido e replay recusados, token fora do arquivo
  em texto puro, redação de logs e rate limit (`npm test`).
- **Teste de invasão no próprio Sinal (30/12/2026)**: suíte
  `backend/test/pentest.test.mjs` com ataques concretos recusados: IP
  forjado no `x-forwarded-for` (vale `x-real-ip`/último item da cadeia),
  chaves especiais (`__proto__`/`constructor`) como cargo, nível ou evento
  de CRM, hash de senha adulterado gigante, sessão forjada/com segmento
  extra/do futuro, outra holding lendo/conectando/exportando backup da
  Micheleto Company (403 até existir isolamento multi-tenant no servidor),
  CSRF com cookie sem JSON ou com Origin estranha, corpo não-objeto,
  sessão roubada sem a senha trocando o autenticador MFA, código MFA com
  replay dentro da janela e state OAuth de um provedor concluindo em outro.
  Relatório CSV também neutraliza fórmula de planilha importada.

## Checklist de produção (antes de expor na internet)

- [ ] Servidor com HTTPS válido; redirect URI do LinkedIn em HTTPS.
- [ ] Variáveis de ambiente no cofre do provedor, nunca em arquivo no repo.
- [ ] `ADMIN_API_KEY` e chaves viewer longas e aleatórias (32+ caracteres).
- [ ] `TOKEN_ENCRYPTION_KEY` guardada separada do disco de dados; backup
      dela em cofre, porque sem ela os tokens não abrem.
- [ ] `TRUST_PROXY=true` somente atrás de proxy confiável.
- [x] Backup criptografado com restauração testada e plano de incidente (`backend/INCIDENTE.md`).
- [ ] Cópia automática do backup para fora do servidor e disco privado com acesso mínimo.
- [ ] Isolamento multi-tenant no servidor (conexões/snapshots por holding
      com CAS no KV) antes de vender para outra holding: hoje outra holding
      recebe 403 nas empresas/conexões da Micheleto Company, por segurança.
- [x] Concorrência entre instâncias serverless nas coleções do KV
      (contas, conexões, snapshots, opt-ins, auditoria): CAS via Lua com
      reaplicação, testado em `backend/test/kv-cas.test.mjs`.
- [x] Dependências vigiadas pelo Dependabot semanal (npm e GitHub Actions,
      `.github/dependabot.yml`); back-end sem dependência externa. Alertas de
      segurança do repositório: ligar nas configurações (passo do dono, grátis).
- [ ] Monitorar logs de `oauth linkedin callback inválido` e `rate_limited`.
- [ ] Rotacionar chaves se alguém sair do projeto ou houver suspeita.
- [ ] Ao crescer: trocar arquivo JSON por Postgres, chaves por usuário com
      hash no banco, e sessão com expiração curta para o front.
- [ ] Solicitar Community Management API ao LinkedIn para analytics da
      página; revisar escopos pedidos (mínimo necessário).
- [x] Política de privacidade, termos e exclusão de conta públicos no site.
