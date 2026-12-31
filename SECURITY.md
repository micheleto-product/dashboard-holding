# Segurança do Sinal

O Sinal guarda dados de marketing de empresas. Segurança aqui é trabalho
contínuo, não promessa absoluta: nenhum sistema é inviolável, e riscos
restantes são registrados no `roadmap.md` em vez de escondidos.

## Como reportar uma falha

Achou uma vulnerabilidade? Não abra issue pública com detalhes nem explore
dados de outras pessoas. Escreva para o contato publicado em
`/.well-known/security.txt` no site oficial
(https://sinal-tawny.vercel.app/.well-known/security.txt), contando:

- o que você encontrou e onde;
- como reproduzir, com o mínimo de acesso necessário;
- o impacto que você enxerga.

A leitura e a resposta são feitas pelo dono do produto, sem prazo garantido
nesta fase. Se a falha envolver dado pessoal de terceiros, pare de acessar,
não copie o dado e avise no mesmo e-mail.

## O que já protege o produto

- Login com senha forte, bloqueio progressivo de tentativas e MFA por
  aplicativo autenticador sem custo, com códigos de recuperação de uso único.
- Sessões revogáveis, troca de senha e encerramento de sessões em outros
  aparelhos exigindo senha atual e MFA quando ativo.
- Conexões com plataformas só por OAuth oficial, somente leitura, sem senha,
  token ou segredo do cliente digitado no Sinal.
- Backup criptografado, exportação dos próprios dados (LGPD), exclusão de
  conta e trilha de auditoria das ações sensíveis.
- Dependências vigiadas pelo Dependabot (`.github/dependabot.yml`), com
  revisão humana antes de qualquer atualização entrar.

## Versão suportada

Só a versão em produção a partir da branch `main` recebe correções. Cópias
antigas, forks e a reserva de apresentação não são ambientes suportados para
dado real.

## Riscos conhecidos e abertos

- Isolamento multi-tenant completo ainda não existe: outra holding segue
  bloqueada (403) até o isolamento ser fechado no servidor.
- A cópia automática do backup para fora do servidor depende de um destino
  aprovado pelo dono; por ora o backup é baixado pela tela.
- Quem controla o servidor ou o armazenamento pode adulterar registros;
  a trilha de auditoria é prova operacional, não forense.
