import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Logo própria do Sinal (30/12/2026).
 *
 * Conceito: quatro barras de sinal ascendentes em azul tecnológico e verde
 * leve, ligadas por uma linha de decisão branca. O nó sobre o terceiro pico
 * é o ponto de decisão de Growth; o ponto verde no topo emite os arcos do
 * sinal. Não usa o M da Micheleto Company em nenhuma superfície do app.
 * A mesma geometria vive em public/icon.svg e nos PNGs gerados por
 * scripts/generate-brand-assets.mjs.
 */
export function SinalMark({
  className,
  tile = true,
  label,
}: {
  className?: string;
  /** Fundo azul profundo do ícone; desligue para usar sobre fundo escuro. */
  tile?: boolean;
  /** Sem label, o símbolo é decorativo (o nome Sinal vai ao lado). */
  label?: string;
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      viewBox="0 0 512 512"
      className={cn("shrink-0", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {tile && (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#07182E" />
              <stop offset="1" stopColor="#0B2A4A" />
            </linearGradient>
          </defs>
          <rect width="512" height="512" fill={`url(#${gradientId})`} />
        </>
      )}
      <path d="M96 392 V334 Q96 308 122 308 Q148 308 148 334 V392 Z" fill="#1456B8" />
      <path d="M182 392 V272 Q182 246 208 246 Q234 246 234 272 V392 Z" fill="#1D6FE0" />
      <path d="M268 392 V210 Q268 184 294 184 Q320 184 320 210 V392 Z" fill="#22B8CF" />
      <path d="M354 392 V148 Q354 122 380 122 Q406 122 406 148 V392 Z" fill="#7FE3B1" />
      <path
        d="M82 338 L430 108"
        stroke="#030C18"
        strokeOpacity="0.35"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path d="M82 330 L430 100" stroke="#F4F8FC" strokeWidth="30" strokeLinecap="round" />
      <g fill="none" stroke="#7FE3B1" strokeLinecap="round">
        <path d="M444.9 58.7 A44 44 0 0 1 471.9 113.6" strokeOpacity="0.59" strokeWidth="10" />
        <path d="M451.6 39.9 A64 64 0 0 1 490.9 119.8" strokeOpacity="0.31" strokeWidth="10" />
      </g>
      <circle cx="294" cy="190" r="27" fill="#07182E" stroke="#7FE3B1" strokeWidth="11" />
      <circle cx="294" cy="190" r="9" fill="#F4F8FC" />
      <circle cx="430" cy="100" r="24" fill="#7FE3B1" stroke="#07182E" strokeWidth="8" />
    </svg>
  );
}

export function SinalLogo({
  className,
  markClassName = "size-9 rounded-[9px]",
  subtitle = true,
  nameClassName = "text-base",
}: {
  className?: string;
  markClassName?: string;
  subtitle?: boolean;
  nameClassName?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <SinalMark className={markClassName} />
      <span className="grid min-w-0 leading-tight">
        <span className={cn("truncate font-display font-bold tracking-tight", nameClassName)}>
          Sinal
        </span>
        {subtitle && (
          <span className="truncate text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Growth Intelligence
          </span>
        )}
      </span>
    </span>
  );
}
