import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Building2, LockKeyhole, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRESENTATION_USERS, SESSION_KEY, SESSION_TTL_MS, parseSession, permissionLabel, type CorporateUser } from "@/lib/bi/auth";

interface AuthCtx { user: CorporateUser | null; logout: () => void }
const Ctx = createContext<AuthCtx>({ user: null, logout: () => {} });
export const useAuth = () => useContext(Ctx);

const API_URL = (import.meta.env['VITE_SINAL_API_URL'] as string | undefined)?.replace(/\/$/, "");

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CorporateUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setUser(parseSession(localStorage.getItem(SESSION_KEY)));
    setReady(true);
  }, []);
  const login = useCallback((u: CorporateUser) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user: u, expiresAt: Date.now() + SESSION_TTL_MS }));
    setUser(u);
  }, []);
  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    if (API_URL) fetch(`${API_URL}/auth/logout`, { method: "POST", credentials: "include" }).catch(() => {});
  }, []);
  if (!ready) return null;
  if (!user) return <LoginScreen onLogin={login} />;
  return <Ctx.Provider value={{ user, logout }}>{children}</Ctx.Provider>;
}

function LoginScreen({ onLogin }: { onLogin: (u: CorporateUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!API_URL) {
      setError("Login com senha ativa quando o back-end estiver publicado. Para apresentar agora, escolha seu cargo abaixo.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) throw new Error("invalid");
      onLogin({ ...data.user, mode: "api" });
    } catch { setError("E-mail ou senha inválidos. Confira e tente de novo."); }
    finally { setLoading(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-3xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-2xl font-bold text-primary-foreground">M</div>
          <h1 className="text-3xl font-bold tracking-tight">Sinal · Micheleto Company</h1>
          <p className="mt-2 text-sm text-muted-foreground">Login corporativo individual para dono e C-Levels decidirem com os mesmos dados.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <form onSubmit={submit} className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold"><LockKeyhole className="h-5 w-5 text-primary" /> Entrar com e-mail</h2>
            <label className="mt-4 block text-sm font-medium" htmlFor="login-email">E-mail corporativo</label>
            <Input id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com" className="mt-1" />
            <label className="mt-3 block text-sm font-medium" htmlFor="login-password">Senha</label>
            <Input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha individual" className="mt-1" />
            {error && <p role="alert" className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="mt-4 w-full" disabled={loading}>{loading ? "Entrando..." : "Entrar no Sinal"}</Button>
            <p className="mt-3 flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" /> Senha nunca fica no código. Produção valida no back-end com hash e sessão segura.</p>
          </form>
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold"><Building2 className="h-5 w-5 text-primary" /> Acesso de apresentação</h2>
            <p className="mt-2 text-sm text-muted-foreground">Escolha o cargo para apresentar agora. Dono, CEO e Diretor de Marketing veem tudo. Gestor de canal vê só o canal dele, em todas as empresas.</p>
            <div className="mt-4 grid gap-2">
              {PRESENTATION_USERS.map((u) => (
                <button key={u.id} type="button" onClick={() => onLogin(u)} className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span><span className="block font-medium">{u.name}</span><span className="text-xs text-muted-foreground">{u.email} · {permissionLabel(u)}</span></span>
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">{u.roleLabel}</span>
                </button>
              ))}
            </div>
          </div>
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
        <div className="text-[11px] text-muted-foreground">{user.roleLabel} · {permissionLabel(user)}</div>
      </div>
      <Button variant="ghost" size="icon" onClick={logout} aria-label="Sair do Sinal" title="Sair"><LogOut /></Button>
    </div>
  );
}
