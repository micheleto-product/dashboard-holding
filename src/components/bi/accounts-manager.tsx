import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ShieldCheck, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BRANDS } from "@/lib/bi/brands";
import { SECTIONS } from "@/lib/bi/sections.meta";
import {
  ACCESS_LEVEL_DESCRIPTIONS,
  ACCESS_LEVEL_LABELS,
  ACCOUNTS_KEY,
  PRESENTATION_USERS,
  ROLE_LABELS,
  buildAccount,
  canCreateAccessLevel,
  dedupeAccounts,
  canManageAccounts,
  normalizeUser,
  parseAccounts,
  permissionLabel,
  validateAccountInput,
  type AccessLevel,
  type CorporateRole,
  type CorporateUser,
} from "@/lib/bi/auth";
import { useAuth, SINAL_API_URL } from "./auth-state";
import { PageHeader, Panel } from "./panel";

const CHANNEL_OPTIONS = [
  { id: "*", label: "Todos os canais" },
  { id: "midias", label: "Mídias · Facebook, Instagram, LinkedIn e TikTok" },
  ...SECTIONS.map((s) => ({ id: s.id, label: s.title })),
  { id: "email", label: "E-mail Marketing" },
];
const LEVELS = Object.keys(ACCESS_LEVEL_LABELS) as AccessLevel[];
const ROLES = Object.keys(ROLE_LABELS) as CorporateRole[];

function toggle(list: string[], value: string): string[] {
  if (value === "*") return list.includes("*") ? [] : ["*"];
  const withoutAll = list.filter((v) => v !== "*");
  return withoutAll.includes(value)
    ? withoutAll.filter((v) => v !== value)
    : [...withoutAll, value];
}

function MfaPanel() {
  const { user } = useAuth();
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [enabled, setEnabled] = useState(Boolean(user?.mfaEnabled));
  const [confirmDelete, setConfirmDelete] = useState("");
  if (!user || user.mode !== "api" || !SINAL_API_URL) return null;
  async function call(path: string, body: object) {
    const r = await fetch(`${SINAL_API_URL}${path}`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  }
  return (
    <Panel title="Verificação em duas etapas (MFA)" subtitle="Aplicativo autenticador gratuito, sem custo. Protege sua conta mesmo se a senha vazar.">
      <div className="grid gap-3 text-sm">
        <p>{enabled ? "Ativa nesta conta. No login, além da senha, o Sinal pede o código do autenticador." : "Ainda não ativa nesta conta. Recomendado para Dono, CEO e Diretor de Marketing."}</p>
        {!enabled && !secret && (<div className="flex flex-wrap gap-2">
          <Input aria-label="Sua senha para ativar o MFA" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className="max-w-52" />
          <Button type="button" className="w-fit" onClick={async () => { const r = await call("/auth/mfa/setup", { password }); if (r.ok) { setSecret(r.data.secret); setPassword(""); setMsg("Adicione esta chave no seu autenticador (Google Authenticator, Microsoft Authenticator ou similar) e confirme com o código de 6 dígitos."); } else setMsg(r.data.error === "mfa_setup_password_required" ? "Confira sua senha para iniciar a ativação." : "Não foi possível iniciar agora. Tente de novo."); }}>Ativar com autenticador</Button>
        </div>)}
        {!enabled && secret && (<>
          <p className="break-all rounded-lg border bg-card p-3 font-mono text-xs">{secret}</p>
          <div className="flex flex-wrap gap-2">
            <Input aria-label="Código do autenticador" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de 6 dígitos" className="max-w-52" />
            <Button type="button" onClick={async () => { const r = await call("/auth/mfa/enable", { code }); if (r.ok) { setEnabled(true); setSecret(""); setRecovery(r.data.recoveryCodes || []); setMsg("MFA ativa. Guarde os códigos de recuperação abaixo em lugar seguro: cada um vale uma vez e não aparece de novo."); } else setMsg("Código inválido. Confira o código atual do autenticador."); }}>Confirmar e ativar</Button>
          </div>
        </>)}
        {recovery.length > 0 && <p className="rounded-lg border bg-card p-3 font-mono text-xs">{recovery.join("  ")}</p>}
        {enabled && (<div className="flex flex-wrap gap-2">
          <Input aria-label="Sua senha" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className="max-w-52" />
          <Input aria-label="Código do autenticador" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de 6 dígitos" className="max-w-52" />
          <Button type="button" variant="outline" onClick={async () => { const r = await call("/auth/mfa/disable", { password, code }); if (r.ok) { setEnabled(false); setRecovery([]); setMsg("MFA desativada nesta conta."); } else setMsg("Senha ou código inválido. MFA continua ativa."); }}>Desativar MFA</Button>
        </div>)}
        {msg && <p role="status" className="rounded-lg bg-primary/10 p-3">{msg}</p>}
        <div className="border-t pt-3">
          <p className="font-medium">Excluir minha conta</p>
          <p className="text-muted-foreground">Apaga sua conta do servidor e encerra a sessão. Para confirmar, informe sua senha{enabled ? ", o código do autenticador" : ""} e digite EXCLUIR.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Input aria-label="Digite EXCLUIR para confirmar" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} placeholder="EXCLUIR" className="max-w-40" />
            <Button type="button" variant="outline" onClick={async () => { const r = await call("/auth/delete-account", { password, code, confirm: confirmDelete }); if (r.ok) { setMsg("Conta excluída. Você será desconectado."); window.location.reload(); } else setMsg("Não foi possível excluir: confira senha, código e a palavra EXCLUIR."); }}>Excluir minha conta</Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground"><a className="underline" href="privacidade.html">Privacidade</a> · <a className="underline" href="termos.html">Termos</a> · <a className="underline" href="exclusao-de-conta.html">Exclusão de conta</a></p>
        </div>
      </div>
    </Panel>
  );
}

