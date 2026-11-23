import { createFileRoute } from "@tanstack/react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import { useT } from "@/lib/i18n";
import { getSettingsFn } from "@/lib/server-data";
import { ContactForm } from "@/component/contact/contact-form";
import { PageIntro } from "@/component/public/page-intro";

export const Route = createFileRoute("/contact")({
  loader: () => getSettingsFn(),
  head: () => ({ meta: [{ title: "Kontak · AIVISO" }] }),
  component: ContactPage,
});

function ContactPage() {
  const t = useT();
  const settings = Route.useLoaderData();

  const details: Array<{ icon: typeof Mail; value: string; href?: string }> = [];
  if (settings.contactEmail) {
    details.push({
      icon: Mail,
      value: settings.contactEmail,
      href: `mailto:${settings.contactEmail}`,
    });
  }
  if (settings.contactPhone) details.push({ icon: Phone, value: settings.contactPhone });
  if (settings.contactAddress) details.push({ icon: MapPin, value: settings.contactAddress });

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
      <PageIntro
        eyebrow={t("pages.contact.eyebrow")}
        title={t("pages.contact.title")}
        lede={t("pages.contact.subtitle")}
      />

      <div className="mt-10 grid gap-10 md:grid-cols-[0.8fr_1.2fr] md:gap-14">
        <div>
          {details.length > 0 ? (
            <ul className="grid gap-3 text-sm">
              {details.map((detail) => {
                const Icon = detail.icon;
                return (
                  <li key={detail.value} className="flex items-start gap-2 py-1">
                    <Icon
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {detail.href ? (
                      <a
                        href={detail.href}
                        className="transition-colors hover:text-muted-foreground"
                      >
                        {detail.value}
                      </a>
                    ) : (
                      <span>{detail.value}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm leading-relaxed text-foreground">
              {t("pages.contact.noDetails")}
            </p>
          )}
        </div>

        <ContactForm />
      </div>
    </main>
  );
}
