import type { NavigationGroup, NavigationItem } from "./navigation";

export type QuickSearchResult = {
  groupLabel: string;
  item: NavigationItem;
};

/** Remove acentos e baixa a caixa para buscar como a pessoa digita. */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Busca rápida nas telas do Sinal: todos os termos precisam aparecer no
 * título, na descrição ou no grupo. Título que começa com o termo vem
 * primeiro; empate mantém a ordem da navegação. Busca vazia lista tudo
 * (limitado), para a pessoa navegar sem digitar.
 */
export function quickSearch(
  groups: NavigationGroup[],
  query: string,
  limit = 12,
): QuickSearchResult[] {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  const all: QuickSearchResult[] = groups.flatMap((group) =>
    group.items.map((item) => ({ groupLabel: group.label, item })),
  );
  if (terms.length === 0) return all.slice(0, limit);

  const scored = all
    .map((result, index) => {
      const title = normalizeSearchText(result.item.title);
      const haystack = `${title} ${normalizeSearchText(result.item.description)} ${normalizeSearchText(result.groupLabel)}`;
      if (!terms.every((term) => haystack.includes(term))) return null;
      const startsWith = terms.some((term) => title.startsWith(term)) ? 0 : 1;
      const inTitle = terms.every((term) => title.includes(term)) ? 0 : 1;
      return { result, index, rank: startsWith * 2 + inTitle };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => a.rank - b.rank || a.index - b.index);

  return scored.slice(0, limit).map((entry) => entry.result);
}

/** Quantas telas recentes a busca rápida lembra neste aparelho. */
export const RECENT_SCREENS_LIMIT = 5;

/**
 * Registra uma tela aberta pela busca: a mais recente primeiro, sem repetir
 * e com teto. Só o identificador da tela fica salvo, nenhum dado pessoal.
 */
export function addRecentScreen(ids: string[], id: string, limit = RECENT_SCREENS_LIMIT): string[] {
  if (!id) return ids.slice(0, limit);
  return [id, ...ids.filter((existing) => existing !== id)].slice(0, limit);
}

/** Lê a lista salva tolerando lixo: qualquer formato inesperado vira lista vazia. */
export function parseRecentScreens(raw: string | null, limit = RECENT_SCREENS_LIMIT): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const value of parsed) {
      if (typeof value !== "string" || !value || seen.has(value)) continue;
      seen.add(value);
      out.push(value);
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Telas recentes que a pessoa ainda pode abrir: cruza os ids salvos com os
 * grupos já filtrados por permissão, então tela proibida ou que sumiu da
 * navegação nunca reaparece pela lista de recentes.
 */
export function recentScreenResults(
  groups: NavigationGroup[],
  ids: string[],
  limit = RECENT_SCREENS_LIMIT,
): QuickSearchResult[] {
  const byId = new Map<string, QuickSearchResult>();
  for (const group of groups) {
    for (const item of group.items) byId.set(item.id, { groupLabel: group.label, item });
  }
  const out: QuickSearchResult[] = [];
  for (const id of ids) {
    const result = byId.get(id);
    if (result && !out.includes(result)) out.push(result);
    if (out.length >= limit) break;
  }
  return out;
}
