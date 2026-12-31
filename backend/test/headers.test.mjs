// Regressão dos cabeçalhos de segurança publicados (vercel.json).
// Se um cabeçalho sumir ou enfraquecer numa edição, este teste falha
// antes de ir ao ar. Não prova o ao vivo: a conferência do endereço
// publicado continua sendo feita a cada ciclo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const vercel = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
const rule = vercel.headers.find((r) => r.source === "/(.*)");
const headers = Object.fromEntries(rule.headers.map((h) => [h.key, h.value]));

test("cabeçalhos de segurança presentes e fortes em todas as rotas", () => {
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.match(headers["Strict-Transport-Security"], /max-age=31536000/);
  assert.match(headers["Strict-Transport-Security"], /includeSubDomains/);
  assert.equal(headers["Cross-Origin-Opener-Policy"], "same-origin");
  assert.equal(headers["X-Permitted-Cross-Domain-Policies"], "none");
  const csp = headers["Content-Security-Policy"];
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /connect-src 'self'/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  const permissions = headers["Permissions-Policy"];
  assert.match(permissions, /camera=\(\)/);
  assert.match(permissions, /geolocation=\(\)/);
});
