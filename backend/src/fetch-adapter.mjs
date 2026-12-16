import { createHandler } from "./app.mjs";
import { loadConfig } from "./config.mjs";
import { Store } from "./store.mjs";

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
    handler = createHandler({ config, store: new Store(config.dataDir, config.tokenEncryptionKey) });
  }
  return handler;
}

export async function handleFetch(request) {
  const url = new URL(request.url);
  const body = ["GET", "HEAD"].includes(request.method) ? null : Buffer.from(await request.arrayBuffer());
  const headers = {};
  request.headers.forEach((value, key) => { headers[key] = value; });
  const req = {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    socket: { remoteAddress: headers["x-forwarded-for"]?.split(",")[0]?.trim() || "vercel" },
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
