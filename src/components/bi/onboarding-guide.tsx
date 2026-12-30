import { useEffect, useState } from "react";
import { Building2, Check, Link2, RotateCcw, SkipForward, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { LinkedInConnect } from "./linkedin-connect";
import {
  canCompleteStep,
  DEFAULT_ONBOARDING,
  MICHELETO_GROWTH_ACCOUNTS,
  ONBOARDING_STEPS,
  ONBOARDING_STORAGE_KEY,
  onboardingProgress,
  parseOnboarding,
  toggleStep,
  type OnboardingState,
  type OnboardingStepId,
} from "@/lib/bi/onboarding";

const STEP_ICONS: Record<OnboardingStepId, typeof Building2> = {
  holding: Building2,
  empresas: Sparkles,
  contas: Link2,
};

/**
 * Tutorial de boas-vindas em cards: breve, com pular e rever.
 * Começa zerado, sem número, e só a primeira empresa pré-preenchida.
 */
export function OnboardingGuide() {
  const [state, setState] = useState<OnboardingState>(DEFAULT_ONBOARDING);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      setState(parseOnboarding(window.localStorage.getItem(ONBOARDING_STORAGE_KEY)));
    } catch {
      setState(DEFAULT_ONBOARDING);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Sem armazenamento no aparelho, o tutorial só não lembra onde parou.
    }
  }, [state, loaded]);

  const progress = onboardingProgress(state);
  const finished = progress === 100;

  if (state.skipped || finished) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
        <p className="text-sm text-muted-foreground">
          {finished
            ? "Sua casa está montada. Agora é conectar as contas e deixar o dado real falar."
            : "Tutorial guardado. Ele volta quando você quiser, sem perder o que já fez."}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setState((s) => ({ ...s, skipped: false, completedSteps: finished ? [] : s.completedSteps }))}
        >
          <RotateCcw /> Rever tutorial
        </Button>
      </div>
    );
  }

  return (
    <section aria-label="Tutorial de boas-vindas" className="rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Bem-vindo ao Sinal</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            Três passos e a sua leitura de Growth começa de verdade
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Sem número inventado e sem tela cheia de gráfico vazio. Você monta a estrutura, conecta
            as contas oficiais e o Sinal passa a mostrar só o que é real, com a fonte do lado.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setState((s) => ({ ...s, skipped: true }))}>
          <SkipForward /> Pular por agora
        </Button>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Progress value={progress} className="h-2 flex-1" aria-label={`Progresso do tutorial: ${progress}%`} />
        <span className="num text-xs text-muted-foreground">{progress}%</span>
      </div>

      <ol className="mt-4 grid gap-3 lg:grid-cols-3">
        {ONBOARDING_STEPS.map((step, index) => {
          const Icon = STEP_ICONS[step.id];
          const done = state.completedSteps.includes(step.id);
          return (
            <li key={step.id} className="flex min-w-0 flex-col rounded-lg border bg-background p-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
                <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  Passo {index + 1} de 3
                </p>
                {done && (
                  <Badge variant="success" className="ml-auto">
                    <Check className="mr-1 size-3" /> Feito
                  </Badge>
                )}
              </div>
              <h3 className="mt-3 text-sm font-semibold">{step.title}</h3>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">{step.story}</p>

              {step.id === "holding" && (
                <div className="mt-3 space-y-1.5">
                  <Label htmlFor="onboarding-holding" className="text-xs">
                    Nome da holding
                  </Label>
                  <Input
                    id="onboarding-holding"
                    value={state.holdingName}
                    onChange={(e) => setState((s) => ({ ...s, holdingName: e.target.value }))}
                  />
                </div>
              )}
              {step.id === "empresas" && (
                <div className="mt-3 space-y-1.5">
                  <Label htmlFor="onboarding-brand" className="text-xs">
                    Primeira empresa ou marca
                  </Label>
                  <Input
                    id="onboarding-brand"
                    value={state.brands[0] ?? ""}
                    onChange={(e) =>
                      setState((s) => ({ ...s, brands: [e.target.value, ...s.brands.slice(1)] }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    Só ela por ora. As outras entram depois, uma de cada vez.
                  </p>
                </div>
              )}
              {step.id === "contas" && (
                <ul className="mt-3 space-y-2">
                  {MICHELETO_GROWTH_ACCOUNTS.slice(0, 4).map((account) => (
                    <li key={account.id} className="text-xs">
                      <span className="font-medium">{account.name}</span>
                      <span className="block text-muted-foreground">{account.statusLabel}</span>
                    </li>
                  ))}
                  <li className="text-xs text-muted-foreground">
                    E mais {MICHELETO_GROWTH_ACCOUNTS.length - 4} contas na lista completa abaixo,
                    cada uma com o que falta para conectar.
                  </li>
                </ul>
              )}

              <Button
                className="mt-4"
                variant={done ? "outline" : "default"}
                size="sm"
                disabled={!done && !canCompleteStep(state, step.id)}
                onClick={() => setState((s) => toggleStep(s, step.id))}
              >
                {done ? "Desmarcar" : "Marcar como feito"}
              </Button>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">
          Contas da {state.brands[0]?.trim() || "primeira empresa"} que faltam conectar
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Enquanto a conta não estiver conectada, ela fica sem número aqui. Quando conectar, o dado
          real entra com a fonte identificada.
        </p>
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {MICHELETO_GROWTH_ACCOUNTS.map((account) => (
            <li key={account.id} className="min-w-0 rounded-md border bg-background p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{account.name}</span>
                <Badge variant={account.status === "criar-e-aprovar" ? "warning" : "neutral"}>
                  Sem número · não conectado ao Sinal
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{account.why}</p>
              <p className="mt-1 text-xs font-medium">{account.statusLabel}</p>
              {account.id === "linkedin" && (
                <div className="mt-3">
                  <LinkedInConnect compact />
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
