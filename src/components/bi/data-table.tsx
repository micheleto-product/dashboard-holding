import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatValue } from "@/lib/bi/format";
import { nextSort, sortRows, type TableSort } from "@/lib/bi/table-sort";
import type { Column, TableSpec } from "@/lib/bi/types";
import { cn } from "@/lib/utils";
import { Delta } from "./delta";

function Cell({ col, value }: { col: Column; value: string | number | undefined }) {
  // Ausência nunca vira zero: célula sem valor é "Sem dado", zero explícito continua zero.
  if (value === undefined || value === null || value === "") return <>Sem dado</>;
  if (col.format === "status") {
    const tone = col.tones?.[String(value)] ?? "neutral";
    return <Badge variant={tone}>{value}</Badge>;
  }
  if (col.format === "delta") return <Delta change={Number(value)} />;
  if (!col.format || col.format === "text") return <>{value}</>;
  return <>{formatValue(Number(value), col.format)}</>;
}

/**
 * No celular, cada linha vira um card empilhado com rótulo e valor,
 * sem rolagem horizontal. A tabela completa aparece do md para cima.
 * Clicar no título da coluna ordena (Sem dado sempre por último);
 * no celular a mesma ordenação fica num seletor simples.
 */
export function DataTable({ spec }: { spec: TableSpec }) {
  const [sort, setSort] = useState<TableSort | null>(null);
  const rows = useMemo(() => sortRows(spec.rows, sort), [spec.rows, sort]);
  const [firstCol, ...restCols] = spec.columns;

  if (spec.rows.length === 0) {
    return (
      <p role="status" className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        Sem dado neste recorte. Conecte a conta do canal ou ajuste o período para ver números reais
        aqui, sem zero fingido.
      </p>
    );
  }

  const sortLabel = sort
    ? `Ordenado por ${spec.columns.find((c) => c.key === sort.key)?.label ?? sort.key}, ${
        sort.direction === "desc" ? "do maior para o menor" : "do menor para o maior"
      }. Sem dado fica por último.`
    : "Toque no título de uma coluna para ordenar. Sem dado fica por último.";

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2 md:hidden">
        <label className="text-xs font-medium text-muted-foreground" htmlFor={`ordenar-${spec.title}`}>
          Ordenar por
        </label>
        <select
          id={`ordenar-${spec.title}`}
          className="min-h-11 rounded-lg border bg-card px-3 text-sm"
          value={sort ? `${sort.key}:${sort.direction}` : ""}
          onChange={(e) => {
            const [key, direction] = e.target.value.split(":");
            setSort(key ? { key, direction: direction === "asc" ? "asc" : "desc" } : null);
          }}
        >
          <option value="">Ordem original</option>
          {spec.columns.map((col) => (
            <optgroup key={col.key} label={col.label}>
              <option value={`${col.key}:desc`}>{col.label}: maior primeiro</option>
              <option value={`${col.key}:asc`}>{col.label}: menor primeiro</option>
            </optgroup>
          ))}
        </select>
      </div>
      <p className="sr-only" role="status">
        {sortLabel}
      </p>
      <div className="grid gap-3 md:hidden">
        {rows.map((row, i) => (
          <article key={i} className="min-w-0 rounded-lg border bg-card p-4">
            {firstCol && (
              <h3 className="text-sm font-semibold break-words">
                <Cell col={firstCol} value={row[firstCol.key]} />
              </h3>
            )}
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {restCols.map((col) => (
                <div key={col.key} className="min-w-0">
                  <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                    {col.label}
                  </dt>
                  <dd className="num mt-0.5 text-sm font-medium break-words">
                    <Cell col={col} value={row[col.key]} />
                  </dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
      <div className="hidden max-w-full overflow-x-auto md:block">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">
            {spec.title}. {sortLabel}
          </caption>
          <thead>
            <tr className="border-y bg-muted/40">
              {spec.columns.map((col) => {
                const active = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={
                      active ? (sort.direction === "asc" ? "ascending" : "descending") : undefined
                    }
                    className={cn(
                      "eyebrow px-2 py-1 font-medium",
                      col.align === "right" ? "text-right" : "text-left",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSort((s) => nextSort(s, col.key))}
                      aria-label={`Ordenar por ${col.label}`}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1 rounded-md px-3 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2",
                        col.align === "right" && "flex-row-reverse",
                        active && "text-foreground",
                      )}
                    >
                      {col.label}
                      {active ? (
                        sort.direction === "asc" ? (
                          <ArrowUp className="size-3.5" aria-hidden />
                        ) : (
                          <ArrowDown className="size-3.5" aria-hidden />
                        )
                      ) : (
                        <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b transition-colors last:border-0 hover:bg-muted/40">
                {spec.columns.map((col, ci) => (
                  <td
                    key={col.key}
                    className={cn(
                      "px-5 py-2.5 whitespace-nowrap",
                      col.align === "right" ? "num text-right" : "text-left",
                      ci === 0 ? "font-medium" : "text-muted-foreground",
                      col.align === "right" && ci > 0 && "text-foreground/90",
                    )}
                  >
                    <Cell col={col} value={row[col.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
