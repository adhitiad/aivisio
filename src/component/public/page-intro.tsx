import type { ReactNode } from "react";

/**
 * Kepala halaman publik: label, judul, satu paragraf, lalu garis 2px sebagai
 * penanda transisi (motif garis data di DESIGN.md).
 */
export function PageIntro({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  children?: ReactNode;
}) {
  return (
    <header>
      <p className="text-xs font-medium text-muted-foreground">{eyebrow}</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        {title}
      </h1>
      {lede ? (
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground">{lede}</p>
      ) : null}
      {children}
      <hr className="mt-8 h-0.5 border-0 bg-foreground" aria-hidden="true" />
    </header>
  );
}
