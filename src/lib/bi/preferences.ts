import type { PeriodKey, PeriodState } from "./period";

export const PREFERENCES_STORAGE_KEY = "sinal:preferences:v1";

const PERIOD_KEYS: PeriodKey[] = ["today", "7d", "30d", "quarter", "year", "custom"];

export type AppPreferences = {
  period?: PeriodState;
  brandId?: string;
};

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Lê as preferências salvas neste aparelho (período e empresa).
 * Qualquer valor inválido é ignorado: preferência quebrada nunca
 * impede o Sinal de abrir, só volta ao padrão.
 */
export function parsePreferences(
  raw: string | null,
  allowedBrandIds: readonly string[],
): AppPreferences {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object") return {};
  const record = data as Record<string, unknown>;
  const out: AppPreferences = {};

  if (typeof record["brandId"] === "string" && allowedBrandIds.includes(record["brandId"])) {
    out.brandId = record["brandId"];
  }

  const period = record["period"];
  if (period && typeof period === "object") {
    const p = period as Record<string, unknown>;
    if (typeof p["key"] === "string" && PERIOD_KEYS.includes(p["key"] as PeriodKey)) {
      if (p["key"] === "custom") {
        const range = p["range"] as Record<string, unknown> | undefined;
        const from = parseDate(range?.["from"]);
        const to = parseDate(range?.["to"]);
        if (from && to && from.getTime() <= to.getTime()) {
          out.period = { key: "custom", range: { from, to } };
        }
      } else {
        out.period = { key: p["key"] as PeriodKey };
      }
    }
  }

  return out;
}

export function serializePreferences(prefs: AppPreferences): string {
  return JSON.stringify({
    ...(prefs.brandId ? { brandId: prefs.brandId } : {}),
    ...(prefs.period
      ? {
          period:
            prefs.period.key === "custom" && prefs.period.range
              ? {
                  key: "custom",
                  range: {
                    from: prefs.period.range.from.toISOString(),
                    to: prefs.period.range.to.toISOString(),
                  },
                }
              : { key: prefs.period.key },
        }
      : {}),
  });
}
