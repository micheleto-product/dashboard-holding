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
  /** Uma informação curta, no máximo uma linha. */
  info: string;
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
    info: "Perfil e página",
    status: "existe-falta-conectar",
    statusLabel: "Não conectado",
  },
  {
    id: "instagram",
    name: "Instagram @micheleto.growth",
    info: "Alcance e engajamento",
    status: "existe-falta-conectar",
    statusLabel: "Não conectado",
  },
  {
    id: "facebook",
    name: "Facebook",
    info: "Página e engajamento",
    status: "existe-falta-conectar",
    statusLabel: "Não conectado",
  },
  {
    id: "whatsapp-business",
    name: "WhatsApp Business",
    info: "Resumo e atendimento",
    status: "criar-e-aprovar",
    statusLabel: "Criar e aprovar",
  },
  {
    id: "meta-ads",
    name: "Meta Ads",
    info: "Campanhas e investimento",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar conta",
  },
  {
    id: "ga4",
    name: "Google Analytics 4",
    info: "Sessões e conversões",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar propriedade",
  },
  {
    id: "search-console",
    name: "Google Search Console",
    info: "Buscas e cliques",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar site",
  },
  {
    id: "google-ads",
    name: "Google Ads",
    info: "Campanhas de busca",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar conta",
  },
  {
    id: "tiktok",
    name: "TikTok",
    info: "Vídeos e engajamento",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar conta",
  },
  {
    id: "youtube",
    name: "YouTube",
    info: "Vídeos e audiência",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar canal",
  },
  {
    id: "crm",
    name: "CRM",
    info: "Funil e receita",
    status: "confirmar-se-existe",
    statusLabel: "Confirmar CRM",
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
        ? data.completedSteps.filter((s): s is OnboardingStepId =>
            validSteps.includes(s as OnboardingStepId),
          )
        : [],
      skipped: data.skipped === true,
    };
  } catch {
    return DEFAULT_ONBOARDING;
  }
}
