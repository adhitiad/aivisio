import { createFileRoute } from "@tanstack/react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import { useT } from "@/lib/i18n";
import { getSettingsFn } from "@/lib/server-data";
import { MarkdownView } from "@/component/aiviso/markdown-view";
import { PageIntro } from "@/component/public/page-intro";
import { TOOLS } from "@/lib/tools";
import { FEEDBACK_SURFACES } from "@/lib/youtube/feedback";
import { AGENT_COUNT } from "@/lib/video/config";

export const Route = createFileRoute("/about")({
  loader: () => getSettingsFn(),
  head: () => ({ meta: [{ title: "Tentang · AIVISO" }] }),
  component: AboutPage,
});

function AboutPage() {
  const t = useT();
  const settings = Route.useLoaderData();

  const title = settings.aboutTitle.trim() || t("pages.about.title");
  const body = settings.aboutBody.trim() || t("pages.about.body");

  const facts = [
    { value: String(TOOLS.length), label: t("hero.factTools") },
    { value: String(AGENT_COUNT), label: t("hero.factAgents") },
    { value: String(FEEDBACK_SURFACES.length), label: t("hero.factSurfaces") },
  ];

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
      <PageIntro eyebrow={t("pages.about.eyebrow")} title={title} lede={t("pages.about.lede")} />

      <div className="mt-10">
        <MarkdownView content={body} />
      </div>

      <dl className="mt-10 grid grid-cols-3 gap-6">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-muted-foreground">{fact.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>

      {(settings.contactEmail || settings.contactPhone || settings.contactAddress) && (
        <section className="mt-12">
          <h2 className="text-xl font-semibold tracking-tight">{t("footer.contact")}</h2>
          <ul className="mt-4 grid gap-3 text-sm">
            {settings.contactEmail && (
              <li className="flex items-center gap-2 py-1">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="transition-colors hover:text-muted-foreground"
                >
                  {settings.contactEmail}
                </a>
              </li>
            )}
            {settings.contactPhone && (
              <li className="flex items-center gap-2 py-1">
                <Phone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {settings.contactPhone}
              </li>
            )}
            {settings.contactAddress && (
              <li className="flex items-center gap-2 py-1">
                <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {settings.contactAddress}
              </li>
            )}
          </ul>
        </section>
      )}
    </main>
  );
}
