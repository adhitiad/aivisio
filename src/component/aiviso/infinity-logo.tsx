"use client";

const INFINITY_PATH =
  "M 20,50 C 20,20 55,20 75,50 C 95,80 130,80 130,50 C 130,20 95,20 75,50 C 55,80 20,80 20,50 Z";

interface InfinityLogoProps {
  width?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Logo aiviso: simbol infinity satu warna aksen solid.
 * Animasi loop dihapus sesuai DESIGN.md dial MOTION 1.
 */
export function InfinityLogo({ width = 200, className = "", glow = true }: InfinityLogoProps) {
  const height = Math.round(width / 2);
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 150 100"
      role="img"
      aria-label="Logo aiviso"
      className={`text-primary ${className}`}
    >
      <defs>
        {glow && (
          <filter id="aivisoGlow" x="-40%" y="-60%" width="180%" height="220%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
      </defs>

      {/* kurva infinity utama */}
      <path
        id="aiviso-inf-path"
        d={INFINITY_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        filter={glow ? "url(#aivisoGlow)" : undefined}
      />
    </svg>
  );
}

export function AivisoWordmark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "text-6xl sm:text-7xl" : size === "md" ? "text-3xl" : "text-xl";
  return (
    <span className={`font-bold tracking-tight ${cls}`}>
      <span className="text-brand-gradient">ai</span>
      <span className="text-foreground">viso</span>
    </span>
  );
}
