import {
  BriefcaseBusiness,
  Globe,
  Megaphone,
  Instagram,
  Facebook,
  Linkedin,
  Music2,
  CalendarDays,
  Newspaper,
  HeartHandshake,
  Handshake,
  type LucideIcon,
} from "lucide-react";

export type SectionMeta = { id: string; title: string; description: string; icon: LucideIcon; group?: "midias" | "canais" };

/** Páginas de cada empresa, na ordem da sidebar. Mídias ficam separadas por plataforma. */
export const SECTIONS: SectionMeta[] = [
  { id: "revops", title: "RevOps & Comercial", description: "Receita, pipeline e eficiência do time comercial", icon: BriefcaseBusiness },
  { id: "site-seo", title: "Site & SEO", description: "Tráfego do site, conversão e busca orgânica", icon: Globe },
  { id: "meta-ads", title: "Tráfego Pago (Meta Ads)", description: "Investimento, retorno e eficiência das campanhas", icon: Megaphone },
  { id: "facebook", title: "Facebook", description: "Página, alcance e engajamento no Facebook", icon: Facebook, group: "midias" },
  { id: "instagram", title: "Instagram", description: "Perfil, alcance e engajamento no Instagram", icon: Instagram, group: "midias" },
  { id: "linkedin", title: "LinkedIn", description: "Perfil, página e autoridade no LinkedIn", icon: Linkedin, group: "midias" },
  { id: "tiktok", title: "TikTok", description: "Vídeos, alcance e engajamento no TikTok", icon: Music2, group: "midias" },
  { id: "eventos", title: "Eventos", description: "Participação, leads e pipeline gerado por eventos", icon: CalendarDays },
  { id: "pr", title: "Relações Públicas (PR)", description: "Presença na mídia, sentimento e share of voice", icon: Newspaper },
  { id: "endomarketing", title: "Endomarketing", description: "Engajamento e clima dos colaboradores", icon: HeartHandshake },
  { id: "parcerias", title: "Marketing de Parcerias", description: "Receita e leads gerados por parceiros", icon: Handshake },
];

export function getSection(id: string): SectionMeta | undefined {
  return SECTIONS.find((s) => s.id === id);
}
