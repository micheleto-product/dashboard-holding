import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Building2, LockKeyhole, LogOut, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SinalLogo } from "./sinal-logo";
import { InstallAppButton } from "./install-app";
import { Input } from "@/components/ui/input";
import {
  ACCOUNTS_KEY,
  PRESENTATION_USERS,
  SESSION_KEY,
  SESSION_TTL_MS,
  dedupeAccounts,
  normalizeUser,
  parseAccounts,
  parseSession,
  permissionLabel,
  PRIMARY_OWNER_EMAIL,
  resolveApiUrl,
  type CorporateUser,
} from "@/lib/bi/auth";

interface AuthCtx {
  user: CorporateUser | null;
  logout: () => void;
}
const Ctx = createContext<AuthCtx>({ user: null, logout: () => {} });
export const useAuth = () => useContext(Ctx);

export const SINAL_API_URL = resolveApiUrl(
  import.meta.env["VITE_SINAL_API_URL"] as string | undefined,
  typeof window !== "undefined" ? window.location.hostname : undefined,
);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CorporateUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const stored = parseSession(localStorage.getItem(SESSION_KEY));
    if (!SINAL_API_URL) {
      setUser(stored);
      setReady(true);
      return;
    }
    // Produção: sessão real é a do servidor (cookie HttpOnly). Valida em
    // /auth/me; snapshot local de conta desativada/expirada não entra, e
    // cookie válido entra mesmo sem snapshot. Apresentação local antiga
    // (sem senha) não vale mais no domínio com back-end.
    fetch(`${SINAL_API_URL}/auth/me`, { credentials: "include" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.user) {
          const u = normalizeUser({ ...data.user, mode: "api" });
          localStorage.setItem(
            SESSION_KEY,
            JSON.stringify({ user: u, expiresAt: Date.now() + SESSION_TTL_MS }),
          );
          setUser(u);
        } else {
          localStorage.removeItem(SESSION_KEY);
          setUser(null);
        }
      })
      .catch(() => setUser(stored?.mode === "api" ? stored : null))
      .finally(() => setReady(true));
  }, []);
  const login = useCallback((u: CorporateUser) => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ user: u, expiresAt: Date.now() + SESSION_TTL_MS }),
    );
    setUser(u);
  }, []);
  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    if (SINAL_API_URL)
      fetch(`${SINAL_API_URL}/auth/logout`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: "{}" }).catch(
        () => {},
      );
  }, []);
  if (!ready) return null;
  if (!user) return <LoginScreen onLogin={login} />;
  return <Ctx.Provider value={{ user, logout }}>{children}</Ctx.Provider>;
}

