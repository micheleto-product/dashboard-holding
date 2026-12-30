/**
 * Conexão em um toque: o cliente nunca configura nada técnico.
 *
 * Para cada canal existe uma única ação clara, Conectar. A pessoa entra na
 * própria conta, toca em autorizar na tela oficial do canal e volta para o
 * Sinal já conectada. Senha, token e segredo nunca são pedidos ao cliente;
 * a configuração única da plataforma é bastidor do dono do Sinal.
 * Canal sem autorização oficial pronta aparece como em preparação, nunca
 * como conectado.
 */

export type OneTouchConnector = {
  id: string;
  name: string;
  /** O que a pessoa ganha, em linguagem de quem usa. */
  benefit: string;
  /** Permissão pedida, explicada sem jargão. */
  permission: string;
  /** live: botão já abre a tela oficial. prepared: fluxo desenhado, aguardando liberação da plataforma. */
  state: "live" | "prepared";
  preparedNote?: string;
};

export const ONE_TOUCH_CONNECTORS: OneTouchConnector[] = [
  {
    id: "linkedin",
    name: "LinkedIn",
    benefit: "Seguidores, impressões e autoridade do seu perfil e da sua página.",
    permission:
      "O LinkedIn vai pedir para você entrar na sua conta e tocar em autorizar. O Sinal lê só o que você liberar, nunca posta por você e você pode desconectar quando quiser.",
    state: "live",
  },
  {
    id: "meta",
    name: "Instagram e Facebook",
    benefit: "Alcance, engajamento e anúncios da Meta em uma autorização só.",
    permission:
      "A Meta vai pedir para você entrar na sua conta e escolher as páginas e contas que quer liberar. Nada é publicado por você.",
    state: "prepared",
    preparedNote: "Em preparação: falta a liberação do aplicativo do Sinal na Meta.",
  },
  {
    id: "google",
    name: "Google",
    benefit: "Analytics, Search Console, Ads e YouTube com a sua conta Google.",
    permission:
      "O Google vai pedir para você entrar na sua conta e autorizar a leitura dos dados que escolher. Sem senha compartilhada.",
    state: "prepared",
    preparedNote: "Em preparação: falta a verificação do aplicativo do Sinal no Google.",
  },
  {
    id: "tiktok",
    name: "TikTok",
    benefit: "Vídeos, alcance e engajamento da sua conta.",
    permission:
      "O TikTok vai pedir para você entrar na sua conta e autorizar a leitura dos seus números.",
    state: "prepared",
    preparedNote: "Em preparação: falta a liberação do aplicativo do Sinal no TikTok.",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    benefit: "Resumo do Sinal e respostas da IA no WhatsApp, só para quem autorizar receber.",
    permission:
      "A conexão usa o número oficial da empresa aprovado na Meta, nunca o seu número pessoal, e cada pessoa autoriza receber antes.",
    state: "prepared",
    preparedNote: "Em preparação: falta conta, número e custo aprovados na Meta.",
  },
];

/** Só aceita mandar a pessoa para a tela oficial do LinkedIn. */
export function isLinkedInAuthorizeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "www.linkedin.com" &&
      url.pathname === "/oauth/v2/authorization" &&
      url.searchParams.get("response_type") === "code" &&
      Boolean(url.searchParams.get("state"))
    );
  } catch {
    return false;
  }
}

export type LinkedInConnectionStatus = {
  configured: boolean;
  connected: boolean;
  memberName: string | null;
  tokenExpiresAt: string | null;
};

export function linkedInStatusLabel(status: LinkedInConnectionStatus | null): {
  label: string;
  tone: "success" | "warning" | "neutral";
  detail: string;
} {
  if (!status)
    return {
      label: "Verificando conexão",
      tone: "neutral",
      detail: "Conferindo se o LinkedIn já está ligado ao Sinal.",
    };
  if (status.connected)
    return {
      label: "Conectado",
      tone: "success",
      detail: status.memberName
        ? `Conta de ${status.memberName} ligada ao Sinal. Você pode reconectar ou desconectar quando quiser.`
        : "Conta ligada ao Sinal. Você pode reconectar ou desconectar quando quiser.",
    };
  if (!status.configured)
    return {
      label: "Ativação pendente",
      tone: "warning",
      detail:
        "Falta concluir a ativação única da plataforma pelo dono do Sinal. Depois disso, conectar é um toque: entrar no LinkedIn e autorizar.",
    };
  return {
    label: "Não conectado",
    tone: "neutral",
    detail:
      "Um toque: você entra no LinkedIn, autoriza e volta para cá já conectado. Sem senha compartilhada.",
  };
}
