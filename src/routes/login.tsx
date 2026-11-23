import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { getSessionFn } from "@/lib/auth.functions";
import { getOAuthConfigFn, getSettingsFn } from "@/lib/server-data";
import { useT } from "@/lib/i18n";
import { SiteLogo } from "@/component/brand/site-logo";
import { LoginButtons } from "@/component/auth/login-buttons";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  loader: async () => {
    const session = await getSessionFn();
    if (session) throw redirect({ to: "/dashboard" });
    const [settings, oauth] = await Promise.all([getSettingsFn(), getOAuthConfigFn()]);
    return { settings, oauth };
  },
  head: () => ({
    meta: [{ title: "Masuk · AIVISO" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const t = useT("auth");
  const { settings, oauth } = Route.useLoaderData();
  const { error } = Route.useSearch();
  const anyConfigured = oauth.google || oauth.facebook;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16 sm:py-20">
      <div className="w-full max-w-md bg-card p-6 sm:p-8">
        <hr className="mb-8 h-0.5 border-0 bg-foreground" aria-hidden="true" />
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <SiteLogo logoUrl={settings.siteLogo} size={52} className="text-foreground" />
          <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{t("subtitle")}</p>
        </div>

        {anyConfigured ? (
          <LoginButtons
            googleEnabled={oauth.google}
            facebookEnabled={oauth.facebook}
            hasError={Boolean(error)}
          />
        ) : (
          <div className="bg-accent p-4 text-center text-xs leading-relaxed text-accent-foreground">
            OAuth belum dikonfigurasi. Isi <code>GOOGLE_CLIENT_ID</code> /{" "}
            <code>GOOGLE_CLIENT_SECRET</code> dan <code>FACEBOOK_CLIENT_ID</code> /{" "}
            <code>FACEBOOK_CLIENT_SECRET</code> di file <code>.env</code>, lalu muat ulang halaman
            ini.
          </div>
        )}

        <p className="mt-8 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("noPassword")}
        </p>
      </div>
    </main>
  );
}
