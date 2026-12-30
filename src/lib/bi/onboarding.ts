/**
 * Onboarding guiado do Sinal.
 *
 * Começa zerado de propósito: nenhuma empresa além da primeira, nenhum
 * número e nenhuma conta fingida como conectada. Número só aparece depois
 * que a conta real estiver conectada e trouxer dado de verdade; até lá a
 * tela mostra o caminho, não um zero disfarçado de resultado.
 */

export type OnboardingStepId = "holding" | "empresas" | "contas";

export type OnboardingState = {
  holdingName: string;
  /** Empresas/marcas criadas no passo 2. Começa só com a primeira. */
  brands: string[];
  completedSteps: OnboardingStepId[];
  skipped: boolean;
};

export const ONBOARDING_STORAGE_KEY = "sinal-onboarding-v1";

export const DEFAULT_ONBOARDING: OnboardingState = {
  holdingName: "Micheleto Company",
  brands: ["Micheleto Growth"],
  completedSteps: [],
  skipped: false,
};

export const ONBOARDING_STEPS: {
  id: OnboardingStepId;
  title: string;
  /** Explicação curta, na linguagem de quem vai usar, sem jargão. */
  story: string;
}[] = [
  {
    id: "holding",
    title: "Crie a sua holding",
    story:
      "Pense na holding como a casa. É ela que guarda todas as suas empresas e decide quem pode ver o quê. Você cria uma vez e depois só adiciona as marcas dentro dela.",
  },
  {
    id: "empresas",
    title: "Adicione as suas empresas e marcas",
    story:
      "Cada empresa ou marca ganha o seu espaço, com os números dela separados. Comece por uma só, a que você acompanha toda semana. As outras entram quando fizerem sentido, sem pressa.",
  },
  {
    id: "contas",
    title: "Conecte as contas para ver dado real",
    story:
      "Aqui está o combinado: sem conta conectada, sem número. O Sinal não inventa resultado nem mostra zero como se fosse verdade. Você conecta a conta oficial de cada canal e aí sim o número aparece, com a fonte do lado.",
  },
];

export type AccountToConnect = {
  id: string;
  name: string;
  /** Para que serve, em uma frase que qualquer pessoa entende. */
  why: string;
  status: "existe-falta-conectar" | "confirmar-se-existe" | "criar-e-aprovar";
  statusLabel: string;
};

/**
 * Contas da Micheleto Growth, a primeira empresa do teste.
 * Status honesto: o que já existe e só falta ligar no Sinal, o que precisa
 * confirmar se já existe e o que ainda precisa ser criado/aprovado.
 */
export const MICHELETO_GROWTH_ACCOUNTS: AccountToConnect[] = [
  {
    id: "linkedin",
    name: "LinkedIn pessoal",
    why: "É onde a sua autoridade aparece: seguidores, impressões e quem viu o seu perfil.",
    status: "existe-falta-conectar",
    statusLabel: "Já existe · falta conectar a API oficial ao Sinal",
  },
  {
    id: "instagram",
    name: "Instagram @micheleto.growth",
    why: "Alcance e engajamento da marca pessoal, para saber o que o público realmente assiste.",
    status: "existe-falta-conectar",
    statusLabel: "Já existe · falta conectar ao Sinal",
  },
  {
    id: "facebook",
    name: "Facebook",
    why: "A mesma leitura do Instagram, no canal onde parte do público ainda está.",
    status: "existe-falta-conectar",
    statusLabel: "Já existe · falta conectar ao Sinal",
  },
  {
    id: "whatsapp-business",
    name: "WhatsApp Business",
    why: "Resumo do Sinal e respostas da IA direto no WhatsApp, só para quem autorizar receber.",
    status: "criar-e-aprovar",
    statusLabel: "Criar e aprovar na Meta · número próprio, nunca o pessoal",
  },
  {
    id: "meta-ads",
    name: "Meta Ads",
    why: "Quanto foi investido em anúncio e o que voltou, sem depender de planilha manual.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar se a conta de anúncios já existe",
  },
  {
    id: "ga4",
    name: "Google Analytics 4",
    why: "Quem entrou no site, de onde veio e o que fez lá dentro.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar se a propriedade já existe",
  },
  {
    id: "search-console",
    name: "Google Search Console",
    why: "Como o Google enxerga o site: buscas, cliques e posição.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar se o site já está verificado",
  },
  {
    id: "google-ads",
    name: "Google Ads",
    why: "Investimento e resultado das campanhas de busca, lado a lado com os outros canais.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar se a conta já existe",
  },
  {
    id: "tiktok",
    name: "TikTok",
    why: "Vídeos, alcance e engajamento, se esse canal entrar na estratégia.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar se a conta já existe",
  },
  {
    id: "youtube",
    name: "YouTube",
    why: "Audiência dos vídeos longos e o que eles trazem de volta para a marca.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar se o canal já existe",
  },
  {
    id: "crm",
    name: "CRM",
    why: "É daqui que sai a receita conferida. Sem CRM, o Sinal mostra o funil sem fingir venda.",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar qual CRM será a fonte de receita",
  },
];

export function onboardingProgress(state: OnboardingState): number {
  const done = ONBOARDING_STEPS.filter((s) => state.completedSteps.includes(s.id)).length;
  return Math.round((done / ONBOARDING_STEPS.length) * 100);
}

export function toggleStep(state: OnboardingState, step: OnboardingStepId): OnboardingState {
  const completedSteps = state.completedSteps.includes(step)
    ? state.completedSteps.filter((s) => s !== step)
    : [...state.completedSteps, step];
  return { ...state, completedSteps };
}

/** Passo só pode ser concluído com o nome preenchido; vazio não vira cadastro. */
export function canCompleteStep(state: OnboardingState, step: OnboardingStepId): boolean {
  if (step === "holding") return state.holdingName.trim().length >= 2;
  if (step === "empresas") return state.brands.some((b) => b.trim().length >= 2);
  return true;
}

export function parseOnboarding(raw: string | null): OnboardingState {
  if (!raw) return DEFAULT_ONBOARDING;
  try {
    const data = JSON.parse(raw) as Partial<OnboardingState>;
    const brands = Array.isArray(data.brands)
      ? data.brands.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
      : [];
    const validSteps = ONBOARDING_STEPS.map((s) => s.id);
    return {
      holdingName:
        typeof data.holdingName === "string" && data.holdingName.trim()
          ? data.holdingName
          : DEFAULT_ONBOARDING.holdingName,
      brands: brands.length ? brands : [...DEFAULT_ONBOARDING.brands],
      completedSteps: Array.isArray(data.completedSteps)
        ? data.completedSteps.filter((s): s is OnboardingStepId => validSteps.includes(s as OnboardingStepId))
        : [],
      skipped: data.skipped === true,
    };
  } catch {
    return DEFAULT_ONBOARDING;
  }
}
