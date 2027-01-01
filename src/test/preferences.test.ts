import { describe, expect, it } from "vitest";
import { parsePreferences, serializePreferences } from "@/lib/bi/preferences";

const BRANDS = ["micheleto-growth", "sinal", "consullex"];

describe("preferências salvas neste aparelho (período e empresa)", () => {
  it("volta ao padrão quando não há nada salvo ou o valor está quebrado", () => {
    expect(parsePreferences(null, BRANDS)).toEqual({});
    expect(parsePreferences("não é json", BRANDS)).toEqual({});
    expect(parsePreferences('"texto"', BRANDS)).toEqual({});
    expect(parsePreferences("42", BRANDS)).toEqual({});
  });

  it("restaura período simples e empresa válida", () => {
    const saved = serializePreferences({ period: { key: "7d" }, brandId: "sinal" });
    expect(parsePreferences(saved, BRANDS)).toEqual({
      period: { key: "7d" },
      brandId: "sinal",
    });
  });

  it("restaura período personalizado com as datas", () => {
    const from = new Date("2026-12-01T00:00:00.000Z");
    const to = new Date("2026-12-15T00:00:00.000Z");
    const saved = serializePreferences({
      period: { key: "custom", range: { from, to } },
      brandId: "micheleto-growth",
    });
    const parsed = parsePreferences(saved, BRANDS);
    expect(parsed.brandId).toBe("micheleto-growth");
    expect(parsed.period?.key).toBe("custom");
    expect(parsed.period?.range?.from.getTime()).toBe(from.getTime());
    expect(parsed.period?.range?.to.getTime()).toBe(to.getTime());
  });

  it("ignora empresa desconhecida e período desconhecido, sem quebrar o resto", () => {
    const raw = JSON.stringify({ brandId: "empresa-que-nao-existe", period: { key: "7d" } });
    expect(parsePreferences(raw, BRANDS)).toEqual({ period: { key: "7d" } });

    const raw2 = JSON.stringify({ brandId: "consullex", period: { key: "sempre" } });
    expect(parsePreferences(raw2, BRANDS)).toEqual({ brandId: "consullex" });
  });

  it("ignora período personalizado com data inválida ou invertida", () => {
    const invalida = JSON.stringify({
      period: { key: "custom", range: { from: "ontem", to: "2026-12-15" } },
    });
    expect(parsePreferences(invalida, BRANDS)).toEqual({});

    const invertida = JSON.stringify({
      period: {
        key: "custom",
        range: { from: "2026-12-15T00:00:00.000Z", to: "2026-12-01T00:00:00.000Z" },
      },
    });
    expect(parsePreferences(invertida, BRANDS)).toEqual({});

    const semRange = JSON.stringify({ period: { key: "custom" } });
    expect(parsePreferences(semRange, BRANDS)).toEqual({});
  });

  it("não guarda campo extra nem dado pessoal, só período e empresa", () => {
    const saved = serializePreferences({ period: { key: "30d" }, brandId: "sinal" });
    expect(Object.keys(JSON.parse(saved)).sort()).toEqual(["brandId", "period"]);
  });
});
