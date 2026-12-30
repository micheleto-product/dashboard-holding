/* Sinal service worker — instalabilidade e offline honesto.
 *
 * Regra do produto: dado de marketing e sessão nunca são cacheados.
 * Navegação é network-first; sem rede, mostra a página offline em vez de
 * número velho. API, login e qualquer resposta autenticada passam direto.
 * Só a casca pública mínima (offline, ícone, manifest) fica em cache.
 */
const CACHE = "sinal-shell-v2";
const SHELL = ["offline.html", "icon.svg", "icon-192.png", "icon-512.png", "manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((path) => new URL(path, self.registration.scope))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        const offline = await cache.match(new URL("offline.html", self.registration.scope));
        return (
          offline ??
          new Response("Sinal sem conexão. Recarregue quando a rede voltar.", {
            status: 503,
            headers: { "content-type": "text/plain; charset=utf-8" },
          })
        );
      }),
    );
    return;
  }

  // Casca pública: cache-first com atualização em segundo plano.
  const shellPath = SHELL.find((path) => url.pathname.endsWith(`/${path}`));
  if (shellPath) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const refresh = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached);
        return cached ?? refresh;
      }),
    );
  }
  // Todo o resto (assets do app, API, auth): rede, sem cache.
});
