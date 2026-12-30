/**
 * Registro do service worker do Sinal (instalabilidade PWA/lojas).
 * Só em produção, contexto seguro e navegador com suporte; falha de
 * registro nunca quebra o app. O worker (public/sw.js) não cacheia dado
 * nem sessão: navegação network-first e página offline honesta.
 */
export interface PwaEnv {
  prod: boolean;
  secureContext: boolean;
  hasServiceWorker: boolean;
  baseUrl: string;
}

export function shouldRegisterServiceWorker(env: PwaEnv): boolean {
  return env.prod && env.secureContext && env.hasServiceWorker;
}

export function serviceWorkerUrl(baseUrl: string): string {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${base}sw.js`;
}

/** Evento que o Chrome/Android dispara quando o Sinal pode ser instalado. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallPlatform = "ios" | "android" | "other";

/**
 * Plataforma só para a instrução curta de instalação. iPad recente se
 * apresenta como Mac no user agent, então toque múltiplo desempata.
 */
export function detectInstallPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  if (/android/i.test(userAgent)) return "android";
  return "other";
}

/** Já instalado: janela standalone (Android/desktop) ou o sinal do iOS. */
export function isStandaloneDisplay(standaloneMedia: boolean, iosStandalone?: boolean): boolean {
  return standaloneMedia || iosStandalone === true;
}

export interface InstallInstructions {
  title: string;
  steps: string[];
}

/** Instrução curta quando o navegador não oferece a instalação em um toque. */
export function installInstructions(platform: InstallPlatform): InstallInstructions[] {
  const ios: InstallInstructions = {
    title: "No iPhone ou iPad",
    steps: [
      "Toque em Compartilhar no navegador.",
      "Escolha “Adicionar à Tela de Início”.",
      "Confirme em Adicionar. O Sinal abre pelo ícone, como app.",
    ],
  };
  const android: InstallInstructions = {
    title: "No Android",
    steps: [
      "Abra o menu do navegador, nos três pontos.",
      "Toque em “Instalar app” ou “Adicionar à tela inicial”.",
      "Confirme. O Sinal abre pelo ícone, como app.",
    ],
  };
  if (platform === "ios") return [ios];
  if (platform === "android") return [android];
  return [android, ios];
}

export function registerServiceWorker(): void {
  if (typeof window === "undefined") return;
  const env: PwaEnv = {
    prod: import.meta.env.PROD,
    secureContext: window.isSecureContext,
    hasServiceWorker: "serviceWorker" in navigator,
    baseUrl: import.meta.env.BASE_URL,
  };
  if (!shouldRegisterServiceWorker(env)) return;
  const register = () => {
    navigator.serviceWorker
      .register(serviceWorkerUrl(env.baseUrl), { scope: env.baseUrl })
      .catch(() => {
        // Sem service worker o Sinal segue normal no navegador.
      });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
