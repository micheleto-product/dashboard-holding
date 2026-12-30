import { Check, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  detectInstallPlatform,
  installInstructions,
  isStandaloneDisplay,
  type BeforeInstallPromptEvent,
  type InstallPlatform,
} from "@/lib/bi/pwa";
import { cn } from "@/lib/utils";
import { SinalMark } from "./sinal-logo";

/**
 * Baixar app do Sinal: instala o PWA direto do navegador.
 *
 * Quando o navegador oferece a instalação (beforeinstallprompt, Android e
 * desktop), um toque abre a confirmação dele. Quando não oferece, como no
 * iPhone, o toque abre a instrução curta da plataforma. Já instalado
 * (janela standalone ou appinstalled), o botão vira "Instalado".
 */

function readInstalled(): boolean {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia?.("(display-mode: standalone)");
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return isStandaloneDisplay(media?.matches ?? false, iosStandalone);
}

export function useInstallApp() {
  const installPrompt = useRef<BeforeInstallPromptEvent | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>("other");
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  useEffect(() => {
    setInstalled(readInstalled());
    setPlatform(detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints));

    const media = window.matchMedia?.("(display-mode: standalone)");
    const onDisplayChange = () => setInstalled(readInstalled());
    media?.addEventListener?.("change", onDisplayChange);

    const onBeforeInstallPrompt = (event: Event) => {
      // Guarda o convite do navegador para o toque no Baixar app.
      event.preventDefault();
      installPrompt.current = event as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onAppInstalled = () => {
      installPrompt.current = null;
      setCanInstall(false);
      setInstalled(true);
      setInstructionsOpen(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      media?.removeEventListener?.("change", onDisplayChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const baixarApp = async () => {
    if (installed) {
      setInstructionsOpen(true);
      return;
    }
    const promptEvent = installPrompt.current;
    if (!promptEvent) {
      setInstructionsOpen(true);
      return;
    }
    // O convite do navegador só vale uma vez; depois dele, instrução curta.
    installPrompt.current = null;
    setCanInstall(false);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } catch {
      setInstructionsOpen(true);
    }
  };

  return { canInstall, installed, platform, instructionsOpen, setInstructionsOpen, baixarApp };
}

export function InstallInstructionsDialog({
  installed,
  platform,
  open,
  onOpenChange,
}: {
  installed: boolean;
  platform: InstallPlatform;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const instructions = installInstructions(platform);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl">
        <DialogHeader className="text-left">
          <div className="mb-1 flex items-center gap-3">
            <SinalMark className="size-11 rounded-xl" label="Sinal" />
            <DialogTitle>{installed ? "Sinal instalado" : "Baixar o Sinal"}</DialogTitle>
          </div>
          <DialogDescription>
            {installed
              ? "O Sinal já está instalado neste aparelho e abre pelo ícone, como app."
              : "Instala direto do navegador, sem loja. Depois ele abre pelo ícone, como app."}
          </DialogDescription>
        </DialogHeader>
        {!installed &&
          instructions.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="mb-2 text-sm font-semibold">{group.title}</h3>
              <ol className="grid gap-2">
                {group.steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2.5 text-sm">
                    <span className="bg-brand-gradient flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-[#07182e]">
                      {index + 1}
                    </span>
                    <span className="min-w-0 pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Mesmo Baixar app fora do menu inferior, para a tela de entrada: quem
 * chega pelo link vê como instalar antes mesmo de entrar na conta.
 */
export function InstallAppButton({ className }: { className?: string }) {
  const { canInstall, installed, platform, instructionsOpen, setInstructionsOpen, baixarApp } =
    useInstallApp();
  return (
    <>
      <button
        type="button"
        onClick={baixarApp}
        aria-label={installed ? "Sinal já instalado neste aparelho" : "Baixar app do Sinal"}
        aria-haspopup={installed || !canInstall ? "dialog" : undefined}
        data-install-state={installed ? "installed" : canInstall ? "prompt" : "instructions"}
        className={cn(
          "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          installed ? "bg-success-soft text-success" : "bg-brand-gradient text-[#07182e]",
          className,
        )}
      >
        {installed ? (
          <Check className="size-5 shrink-0" aria-hidden="true" />
        ) : (
          <Download className="size-5 shrink-0" aria-hidden="true" />
        )}
        {installed ? "App instalado" : "Baixar app"}
      </button>
      <InstallInstructionsDialog
        installed={installed}
        platform={platform}
        open={instructionsOpen}
        onOpenChange={setInstructionsOpen}
      />
    </>
  );
}