function PasswordPanel() {
  const { user } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  if (!user || user.mode !== "api" || !SINAL_API_URL) return null;
  const mfa = Boolean(user.mfaEnabled);
  async function submit() {
    if (next.length < 12) { setMsg("A nova senha precisa ter pelo menos 12 caracteres. Uma frase longa funciona bem."); return; }
    if (next !== confirm) { setMsg("A confirmação não bate com a nova senha."); return; }
    const r = await fetch(`${SINAL_API_URL}/auth/password`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ currentPassword: current, newPassword: next, code }) }).catch(() => null);
    const data = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) { setCurrent(""); setNext(""); setConfirm(""); setCode(""); setMsg("Senha trocada. As outras sessões foram encerradas; esta continua aberta."); return; }
    const errors: Record<string, string> = {
      password_too_short: "A nova senha precisa ter pelo menos 12 caracteres.",
      password_too_common: "Essa senha é comum demais. Escolha outra.",
      password_contains_email: "A nova senha não pode conter seu e-mail.",
      password_contains_name: "A nova senha não pode conter seu nome.",
      password_same_as_current: "A nova senha precisa ser diferente da atual.",
      login_locked: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
    };
    setMsg(errors[data.error] || (mfa ? "Confira a senha atual e o código do autenticador." : "Confira a senha atual."));
  }
  return (
    <Panel title="Trocar minha senha" subtitle="Mínimo de 12 caracteres. Ao trocar, as outras sessões são encerradas.">
      <div className="grid gap-3 text-sm">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Senha atual" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Senha atual" className="max-w-52" />
          <Input aria-label="Nova senha" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="Nova senha (12+)" className="max-w-52" />
          <Input aria-label="Confirmar nova senha" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirmar nova senha" className="max-w-52" />
          {mfa && <Input aria-label="Código do autenticador" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de 6 dígitos" className="max-w-52" />}
          <Button type="button" className="w-fit" onClick={() => void submit()}>Trocar senha</Button>
        </div>
        {msg && <p role="status" className="rounded-lg bg-primary/10 p-3">{msg}</p>}
      </div>
    </Panel>
  );
}

