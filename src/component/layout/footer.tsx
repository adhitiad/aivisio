"use client";

import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { SiteLogo } from "@/component/brand/site-logo";

export function Footer({ siteName, logoUrl }: { siteName: string; logoUrl: string }) {
  const t = useT();
  const year = new Date().getFullYear();

  const productLinks = [
    { hash: "alur" as const, label: t("nav.loop") },
    { hash: "tool" as const, label: t("nav.tools") },
    { hash: "umpan-balik" as const, label: t("nav.feedback") },
  ];

  const pageLinks = [
    { href: "/about" as const, label: t("footer.about") },
    { href: "/contact" as const, label: t("footer.contact") },
    { href: "/sitemap.xml" as never, label: t("footer.sitemap") },
  ];

  const legalLinks = [
    { href: "/tos" as const, label: t("footer.tos") },
    { href: "/privacy" as const, label: t("footer.privacy") },
    { href: "/policy" as const, label: t("footer.policy") },
  ];

  return (
    <footer className="mt-auto bg-muted/40">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <SiteLogo logoUrl={logoUrl} size={28} className="text-foreground" />
              <p className="text-sm font-bold tracking-tight">{siteName || "AIVISO"}</p>
            </div>
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-muted-foreground">
              {t("footer.rights")}
            </p>
          </div>

          <nav aria-label={t("footer.product")}>
            <p className="text-xs font-semibold">{t("footer.product")}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {productLinks.map((link) => (
                <li key={link.hash}>
                  <Link to="/" hash={link.hash} className="transition-colors hover:text-foreground">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/dashboard/studio" className="transition-colors hover:text-foreground">
                  {t("nav.studio")}
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-label={t("footer.pages")}>
            <p className="text-xs font-semibold">{t("footer.pages")}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {pageLinks.map((link) => (
                <li key={link.href}>
                  <Link to={link.href} className="transition-colors hover:text-foreground">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-8 h-0.5 w-full bg-foreground/10" aria-hidden="true" />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>
            © {year} {siteName || "AIVISO"}
          </p>
          <nav className="flex flex-wrap gap-x-4 gap-y-1" aria-label={t("footer.legal")}>
            {legalLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className="transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
