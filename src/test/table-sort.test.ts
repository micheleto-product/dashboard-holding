import { describe, expect, it } from "vitest";
import { nextSort, sortRows } from "@/lib/bi/table-sort";

const rows = [
  { canal: "Meta Ads", investimento: 3000, leads: 40 },
  { canal: "Google Ads", investimento: undefined, leads: 10 },
  { canal: "Instagram", investimento: 0, leads: 40 },
  { canal: "TikTok", investimento: 1500, leads: undefined },
];

describe("ordenação de tabelas do Sinal", () => {
  it("número ordena como número e Sem dado fica por último nos dois sentidos", () => {
    expect(sortRows(rows, { key: "investimento", direction: "desc" }).map((r) => r.canal)).toEqual([
      "Meta Ads",
      "TikTok",
      "Instagram",
      "Google Ads",
    ]);
    expect(sortRows(rows, { key: "investimento", direction: "asc" }).map((r) => r.canal)).toEqual([
      "Instagram",
      "TikTok",
      "Meta Ads",
      "Google Ads",
    ]);
  });

  it("zero explícito é valor, não ausência; empate mantém a ordem original", () => {
    expect(sortRows(rows, { key: "leads", direction: "desc" }).map((r) => r.canal)).toEqual([
      "Meta Ads",
      "Instagram",
      "Google Ads",
      "TikTok",
    ]);
  });

  it("texto ordena em pt-BR e sem ordenação devolve cópia na ordem original", () => {
    expect(sortRows(rows, { key: "canal", direction: "asc" }).map((r) => r.canal)).toEqual([
      "Google Ads",
      "Instagram",
      "Meta Ads",
      "TikTok",
    ]);
    const copy = sortRows(rows, null);
    expect(copy.map((r) => r.canal)).toEqual(rows.map((r) => r.canal));
    expect(copy).not.toBe(rows);
  });

  it("clicar na mesma coluna inverte o sentido", () => {
    expect(nextSort(null, "leads")).toEqual({ key: "leads", direction: "desc" });
    expect(nextSort({ key: "leads", direction: "desc" }, "leads")).toEqual({
      key: "leads",
      direction: "asc",
    });
    expect(nextSort({ key: "leads", direction: "asc" }, "canal")).toEqual({
      key: "canal",
      direction: "desc",
    });
  });
});