function ExportDataPanel() {
  const { user } = useAuth();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  if (!user || user.mode !== "api" || !SINAL_API_URL) return null;
  const mfa = Boolean(user.mfaEnabled);
  async function submit() {
    const r = await fetch(`${SINAL_API_URL}/auth/export-data`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ password, code }) }).catch(() => null);
    const data = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok || !data.export) { setMsg(data.error === "login_locked" ? "Muitas tentativas. Aguarde alguns minutos e tente de novo." : mfa ? "Confira sua senha e o código do autenticador." : "Confira sua senha."); return; }
    const blob = new Blob([JSON.stringify(data.export, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meus-dados-sinal.json";
    a.click();
    URL.revokeObjectURL(url);
    setPassword(""); setCode("");
    setMsg("Arquivo baixado: meus-dados-sinal.json, só com os dados da sua conta.");
  }
  return (
    <Panel title="Baixar meus dados" subtitle="Arquivo com os dados pessoais da sua conta no Sinal (LGPD). Senha e tokens nunca entram no arquivo.">
      <div className="grid gap-3 text-sm">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Sua senha para baixar seus dados" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className="max-w-52" />
          {mfa && <Input aria-label="Código do autenticador para baixar seus dados" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de 6 dígitos" className="max-w-52" />}
          <Button type="button" className="w-fit" onClick={() => void submit()}>Baixar meus dados</Button>
        </div>
        {msg && <p role="status" className="rounded-lg bg-primary/10 p-3">{msg}</p>}
      </div>
    </Panel>
  );
}

function SessionsPanel() {
  const { user } = useAuth();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  if (!user || user.mode !== "api" || !SINAL_API_URL) return null;
  const mfa = Boolean(user.mfaEnabled);
  async function submit() {
    const r = await fetch(`${SINAL_API_URL}/auth/revoke-sessions`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ password, code }) }).catch(() => null);
    const data = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) { setPassword(""); setCode(""); setMsg("Pronto: as sessões em outros aparelhos foram encerradas. Esta continua aberta."); return; }
    setMsg(data.error === "login_locked" ? "Muitas tentativas. Aguarde alguns minutos e tente de novo." : mfa ? "Confira sua senha e o código do autenticador." : "Confira sua senha.");
  }
  return (
    <Panel title="Encerrar sessões em outros aparelhos" subtitle="Útil se você entrou em um computador ou celular que não é seu. Esta sessão continua aberta.">
      <div className="grid gap-3 text-sm">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Sua senha para encerrar outras sessões" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className="max-w-52" />
          {mfa && <Input aria-label="Código do autenticador para encerrar outras sessões" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de 6 dígitos" className="max-w-52" />}
          <Button type="button" variant="outline" className="w-fit" onClick={() => void submit()}>Encerrar outras sessões</Button>
        </div>
        {msg && <p role="status" className="rounded-lg bg-primary/10 p-3">{msg}</p>}
      </div>
    </Panel>
  );
}

