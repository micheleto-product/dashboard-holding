/**
 * WhatsApp no Sinal: base oficial preparada, ainda não conectado.
 *
 * O caminho é só o WhatsApp Business Platform (Meta Cloud API), com conta
 * e número aprovados por Guilherme e custo por conversa aceito por ele.
 * Nunca o WhatsApp pessoal, nunca automação de número pessoal, nunca spam
 * e nunca resposta com número inventado: a IA responde com dado real do
 * escopo autorizado ou encaminha para um humano.
 */
export const WHATSAPP_CONNECTOR = {
  id: "whatsapp",
  name: "WhatsApp Business",
  statusLabel: "Preparado · não conectado",
  statusDetail:
    "Base oficial pronta no servidor (webhook assinado, opt-in por empresa/canal, janela de 24h, template fora da janela, auditoria mascarada e fallback humano), aguardando conta e número WhatsApp Business aprovados",
  currentSource:
    "Nenhuma conta conectada ainda; exportação PNG/PDF para WhatsApp já funciona no Relatório",
  nextStep:
    "Próximo passo: Guilherme aprova conta WhatsApp Business, número que não seja o pessoal e custo por conversa na Meta; depois cadastrar webhook, aprovar template em pt-BR e registrar os primeiros opt-ins.",
  safeguards: [
    "Só API oficial da Meta, nunca o WhatsApp pessoal",
    "Opt-in explícito por telefone, com escopo de empresa e canal",
    "SAIR, PARAR ou CANCELAR revoga na hora",
    "Texto livre só na janela de 24h; fora dela, só template aprovado",
    "Resposta só com dado real do escopo ou fallback humano, sem número inventado",
  ],
  checklist: [
    "Conta WhatsApp Business e número dedicado aprovados na Meta",
    "Custo por conversa aceito por Guilherme antes de ligar envio",
    "Webhook cadastrado e template em pt-BR aprovado",
    "Variáveis salvas no servidor, nunca no chat nem no navegador",
    "Primeiros opt-ins registrados com empresa e canal de cada pessoa",
  ],
} as const;
