/**
 * Trilha de auditoria de segurança do Sinal: quem fez o quê nas ações
 * sensíveis (login, senha, MFA, sessões, contas, backup, exportação e
 * desconexão de plataformas). Serve para o dono conferir o que aconteceu
 * na holding e para responder a incidente sem depender de log de servidor.
 *
 * Regras: nunca guarda senha, código, token ou segredo; IP sai mascarado
 * (último bloco fora); textos são curtos e sanitizados; a lista é limitada
 * às últimas 500 ações e entra no backup criptografado. Leitura só para
 * administrador/coadministrador. Sem promessa de segurança absoluta: quem
 * tem acesso ao servidor/KV pode adulterar a trilha, por isso ela é prova
 * operacional, não prova forense.
 */
export const SECURITY_AUDIT_LIMIT = 500;

const ACTION_RE = /^[a-z][a-z0-9-]{1,60}$/;

/** Mascara o IP: IPv4 perde o último bloco, IPv6 fica só com o prefixo. */
export function maskIp(ip) {
  const raw = String(ip || "").trim().replace(/^::ffff:/, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) return `${raw.split(".").slice(0, 3).join(".")}.•••`;
  if (raw.includes(":")) return `${raw.split(":").slice(0, 3).join(":")}::•••`;
  return null;
}

const cleanText = (value, max) => {
  if (value == null) return null;
  const text = String(value).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
  return text || null;
};

/** Monta uma linha da trilha já sanitizada. Ação fora do padrão vira null. */
export function securityAuditEntry({ action, actor, target, detail, ip } = {}, now = new Date()) {
  if (!ACTION_RE.test(String(action || ""))) return null;
  return {
    at: now.toISOString(),
    action,
    actor: cleanText(actor, 120),
    target: cleanText(target, 160),
    detail: cleanText(detail, 160),
    ip: maskIp(ip),
  };
}

/** Valida/sanitiza a lista guardada; linha inválida sai, nunca quebra a leitura. */
export function validateSecurityAudit(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const at = cleanText(entry.at, 40);
      if (!at || Number.isNaN(Date.parse(at))) return null;
      const clean = securityAuditEntry(
        { action: entry.action, actor: entry.actor, target: entry.target, detail: entry.detail },
        new Date(at),
      );
      if (!clean) return null;
      // IP já mascarado é preservado; IP inteiro gravado por engano é mascarado aqui.
      clean.ip = typeof entry.ip === "string" && entry.ip.includes("•••") ? entry.ip.slice(0, 60) : maskIp(entry.ip);
      return clean;
    })
    .filter(Boolean)
    .slice(-SECURITY_AUDIT_LIMIT);
}
