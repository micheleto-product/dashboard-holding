import { createHandler } from "./app.mjs";
import { loadConfig } from "./config.mjs";
import { createStore } from "./store.mjs";

/**
 * Ponte Fetch (Request/Response) -> handler Node do back-end.
 * Usada pela rota de servidor do TanStack Start (src/routes/api/$.ts),
 * que é o que o Nitro publica na Vercel no mesmo deploy do front.
 * Segredos só das variáveis de ambiente; nada de segredo no código.
 */
let handler = null;
function getHandler() {
  if (!handler) {
    const config = loadConfig();
    handler = createHandler({ config, store: createStore(config) });
  }
  return handler;
}

export async function handleFetch(request) {
  const url = new URL(request.url);
  // Teto de corpo também no caminho Vercel, antes de bufferizar tudo.
  let body = null;
  if (!["GET", "HEAD"].includes(request.method)) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request.body ?? []) {
      size += chunk.length;
      if (size > 16_384) {
        return new Response(JSON.stringify({ ok: false, error: "body_too_large" }), {
          status: 413,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
      chunks.push(Buffer.from(chunk));
    }
    body = Buffer.concat(chunks);
  }
  const headers = {};
  request.headers.forEach((value, key) => { headers[key] = value; });
  const req = {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    socket: { remoteAddress: "vercel" }, // IP real sai de clientIp (x-real-ip/último XFF), nunca do 1º XFF forjável
    async *[Symbol.asyncIterator]() { if (body?.length) yield body; },
  };
  let status = 200;
  let responseHeaders = {};
  let responseBody = "";
  const res = {
    headersSent: false,
    writeHead(code, hdrs = {}) { status = code; responseHeaders = hdrs; this.headersSent = true; },
    end(chunk = "") { responseBody = typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"); },
  };
  await getHandler()(req, res);
  return new Response(status === 204 ? null : responseBody, { status, headers: responseHeaders });
}
