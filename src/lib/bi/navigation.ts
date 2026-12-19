import {
  BookOpen,
  BriefcaseBusiness,
  FileSpreadsheet,
  FlaskConical,
  Grid3X3,
  Layers3,
  LayoutDashboard,
  MonitorSmartphone,
  Network,
  Sparkles,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";

import { SECTIONS, type SectionMeta } from "./sections.meta";

export type NavigationItem = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  target:
    | { kind: "home" }
    | { kind: "assistant" }
    | { kind: "accounts" }
    | { kind: "growth"; view: string }
    | { kind: "brand-section"; section: string };
};

export type NavigationGroup = {
  id: string;
  label: string;
  items: NavigationItem[];
};

/**
 * Navegação principal do Sinal.
 *
 * Growth é organizado pelas quatro leituras do roadmap: canal, pilar,
 * plataforma e mapa de calor. RevOps fica em grupo próprio porque é a
 * operação comercial/receita, não um canal de aquisição.
 */
export const GROWTH_NAVIGATION: NavigationItem[] = [
  {
    id: "growth-canais",
    title: "Por canal",
    description: "Desempenho agregado dos 16 canais",
    icon: Network,
    target: { kind: "growth", view: "canais" },
  },
  {
    id: "growth-pilares",
    title: "Por pilar",
    description: "Cobertura e métricas dos nove pilares",
    icon: Layers3,
    target: { kind: "growth", view: "pilares" },
  },
  {
    id: "growth-plataformas",
    title: "Por plataforma",
    description: "Leitura comparável entre plataformas",
    icon: MonitorSmartphone,
    target: { kind: "growth", view: "plataformas" },
  },
  {
    id: "growth-mapa",
    title: "Mapa de calor",
    description: "Canal × pilar e ausência de dado",
    icon: Grid3X3,
    target: { kind: "growth", view: "mapa" },
  },
  {
    id: "growth-catalogo",
    title: "Catálogo e métricas",
    description: "Taxonomia, fórmulas e integridade",
    icon: BookOpen,
    target: { kind: "growth", view: "catalogo" },
  },
  {
    id: "growth-importar",
    title: "Importação universal",
    description: "CSV validado para substituir a demonstração",
    icon: Upload,
    target: { kind: "growth", view: "importar" },
  },
  {
    id: "growth-experimentos",
    title: "Experimentos e decisões",
    description: "Hipótese, critério, aprendizado e decisão",
    icon: FlaskConical,
    target: { kind: "growth", view: "experimentos" },
  },
  {
    id: "growth-relatorios",
    title: "Relatórios",
    description: "Exportação conferível dos registros",
    icon: FileSpreadsheet,
    target: { kind: "growth", view: "relatorios" },
  },
];

export const CORPORATE_NAVIGATION: NavigationItem[] = [
  {
    id: "resumo",
    title: "Resumo Executivo",
    description: "Visão consolidada da holding",
    icon: LayoutDashboard,
    target: { kind: "home" },
  },
  {
    id: "contas",
    title: "Contas e permissões",
    description: "Administrador cria contas da holding",
    icon: Users,
    target: { kind: "accounts" },
  },
  {
    id: "assistente",
    title: "Assistente IA Executivo",
    description: "Perguntas sobre a leitura atual",
    icon: Sparkles,
    target: { kind: "assistant" },
  },
];

export const REVOPS_SECTION: SectionMeta =
  SECTIONS.find((section) => section.id === "revops") ?? SECTIONS[0]!;

/** Mídias separadas por plataforma, como Guilherme pediu. */
export const MEDIA_SECTIONS: SectionMeta[] = SECTIONS.filter(
  (section) => section.group === "midias",
);

/** Páginas operacionais de canal da empresa, sem RevOps e sem Mídias. */
export const CHANNEL_SECTIONS: SectionMeta[] = SECTIONS.filter(
  (section) => section.id !== REVOPS_SECTION.id && section.group !== "midias",
);

export const REVOPS_NAVIGATION: NavigationItem[] = [
  {
    id: "revops-comercial",
    title: REVOPS_SECTION.title,
    description: REVOPS_SECTION.description,
    icon: BriefcaseBusiness,
    target: { kind: "brand-section", section: REVOPS_SECTION.id },
  },
];

export const DEFAULT_BRAND_SECTION = CHANNEL_SECTIONS[0]?.id ?? REVOPS_SECTION.id;

export function navigationGroups(brandName: string): NavigationGroup[] {
  return [
    { id: "corporativo", label: "Visão Corporativa", items: CORPORATE_NAVIGATION },
    { id: "growth", label: "Growth", items: GROWTH_NAVIGATION },
    { id: "revops", label: "RevOps", items: REVOPS_NAVIGATION },
    {
      id: "midias-empresa",
      label: `${brandName} · Mídias`,
      items: MEDIA_SECTIONS.map((section) => ({
        id: `midia-${section.id}`,
        title: section.title,
        description: section.description,
        icon: section.icon,
        target: { kind: "brand-section", section: section.id },
      })),
    },
    {
      id: "canais-empresa",
      label: `${brandName} · Canais`,
      items: CHANNEL_SECTIONS.map((section) => ({
        id: `canal-${section.id}`,
        title: section.title,
        description: section.description,
        icon: section.icon,
        target: { kind: "brand-section", section: section.id },
      })),
    },
  ];
}