function LoginScreen({ onLogin }: { onLogin: (u: CorporateUser) => void }) {
  const [email, setEmail] = useState(PRIMARY_OWNER_EMAIL);
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"entrar" | "criar">("entrar");
  const [holdingName, setHoldingName] = useState("Micheleto Company");
  const [adminName, setAdminName] = useState("Guilherme Micheleto");
  const [bootstrapKey, setBootstrapKey] = useState("");
  const [localAccounts, setLocalAccounts] = useState<CorporateUser[]>([]);
  useEffect(() => {
    setLocalAccounts(parseAccounts(localStorage.getItem(ACCOUNTS_KEY)));
    if (!SINAL_API_URL) return;
    fetch(`${SINAL_API_URL}/auth/status`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.needsOwnerAccount) setTab("criar");
        if (d?.primaryOwnerEmail) setEmail(d.primaryOwnerEmail);
      })
      .catch(() => {});
  }, []);
  const presentationUsers = dedupeAccounts([
    ...PRESENTATION_USERS,
    ...localAccounts.filter((u) => u.active !== false),
  ]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!SINAL_API_URL) {
      setError(
        "Login com senha ativa quando o back-end estiver publicado. Para apresentar agora, escolha seu cargo abaixo.",
      );
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${SINAL_API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, totp: totp.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 || data.error === "owner_account_required") {
        setTab("criar");
        throw new Error("owner_required");
      }
      if (res.status === 429 || data.error === "login_locked") {
        const minutes = Math.max(1, Math.ceil(Number(data.retryAfterSeconds || 900) / 60));
        throw new Error(`login_locked:${minutes}`);
      }
      if (data.error === "mfa_required" || data.error === "mfa_invalid") {
        setNeedsMfa(true);
        throw new Error(data.error);
      }
      if (res.status === 503) throw new Error("not_configured");
      if (!res.ok || !data.user) throw new Error("invalid");
      onLogin(normalizeUser({ ...data.user, mode: "api" }));
    } catch (err) {
      setError(
        err instanceof Error && err.message === "owner_required"
          ? "Login real ativo. Falta só criar a conta única do Dono com micheleto.ux@outlook.com e senha de 12+ caracteres."
          : err instanceof Error && err.message === "not_configured"
            ? "Login real ainda não configurado no servidor. Confira as variáveis seguras na Vercel."
            : err instanceof Error && err.message.startsWith("login_locked:")
              ? `Muitas tentativas. Por segurança, aguarde ${err.message.split(":")[1]} min e tente de novo. Se não foi você, avise o administrador da sua empresa.`
              : err instanceof Error && err.message === "mfa_required"
                ? "Senha certa. Agora informe o código de 6 dígitos do seu aplicativo autenticador."
                : err instanceof Error && err.message === "mfa_invalid"
                  ? "Código do autenticador inválido. Confira o código atual e tente de novo."
                  : "E-mail ou senha inválidos. Confira e tente de novo.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function createHolding(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (
      holdingName.trim().length < 2 ||
      adminName.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setError("Informe holding, nome do administrador e e-mail válido.");
      return;
    }
    if (SINAL_API_URL) {
      if (password.length < 12) {
        setError("Senha do administrador precisa ter pelo menos 12 caracteres.");
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(`${SINAL_API_URL}/auth/holding`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json", "x-api-key": bootstrapKey },
          body: JSON.stringify({ holdingName, name: adminName, email, password, role: "owner" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.user) throw new Error(data.error || "falha");
        onLogin(normalizeUser({ ...data.user, mode: "api" }));
      } catch (err) {
        setError(
          err instanceof Error && err.message === "bootstrap_key_required"
            ? "Criação do Dono fechada: informe a chave de criação configurada no servidor. Ela não fica guardada no navegador."
            : err instanceof Error && err.message.startsWith("password_")
              ? "Escolha uma senha mais forte: 12+ caracteres, diferente do seu nome e do seu e-mail, sem senha comum. Uma frase que só você sabe funciona bem."
            : "Não foi possível criar a conta da holding. Se já existe administrador, entre e crie as outras contas dentro do Sinal.",
        );
      } finally {
        setLoading(false);
      }
      return;
    }
    const slug =
      holdingName
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "holding";
    const account = normalizeUser({
      id: `admin-${Date.now()}`,
      name: adminName.trim(),
      email: email.trim().toLowerCase(),
      role: "owner",
      roleLabel: "Dono",
      holdingId: slug,
      holdingName: holdingName.trim(),
      accessLevel: "admin",
      active: true,
      brands: ["*"],
      channels: ["*"],
      mode: "presentation",
    });
    const next = dedupeAccounts([...localAccounts, account]);
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
    onLogin(account);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-3xl">
        <div className="mb-6 text-center">
          <h1 className="flex justify-center">
            <SinalLogo markClassName="size-16 rounded-2xl" nameClassName="text-3xl" />
          </h1>
          <p className="mt-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Produto da Micheleto Company
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Conta ligada à holding. Administrador cria coadministrador, visualizador, exportação e
            produção dentro do Sinal.
          </p>
          <div className="mt-4 flex justify-center">
            <InstallAppButton />
          </div>
        </div>
        <div
          className="mb-4 grid grid-cols-2 gap-2"
          role="tablist"
          aria-label="Entrar ou criar conta"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "entrar"}
            onClick={() => setTab("entrar")}
            className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${tab === "entrar" ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "criar"}
            onClick={() => setTab("criar")}
            className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${tab === "criar" ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}
          >
            Criar conta
          </button>
        </div>
        <div className={`grid gap-4 ${SINAL_API_URL ? "mx-auto max-w-md" : "md:grid-cols-2"}`}>
          {tab === "criar" ? (
            <form onSubmit={createHolding} className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="flex items-center gap-2 font-semibold">
                <UserPlus className="h-5 w-5 text-primary" /> Criar conta da holding
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Primeira conta é do administrador da holding. Depois, logado como administrador,
                você cria as outras contas dentro do Sinal.
              </p>
              <label className="mt-4 block text-sm font-medium" htmlFor="holding-name">
                Holding
              </label>
              <Input
                id="holding-name"
                value={holdingName}
                onChange={(e) => setHoldingName(e.target.value)}
                className="mt-1"
              />
              <label className="mt-3 block text-sm font-medium" htmlFor="admin-name">
                Nome do administrador
              </label>
              <Input
                id="admin-name"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Seu nome"
                autoComplete="name"
                className="mt-1"
              />
              <label className="mt-3 block text-sm font-medium" htmlFor="create-email">
                E-mail do administrador
              </label>
              <Input
                id="create-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="mt-1"
              />
              {SINAL_API_URL && (
                <>
                  <label className="mt-3 block text-sm font-medium" htmlFor="create-password">
                    Senha do administrador
                  </label>
                  <Input
                    id="create-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 12 caracteres"
                    className="mt-1"
                  />
                  <label className="mt-3 block text-sm font-medium" htmlFor="bootstrap-key">
                    Chave de criação da holding
                  </label>
                  <Input
                    id="bootstrap-key"
                    type="password"
                    autoComplete="off"
                    value={bootstrapKey}
                    onChange={(e) => setBootstrapKey(e.target.value)}
                    placeholder="Chave admin configurada no servidor"
                    className="mt-1"
                  />
                </>
              )}
              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <Button type="submit" className="mt-4 w-full" disabled={loading}>
                {loading ? "Criando..." : "Criar conta e entrar como administrador"}
              </Button>
              <p className="mt-3 flex gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />{" "}
                {SINAL_API_URL
                  ? "Senha guardada só como hash no servidor. Você entra como Dono/Administrador da holding."
                  : "Sem back-end publicado, esta é conta de apresentação neste aparelho e nenhuma senha é guardada no navegador."}
              </p>
            </form>
          ) : (
            <form onSubmit={submit} className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="flex items-center gap-2 font-semibold">
                <LockKeyhole className="h-5 w-5 text-primary" /> Entrar com e-mail
              </h2>
              <label className="mt-4 block text-sm font-medium" htmlFor="login-email">
                E-mail corporativo
              </label>
              <Input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="mt-1"
              />
              <label className="mt-3 block text-sm font-medium" htmlFor="login-password">
                Senha
              </label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha individual"
                className="mt-1"
              />
              {needsMfa && (
                <>
                  <label className="mt-3 block text-sm font-medium" htmlFor="login-totp">
                    Código do autenticador
                  </label>
                  <Input
                    id="login-totp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={totp}
                    onChange={(e) => setTotp(e.target.value)}
                    placeholder="6 dígitos ou código de recuperação"
                    className="mt-1"
                  />
                </>
              )}
              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <Button type="submit" className="mt-4 w-full" disabled={loading}>
                {loading ? "Entrando..." : "Entrar no Sinal"}
              </Button>
              <p className="mt-3 flex gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" /> Senha nunca fica no
                código. Produção valida no back-end com hash e sessão segura.{" "}
                <a className="underline" href="privacidade.html">Privacidade</a> ·{" "}
                <a className="underline" href="termos.html">Termos</a> ·{" "}
                <a className="underline" href="artigos/">Artigos de Growth</a>
              </p>
            </form>
          )}
          {!SINAL_API_URL && (
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold">
              <Building2 className="h-5 w-5 text-primary" /> Acesso de apresentação
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Escolha a conta para apresentar agora, incluindo contas criadas pelo administrador.
              Produção só vê números. Exportação exporta só o escopo dela.
            </p>
            <div className="mt-4 grid gap-2">
              {presentationUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onLogin(u)}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>
                    <span className="block font-medium">{u.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {u.email} · {permissionLabel(u)}
                    </span>
                  </span>
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                    {u.roleLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function UserMenu() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="flex items-center gap-2">
      <div className="hidden text-right leading-tight xl:block">
        <div className="max-w-40 truncate text-xs font-medium">{user.name}</div>
        <div className="text-[11px] text-muted-foreground">
          {user.roleLabel} · {permissionLabel(user)}
        </div>
      </div>
      <Button variant="ghost" size="icon" onClick={logout} aria-label="Sair do Sinal" title="Sair">
        <LogOut />
      </Button>
    </div>
  );
}
