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
