import { Badge } from "@/components/ui/badge";
import { formatValue } from "@/lib/bi/format";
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
 */
export function DataTable({ spec }: { spec: TableSpec }) {
  const [firstCol, ...restCols] = spec.columns;
  return (
    <>
      <div className="grid gap-3 md:hidden">
        {spec.rows.map((row, i) => (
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
          <thead>
            <tr className="border-y bg-muted/40">
              {spec.columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "eyebrow px-5 py-2 font-medium",
                    col.align === "right" ? "text-right" : "text-left",
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {spec.rows.map((row, i) => (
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