function BackupPanel() {
  const { user } = useAuth();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [lastExportAt, setLastExportAt] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!SINAL_API_URL) return;
    fetch(`${SINAL_API_URL}/backup/status`, { credentials: "include" })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (r.ok) setLastExportAt(d.lastExportAt ?? null); })
      .catch(() => {});
  }, []);
  if (!user || user.mode !== "api" || !SINAL_API_URL || !canManageAccounts(user)) return null;
  const mfa = Boolean(user.mfaEnabled);
  const stale = lastExportAt === null || (lastExportAt !== undefined && Date.now() - new Date(lastExportAt).getTime() > 7 * 24 * 60 * 60 * 1000);
  async function submit() {
    const r = await fetch(`${SINAL_API_URL}/backup/export`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ password, code }) }).catch(() => null);
    if (!r?.ok) {
      const data = r ? await r.json().catch(() => ({})) : {};
      setMsg(data.error === "login_locked" ? "Muitas tentativas. Aguarde alguns minutos e tente de novo." : mfa ? "Confira sua senha e o código do autenticador." : "Confira sua senha.");
      return;
    }
    const backup = await r.json().catch(() => null);
    if (!backup) { setMsg("Não foi possível gerar o backup agora. Tente de novo."); return; }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sinal-backup-${String(backup.createdAt || "").slice(0, 10) || "hoje"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setPassword(""); setCode("");
    setLastExportAt(backup.createdAt || new Date().toISOString());
    setMsg("Backup baixado e criptografado. Guarde uma cópia fora do servidor (seu computador ou nuvem pessoal). Restaurar é só por comando do dono, nunca pela tela.");
  }
  return (
    <Panel title="Backup da holding" subtitle="Contas, conexões e dados do servidor em arquivo criptografado. Só administrador e coadministrador.">
      <div className="grid gap-3 text-sm">
        <p role="status" className={stale ? "rounded-lg bg-primary/10 p-3" : undefined}>
          {lastExportAt === undefined
            ? "Conferindo quando foi o último backup..."
            : lastExportAt === null
              ? "Nenhum backup baixado ainda. Baixe o primeiro e guarde fora do servidor."
              : `Último backup baixado em ${new Date(lastExportAt).toLocaleString("pt-BR")}.${stale ? " Já passou de 7 dias: baixe um novo." : ""}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Sua senha para baixar o backup" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className="max-w-52" />
          {mfa && <Input aria-label="Código do autenticador para baixar o backup" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de 6 dígitos" className="max-w-52" />}
          <Button type="button" className="w-fit" onClick={() => void submit()}>Baixar backup criptografado</Button>
        </div>
        {msg && <p role="status" className="rounded-lg bg-primary/10 p-3">{msg}</p>}
      </div>
    </Panel>
  );
}

const AUDIT_LABELS: Record<string, string> = {
  login: "Entrou no Sinal",
  "password-changed": "Trocou a própria senha",
  "mfa-enabled": "Ativou a verificação em duas etapas",
  "mfa-disabled": "Desativou a verificação em duas etapas",
  "sessions-revoked": "Encerrou sessões em outros aparelhos",
  "data-exported": "Baixou os próprios dados (LGPD)",
  "backup-exported": "Baixou o backup da holding",
  "account-created": "Criou uma conta",
  "account-updated": "Atualizou uma conta",
  "account-deactivated": "Desativou uma conta",
  "account-deleted": "Excluiu a própria conta",
  "holding-created": "Criou a holding",
  "provider-disconnected": "Desconectou uma plataforma",
};

function AuditPanel() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<Array<{ at: string; action: string; actor: string | null; target: string | null; ip: string | null }> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!SINAL_API_URL) return;
    fetch(`${SINAL_API_URL}/audit`, { credentials: "include" })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (r.ok) setEntries(d.entries ?? []); else setFailed(true); })
      .catch(() => setFailed(true));
  }, []);
  if (!user || user.mode !== "api" || !SINAL_API_URL || !canManageAccounts(user)) return null;
  return (
    <Panel title="Trilha de auditoria de segurança" subtitle="Quem fez o quê nas ações sensíveis da holding. Só administrador e coadministrador veem. Sem senha, código ou token.">
      <div className="grid gap-3 text-sm">
        {entries === null && !failed && <p>Carregando a trilha...</p>}
        {failed && <p role="status" className="rounded-lg bg-primary/10 p-3">Não foi possível carregar a trilha agora. Tente recarregar a página.</p>}
        {entries !== null && entries.length === 0 && <p>Nenhuma ação sensível registrada ainda. Entradas, trocas de senha, backup e mudanças de conta aparecem aqui.</p>}
        {entries !== null && entries.length > 0 && (
          <ul className="grid gap-2">
            {entries.slice(0, 30).map((e, i) => (
              <li key={`${e.at}-${i}`} className="rounded-lg border bg-card p-3">
                <strong>{AUDIT_LABELS[e.action] ?? e.action}</strong>
                {e.actor ? ` · ${e.actor}` : ""}
                {e.target ? ` · ${e.target}` : ""}
                <span className="block text-xs text-muted-foreground">
                  {new Date(e.at).toLocaleString("pt-BR")}{e.ip ? ` · rede ${e.ip}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

export function AccountsManager() {
  const { user } = useAuth();
  const [localAccounts, setLocalAccounts] = useState<CorporateUser[]>([]);
  const [apiAccounts, setApiAccounts] = useState<CorporateUser[] | null>(null);
  const [apiError, setApiError] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CorporateRole>("channel-manager");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("production");
  const [brands, setBrands] = useState<string[]>(["*"]);
  const [channels, setChannels] = useState<string[]>(["midias"]);
  const [tempPassword, setTempPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [systemStatus, setSystemStatus] = useState<{
    loginConfigured?: boolean;
    ownerAccountExists?: boolean;
    persistence?: string;
    linkedinConfigured?: boolean;
    linkedinMissingConfig?: string[];
    redirectUri?: string | null;
  } | null>(null);

  useEffect(() => {
    setLocalAccounts(parseAccounts(localStorage.getItem(ACCOUNTS_KEY)));
  }, []);
  useEffect(() => {
    if (!user || user.mode !== "api" || !SINAL_API_URL) return;
    fetch(`${SINAL_API_URL}/accounts`, { credentials: "include" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.ok && Array.isArray(d.accounts))
          setApiAccounts(
            d.accounts.map((u: CorporateUser) => normalizeUser({ ...u, mode: "api" })),
          );
        else setApiError(true);
      })
      .catch(() => setApiError(true));
  }, [user]);

  useEffect(() => {
    if (!SINAL_API_URL) return;
    fetch(`${SINAL_API_URL}/auth/status`, { credentials: "include" })
      .then(async (r) => (r.ok ? setSystemStatus(await r.json()) : undefined))
      .catch(() => {});
  }, []);

  const accounts = useMemo(() => {
    if (!user) return [];
    // Modo API nunca cai para contas de apresentação: carregando ou erro,
    // a lista fica vazia com aviso, sem operar sobre conta fictícia.
    if (user.mode === "api") return apiAccounts ? dedupeAccounts(apiAccounts) : [];
    if (apiAccounts) return dedupeAccounts(apiAccounts);
    const seed = PRESENTATION_USERS.filter((u) => u.holdingId === user.holdingId);
    const mine = localAccounts.filter((u) => u.holdingId === user.holdingId);
    return dedupeAccounts([...seed, ...mine]);
  }, [apiAccounts, localAccounts, user]);

  if (!user) return null;
  if (!canManageAccounts(user)) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6 p-4 md:p-6">
        <PageHeader
          eyebrow={`${user.holdingName} · Minha conta`}
          title="Segurança da minha conta"
          description={`Só administrador ou coadministrador cria contas da holding. Seu acesso: ${permissionLabel(user)}. Aqui você cuida da sua senha e da verificação em duas etapas.`}
        />
        <PasswordPanel />
        <ExportDataPanel />
        <SessionsPanel />
        <MfaPanel />
      </div>
    );
  }

  const preset = (level: AccessLevel, ch: string[], r: CorporateRole) => {
    setAccessLevel(level);
    setChannels(ch);
    setRole(r);
    setBrands(["*"]);
    setError("");
    setMessage("");
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    const input = { name, email, role, accessLevel, brands, channels };
    const invalid = validateAccountInput(input, accounts, user!);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (user!.mode === "api" && SINAL_API_URL) {
      if (tempPassword.length < 12) {
        setError(
          "Senha temporária precisa ter pelo menos 12 caracteres. Entregue por canal seguro, nunca pelo chat.",
        );
        return;
      }
      try {
        const res = await fetch(`${SINAL_API_URL}/accounts`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...input, password: tempPassword }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.account) throw new Error(data.error || "falha");
        setApiAccounts((prev) => [
          ...(prev ?? accounts),
          normalizeUser({ ...data.account, mode: "api" }),
        ]);
        setTempPassword("");
        setMessage(
          `Conta criada na ${user!.holdingName}: ${data.account.name} · ${ACCESS_LEVEL_LABELS[accessLevel]}.`,
        );
      } catch {
        setError("Não foi possível criar a conta no back-end. Confira os dados e tente de novo.");
      }
      return;
    }
    const account = buildAccount(input, user!);
    const next = dedupeAccounts([...localAccounts, account]);
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
    setLocalAccounts(next);
    setMessage(
      `Conta criada na ${user!.holdingName}: ${account.name} · ${ACCESS_LEVEL_LABELS[accessLevel]}. Ela já aparece na tela de login deste aparelho. Senha real é definida no back-end, sem ficar no navegador.`,
    );
    setName("");
    setEmail("");
  }

  async function toggleActive(account: CorporateUser) {
    if (account.id === user!.id) {
      setError("Você não pode desativar a própria conta.");
      return;
    }
    if (user!.mode === "api" && SINAL_API_URL) {
      const res = await fetch(`${SINAL_API_URL}/accounts/${encodeURIComponent(account.id)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ active: account.active === false }),
      }).catch(() => null);
      if (!res?.ok) {
        setError("Não foi possível alterar a conta no back-end.");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data.account)
        setApiAccounts((prev) =>
          (prev ?? accounts).map((u) =>
            u.id === account.id ? normalizeUser({ ...data.account, mode: "api" }) : u,
          ),
        );
      return;
    }
    const updated = { ...account, active: account.active === false };
    const next = dedupeAccounts([...localAccounts, updated]);
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
    setLocalAccounts(next);
  }

  const checkGroup = (
    label: string,
    options: { id: string; label: string }[],
    values: string[],
    set: (v: string[]) => void,
  ) => (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = values.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              onClick={() => set(toggle(values, o.id))}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 p-4 md:p-6">
      <PageHeader
        eyebrow={`${user.holdingName} · Contas`}
        title="Contas e permissões"
        description="Administrador e coadministrador criam contas ligadas à holding. Cargo diz quem a pessoa é. Nível de acesso diz o que ela pode fazer. Empresa e canal dizem o que ela pode ver."
        actions={
          <Badge variant="success">{ACCESS_LEVEL_LABELS[normalizeUser(user).accessLevel]}</Badge>
        }
      />

      <PasswordPanel />
      <ExportDataPanel />
      <SessionsPanel />
      <MfaPanel />
      <BackupPanel />
      <AuditPanel />
      {user.mode === "api" && !apiAccounts && (
        <p role="status" className="rounded-lg border bg-card p-4 text-sm">
          {apiError
            ? "Não foi possível carregar as contas reais do servidor. Nenhuma conta de apresentação foi mostrada no lugar."
            : "Carregando contas reais do servidor..."}
        </p>
      )}
      {systemStatus && (
        <Panel
          title="Status operacional e segurança"
          subtitle="Leitura honesta do ambiente publicado, sem expor segredo"
        >
          <div className="grid gap-3 text-sm md:grid-cols-3">
            <p className="rounded-lg border bg-card p-3">
              <strong>Login real:</strong>{" "}
              {systemStatus.loginConfigured ? "ativo" : "aguardando variáveis seguras"} · Dono{" "}
              {systemStatus.ownerAccountExists ? "criado" : "ainda não criado"}
            </p>
            <p className="rounded-lg border bg-card p-3">
              <strong>Persistência:</strong>{" "}
              {systemStatus.persistence === "serverless-ephemeral"
                ? "temporária no plano gratuito; ligar banco gratuito para contas permanentes"
                : systemStatus.persistence === "kv-permanent"
                  ? "permanente via KV"
                  : "arquivo local do servidor"}
            </p>
            <p className="rounded-lg border bg-card p-3 break-words">
              <strong>LinkedIn API:</strong>{" "}
              {systemStatus.linkedinConfigured
                ? "credenciais configuradas"
                : `pendente: ${(systemStatus.linkedinMissingConfig ?? []).join(", ") || "configuração"}`}
              {systemStatus.redirectUri ? ` · Redirect: ${systemStatus.redirectUri}` : ""}
            </p>
          </div>
        </Panel>
      )}

      <div className="flex flex-wrap gap-2" aria-label="Modelos rápidos de conta">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => preset("production", ["midias"], "channel-coordinator")}
        >
          Produção · só ver mídias
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => preset("exporter", ["midias"], "channel-manager")}
        >
          Exportação · só mídias
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => preset("viewer", ["email"], "channel-coordinator")}
        >
          Visualizador · só e-mail marketing
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canCreateAccessLevel(user, "co-admin")}
          onClick={() => preset("co-admin", ["*"], "marketing-director")}
        >
          Coadministrador · visão total
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <Panel title="Criar conta" subtitle={`Nova conta nasce ligada à ${user.holdingName}.`}>
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium">
                Nome
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome da pessoa"
                  autoComplete="name"
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                E-mail
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@empresa.com"
                  autoComplete="email"
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Cargo
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as CorporateRole)}
                  className="h-10 rounded-md border bg-card px-3 text-sm"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Nível de acesso
                <select
                  value={accessLevel}
                  onChange={(e) => setAccessLevel(e.target.value as AccessLevel)}
                  className="h-10 rounded-md border bg-card px-3 text-sm"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l} disabled={!canCreateAccessLevel(user, l)}>
                      {ACCESS_LEVEL_LABELS[l]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="flex gap-2 rounded-lg bg-primary/5 p-3 text-sm text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
              {ACCESS_LEVEL_DESCRIPTIONS[accessLevel]}
            </p>
            {checkGroup(
              "Empresas que pode ver",
              [
                { id: "*", label: "Todas as empresas" },
                ...BRANDS.map((b) => ({ id: b.id, label: b.name })),
              ],
              brands,
              setBrands,
            )}
            {checkGroup("Canais que pode ver", CHANNEL_OPTIONS, channels, setChannels)}
            {user.mode === "api" && (
              <label className="grid gap-1.5 text-sm font-medium">
                Senha temporária (mínimo 12 caracteres)
                <Input
                  type="password"
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Entregar por canal seguro"
                />
              </label>
            )}
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </p>
            )}
            {message && (
              <p role="status" className="rounded-lg bg-primary/10 p-3 text-sm">
                {message}
              </p>
            )}
            <Button type="submit" className="w-full sm:w-auto">
              <UserPlus /> Criar conta na holding
            </Button>
            {user.mode !== "api" && (
              <p className="text-xs text-muted-foreground">
                Acesso de apresentação: a conta criada fica neste aparelho para demonstrar
                permissões. Em produção, o back-end guarda só o hash da senha e valida cada acesso
                no servidor.
              </p>
            )}
          </form>
        </Panel>

        <Panel
          title="Contas da holding"
          subtitle={`${accounts.length} conta(s) · ${user.holdingName}`}
        >
          <div className="grid gap-3">
            {accounts.map((account) => {
              const u = normalizeUser(account);
              return (
                <article key={u.id} className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-2 font-medium">
                        <Users className="h-4 w-4 text-primary" />
                        {u.name}
                      </h3>
                      <p className="mt-1 break-all text-xs text-muted-foreground">
                        {u.email} · {u.roleLabel}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">{permissionLabel(u)}</p>
                    </div>
                    <div className="grid justify-items-end gap-2">
                      <Badge variant={u.active === false ? "warning" : "success"}>
                        {u.active === false ? "Desativada" : ACCESS_LEVEL_LABELS[u.accessLevel]}
                      </Badge>
                      {u.id !== user.id && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void toggleActive(u)}
                        >
                          {u.active === false ? "Reativar" : "Desativar"}
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
