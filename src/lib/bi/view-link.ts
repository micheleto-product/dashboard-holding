import type { PeriodKey, PeriodState } from "./period";
import type { AppPreferences } from "./preferences";

/**
 * Link da visão atual: empresa e período na URL, para outra pessoa
 * logada abrir exatamente o mesmo recorte. O link nunca carrega dado,
 * token ou sessão, só o identificador da empresa e o período.
 * Parâmetro inválido é ignorado, nunca quebra a abertura.
 */

const PERIOD_KEYS: PeriodKey[] = ["today", "7d", "30d", "quarter", "year", "custom"];

function formatDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDay(value: string | null): Date | null {
  if (!value) return null;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const date = new Date(year, month - 1, day);
  // Rejeita data inexistente (31/02 vira março no construtor).
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function parseViewLink(
  search: string,
  allowedBrandIds: readonly string[],
  now: Date = new Date(),
): AppPreferences {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const out: AppPreferences = {};

  const brandId = params.get("empresa");
  if (brandId && allowedBrandIds.includes(brandId)) out.brandId = brandId;

  const key = params.get("periodo");
  if (key && PERIOD_KEYS.includes(key as PeriodKey)) {
    if (key === "custom") {
      const from = parseDay(params.get("de"));
      const to = parseDay(params.get("ate"));
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (
        from &&
        to &&
        from.getTime() <= to.getTime() &&
        to.getTime() <= today.getTime() &&
        from.getFullYear() >= 2000
      ) {
        out.period = { key: "custom", range: { from, to } };
      }
    } else {
      out.period = { key: key as PeriodKey };
    }
  }

  return out;
}

/** Monta a URL da visão atual preservando caminho, outros parâmetros e âncora. */
export function buildViewUrl(currentUrl: string, prefs: AppPreferences): string {
  const url = new URL(currentUrl);
  if (prefs.brandId) url.searchParams.set("empresa", prefs.brandId);
  else url.searchParams.delete("empresa");

  const period: PeriodState | undefined = prefs.period;
  if (period && period.key !== "custom") {
    url.searchParams.set("periodo", period.key);
    url.searchParams.delete("de");
    url.searchParams.delete("ate");
  } else if (period?.key === "custom" && period.range) {
    url.searchParams.set("periodo", "custom");
    url.searchParams.set("de", formatDay(period.range.from));
    url.searchParams.set("ate", formatDay(period.range.to));
  } else {
    url.searchParams.delete("periodo");
    url.searchParams.delete("de");
    url.searchParams.delete("ate");
  }

  return url.toString();
}
