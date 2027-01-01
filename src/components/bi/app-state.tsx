import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BRANDS } from "@/lib/bi/brands";
import type { PeriodState } from "@/lib/bi/period";
import {
  PREFERENCES_STORAGE_KEY,
  parsePreferences,
  serializePreferences,
  type AppPreferences,
} from "@/lib/bi/preferences";
import { buildViewUrl, parseViewLink } from "@/lib/bi/view-link";

type Theme = "dark" | "light";

type AppState = {
  period: PeriodState;
  setPeriod: (p: PeriodState) => void;
  brandId: string;
  setBrandId: (id: string) => void;
  theme: Theme;
  toggleTheme: () => void;
};

const Ctx = createContext<AppState | null>(null);

/** Reflete empresa e período na URL, sem recarregar, para o link abrir no mesmo recorte. */
function reflectInUrl(prefs: AppPreferences) {
  try {
    window.history.replaceState(null, "", buildViewUrl(window.location.href, prefs));
  } catch {
    /* URL não pode ser alterada: segue sem link da visão */
  }
}

function savePreferences(prefs: AppPreferences) {
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, serializePreferences(prefs));
  } catch {
    /* aparelho sem armazenamento: segue sem lembrar */
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [period, setPeriodState] = useState<PeriodState>({ key: "30d" });
  const [brandId, setBrandIdState] = useState(BRANDS[0]?.id ?? "");
  const [theme, setTheme] = useState<Theme>("dark");
  const prefsRef = useRef<AppPreferences>({});

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    // Reabre onde a pessoa parou: período e empresa salvos neste aparelho.
    try {
      const saved = parsePreferences(
        localStorage.getItem(PREFERENCES_STORAGE_KEY),
        BRANDS.map((b) => b.id),
      );
      // Link compartilhado vence o salvo neste aparelho: quem recebeu
      // abre exatamente na empresa e no período de quem enviou.
      const fromLink = parseViewLink(window.location.search, BRANDS.map((b) => b.id));
      const merged = { ...saved, ...fromLink };
      prefsRef.current = merged;
      if (merged.period) setPeriodState(merged.period);
      if (merged.brandId) setBrandIdState(merged.brandId);
      if (fromLink.period || fromLink.brandId) savePreferences(merged);
    } catch {
      /* segue no padrão */
    }
  }, []);

  const setPeriod = useCallback((p: PeriodState) => {
    setPeriodState(p);
    prefsRef.current = { ...prefsRef.current, period: p };
    savePreferences(prefsRef.current);
    reflectInUrl(prefsRef.current);
  }, []);

  const setBrandId = useCallback((id: string) => {
    setBrandIdState(id);
    if (BRANDS.some((b) => b.id === id)) {
      prefsRef.current = { ...prefsRef.current, brandId: id };
      savePreferences(prefsRef.current);
      reflectInUrl(prefsRef.current);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("theme", next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ period, setPeriod, brandId, setBrandId, theme, toggleTheme }),
    [period, setPeriod, brandId, setBrandId, theme, toggleTheme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}

/** Inline script that applies the saved theme before paint (default: dark). */
export const THEME_SCRIPT = `(function(){try{if(localStorage.getItem('theme')==='light')document.documentElement.classList.remove('dark')}catch(e){}})();`;
