export type SortDirection = "asc" | "desc";
export type TableSort = { key: string; direction: SortDirection };

type Row = Record<string, string | number | undefined>;

const missing = (v: string | number | undefined) =>
  v === undefined || v === null || v === "" || (typeof v === "number" && !Number.isFinite(v));

/**
 * Ordena linhas sem transformar ausência em zero: "Sem dado" fica sempre
 * por último, nos dois sentidos. Empate mantém a ordem original (estável).
 * Número ordena como número; texto, em pt-BR sem diferenciar maiúsculas.
 */
export function sortRows<T extends Row>(rows: readonly T[], sort: TableSort | null): T[] {
  if (!sort) return [...rows];
  const factor = sort.direction === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const va = a.row[sort.key];
      const vb = b.row[sort.key];
      const ma = missing(va);
      const mb = missing(vb);
      if (ma && mb) return a.index - b.index;
      if (ma) return 1;
      if (mb) return -1;
      const cmp =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "pt-BR", { sensitivity: "base", numeric: true });
      return cmp !== 0 ? cmp * factor : a.index - b.index;
    })
    .map(({ row }) => row);
}

/** Primeiro clique ordena; clicar de novo inverte o sentido. */
export function nextSort(current: TableSort | null, key: string): TableSort {
  if (current?.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: "desc" };
}
