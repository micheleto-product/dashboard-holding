# Plano de incidente e recuperação do Sinal

Sem promessa de segurança absoluta. Este plano existe para responder
rápido e sem improviso quando algo der errado. Custo: zero. Tudo aqui usa
o que já existe: Vercel, GitHub, Upstash KV gratuito e o backup
criptografado do próprio Sinal.

## Backup (rotina)

- Exportar: logado como admin, `GET /api/backup/export` baixa
  `sinal-backup-AAAA-MM-DD.json`, ou pelo comando do dono:
  `node backend/src/backup-cli.mjs export <arquivo.json>`.
- O arquivo sai criptografado (AES-256-GCM) com checksum. Contas,
  conexões OAuth, snapshots, opt-ins e auditoria do WhatsApp entram;
  bloqueio de login não entra, é transitório.
- Guardar o arquivo fora da Vercel e do GitHub (nunca no repositório),
  em dois lugares diferentes. A chave `TOKEN_ENCRYPTION_KEY` fica
  separada do arquivo: sem ela o backup não abre; com ela, qualquer um
  abre. Quem tem os dois tem os dados.
- Conferir sem restaurar: `node backend/src/backup-cli.mjs verify <arquivo.json>`.
- Frequência sugerida: semanal e antes de qualquer mudança grande.
  Automatizar a cópia para fora do servidor segue aberto: hoje o export
  é manual, então backup velho é risco conhecido, não escondido.

## Restaurar (recuperação)

1. Exportar o estado atual antes, mesmo quebrado, para não perder a
   última versão.
2. `node backend/src/backup-cli.mjs verify <arquivo.json>` precisa
   passar. Checksum errado ou chave errada param aqui, sem tocar em nada.
3. `node backend/src/backup-cli.mjs restore <arquivo.json> --confirm RESTAURAR`
   substitui as coleções atuais pelas do backup.
4. Entrar no Sinal, conferir contas e conexões por empresa e, se algum
   token não abrir, reconectar a conta em um toque. Token revogado na
   plataforma não volta com backup: reconectar é o caminho.
5. Trocar senhas das contas admin se houver qualquer suspeita de
   vazamento e revogar sessões (desativar/reativar ou subir a versão de
   sessão mata cookie antigo).

## Se suspeitar de invasão ou vazamento

1. **Conter**: trocar `ADMIN_API_KEY`, `SESSION_SECRET` e os segredos
   OAuth das plataformas na Vercel e redeployar. Sessões antigas morrem
   com o `SESSION_SECRET` novo.
2. **Revogar**: desconectar Google, Meta, TikTok, LinkedIn e CRM por
   empresa na tela Conectar contas, o que revoga o token na plataforma
   quando ela permite. Rotacionar a chave do webhook do CRM.
3. **Preservar prova**: baixar logs da Vercel do período, sem apagar
   nada. Logs do Sinal já saem sem segredo por redação automática.
4. **Avaliar**: quais contas e empresas foram afetadas, se houve leitura
   de dado pessoal e se a LGPD pede comunicação à ANPD e aos titulares
   (prazo de referência: 3 dias úteis após conhecer o incidente).
5. **Recuperar**: restaurar o último backup íntegro anterior ao
   incidente, reconectar contas e só então reabrir o acesso.
6. **Registrar**: escrever o que aconteceu, quando, o que vazou ou não
   vazou e o que mudou depois. Sem registro, o próximo incidente repete
   o mesmo erro.

## Checklist de segurança, estado honesto

Fechado: MFA por autenticador sem custo (troca exige senha atual e
código anti-replay), bloqueio de login compartilhado no KV, privacidade,
termos, exclusão de conta, security.txt, backup criptografado com
restauração testada, teste de invasão no próprio Sinal
(`backend/test/pentest.test.mjs`, 30/12/2026) e este plano.

Aberto: cópia automática do backup para fora do servidor, isolamento
multi-tenant no servidor antes de vender para outra holding (hoje 403
fail-closed), CAS no KV para escrita concorrente entre instâncias, conta
e taxas das lojas (Guilherme), analytics do LinkedIn (Community
Management API) e ativação única das plataformas gratuitas pelo dono.
Sem promessa de segurança absoluta: risco restante é o desta lista.
