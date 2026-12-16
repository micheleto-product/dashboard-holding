/**
 * Registro de empresas da Micheleto Company, selecionadas por Guilherme.
 * Sidebar, resumo da holding, integrações e páginas por empresa derivam daqui.
 * Os números exibidos continuam sendo dados de demonstração identificados
 * até conectores reais substituírem os builders de amostra.
 */
export const HOLDING_NAME = "Micheleto Company";

export type Brand = {
  id: string;
  name: string;
  segment: string;
  initials: string;
  /** Relative size of the business (1 = largest). Scales volume metrics. */
  scale: number;
  /** Typical goal attainment in % — drives the health badge in sample data. */
  goalBias: number;
};

export const BRANDS: Brand[] = [
  {
    id: "sinal",
    name: "Sinal",
    segment: "Inteligência de Growth",
    initials: "S",
    scale: 1,
    goalBias: 104,
  },
  {
    id: "micheleto-growth",
    name: "Micheleto Growth",
    segment: "Marca pessoal · CEO-Led",
    initials: "MG",
    scale: 0.45,
    goalBias: 96,
  },
  {
    id: "consullex",
    name: "Consullex",
    segment: "Produto digital",
    initials: "C",
    scale: 0.62,
    goalBias: 88,
  },
  {
    id: "abrigo",
    name: "Abrigo",
    segment: "Impacto social",
    initials: "A",
    scale: 0.38,
    goalBias: 73,
  },
  {
    id: "binah",
    name: "Binah",
    segment: "Produto digital",
    initials: "B",
    scale: 0.3,
    goalBias: 81,
  },
  {
    id: "nexo",
    name: "Nexo",
    segment: "Produto digital",
    initials: "N",
    scale: 0.24,
    goalBias: 69,
  },
];

/** Apelidos antigos aceitos só na importação, para CSVs anteriores não quebrarem. */
export const BRAND_IMPORT_ALIASES: Record<string, string> = {
  "empresa-a": "sinal",
  "empresa a": "sinal",
  "empresa-b": "consullex",
  "empresa b": "consullex",
  "empresa-c": "abrigo",
  "empresa c": "abrigo",
};

export function getBrand(id: string): Brand | undefined {
  return BRANDS.find((b) => b.id === id);
}
