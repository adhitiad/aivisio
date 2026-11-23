import { useEffect, useMemo, type ReactNode } from "react";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { DbClient, DbProvider } from "@tanstack/react-db";
import { I18nextProvider } from "react-i18next";
import { ThemeProvider } from "@/component/theme-provider";
import { Toaster } from "@/component/ui/sonner";
import { Navbar } from "@/component/layout/navbar";
import { Footer } from "@/component/layout/footer";
import { RootNotFound } from "@/component/layout/root-not-found";
import { RootError } from "@/component/layout/root-error";
import { createI18n } from "@/lib/i18n";
import { getSessionFn } from "@/lib/auth.functions";
import { getLocaleFn, getSettingsFn } from "@/lib/server-data";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../styles.css";
import "../styles/taste.css";
import "./fonts.css";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    const [locale, settings, session] = await Promise.all([
      getLocaleFn(),
      getSettingsFn(),
      getSessionFn(),
    ]);
    return { locale, settings, session };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "AIVISO: Studio Pertumbuhan YouTube Bertenaga AI" },
      {
        name: "description",
        content:
          "Studio pertumbuhan YouTube untuk kreator Indonesia: rencana channel, riset niche, skrip, strategi algoritma, dan workflow produksi. Berbahasa Indonesia.",
      },
      { property: "og:site_name", content: "AIVISO" },
      { property: "og:type", content: "website" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "icon", type: "image/svg+xml", href: "/icon.svg" }],
  }),
  component: RootComponent,
  notFoundComponent: RootNotFound,
  errorComponent: RootError,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { locale, settings, session } = Route.useLoaderData();
  const i18n = useMemo(() => createI18n(locale), [locale]);
  const dbClient = useMemo(() => new DbClient({ queryClient }), [queryClient]);

  // Marker hidrasi global: E2E menunggu ini sebelum mengklik tombol SSR.
  useEffect(() => {
    document.documentElement.setAttribute("data-app-hydrated", "true");
  }, []);

  return (
    <RootDocument locale={locale}>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <DbProvider client={dbClient}>
            <ThemeProvider
              attribute="class"
              defaultTheme="light"
              enableSystem={false}
              disableTransitionOnChange
            >
              <div className="relative flex min-h-screen flex-col overflow-x-clip">
                <Navbar
                  siteName={settings.siteName || "AIVISO"}
                  logoUrl={settings.siteLogo}
                  user={
                    session?.user
                      ? {
                          name: session.user.name ?? null,
                          email: session.user.email ?? null,
                          image: session.user.image ?? null,
                        }
                      : null
                  }
                />
                <div className="flex flex-1 flex-col">
                  <Outlet />
                </div>
                <Footer siteName={settings.siteName || "AIVISO"} logoUrl={settings.siteLogo} />
              </div>
              <Toaster />
            </ThemeProvider>
          </DbProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </RootDocument>
  );
}

/**
 * Scroll handler yang sejak SSR-parse sudah aktif (sebelum TanStack Start
 * lazy-load route chunk). Tangkap klik CTA di `[data-scroll-target]` agar
 * klik tidak tertelan di jendela hydration (banyak orang menekan CTA tepat
 * setelah halaman muncul). Retry sampai stabil — TanStack Router reset scroll
 * ke 0 di awal hydration, smooth scroll mungkin terputus, dan sebaliknya
 * retry tetap mengawasi reset-an hasil smooth scroll baru.
 */
const PRE_HYDRATION_SCROLL_SCRIPT = `(function () {
  if (typeof document === "undefined") return
  var MAX_MS = 6000
  var INTERVAL = 100
  var TOLERANCE = 240
  var MIN_SETTLE_MS = 400
  var STABLE_CHECKS = 20

  function scrollOnce(el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  document.addEventListener("click", function (event) {
    var target = event.target
    if (!target || typeof target.closest !== "function") return
    var trigger = target.closest("[data-scroll-target]")
    if (!trigger) return
    var elementId = trigger.getAttribute("data-scroll-target")
    var element = elementId ? document.getElementById(elementId) : null
    if (!element) return

    var startedAt = Date.now()
    var lastScrollY = -1
    var stableChecks = 0

    var attempt = function () {
      var now = window.scrollY
      var top = element.getBoundingClientRect().top
      var changed = now !== lastScrollY
      if (changed) stableChecks = 0
      else stableChecks += 1
      lastScrollY = now

      var settled = now > 0 && top < TOLERANCE && Date.now() - startedAt > MIN_SETTLE_MS
      if (settled && stableChecks >= STABLE_CHECKS) return
      if (Date.now() - startedAt >= MAX_MS) return
      if (!settled || changed) scrollOnce(element)
      setTimeout(attempt, INTERVAL)
    }
    scrollOnce(element)
    lastScrollY = window.scrollY
    setTimeout(attempt, INTERVAL)
  }, true)

  window.__aivisoPreHydrationScroll = true
})();`;

function RootDocument({ children, locale }: Readonly<{ children: ReactNode; locale: string }>) {
  return (
    <html lang={locale} suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        <HeadContent />
        <script
          id="aiviso-pre-hydration-scroll"
          dangerouslySetInnerHTML={{ __html: PRE_HYDRATION_SCROLL_SCRIPT }}
        />
      </head>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Scripts />
      </body>
    </html>
  );
}
