import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/component/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/component/ui/tabs";
import { useT } from "@/lib/i18n";
import { VideoStudio } from "@/component/aiviso/video-studio";
import { TOOLS } from "@/lib/tools";
import { FEEDBACK_SURFACES } from "@/lib/youtube/feedback";
import {
  AGENT_COUNT,
  DEFAULT_ASPECT,
  LONG_SCENES,
  SCENE_SEC,
  SHORT_SCENES,
} from "@/lib/video/config";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AIVISO — Studio Pertumbuhan YouTube Bertenaga AI" },
      {
        name: "description",
        content:
          "Studio YouTube Indonesia: riset niche, skrip, render video, dan analitik pasca-tayang dalam satu loop kerja.",
      },
    ],
    links: [{ rel: "icon", type: "image/svg+xml", href: "/icon.svg" }],
  }),
  component: LandingBoard,
});

const METRICS = ["views", "impressions", "ctr", "retention", "revenue"] as const;
const LOOP_STEPS = ["research", "write", "produce", "feedback"] as const;
const LIMITS = ["advisory", "data", "promise"] as const;

function LandingBoard() {
  const t = useT();
  const [format, setFormat] = useState<"short" | "long">("short");

  useEffect(() => {
    document.documentElement.setAttribute("data-app-hydrated", "true");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = document.querySelectorAll<HTMLElement>("[data-reveal]");
    nodes.forEach((node, index) => {
      node.animate(
        [
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 700,
          delay: index * 50,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          fill: "both",
        }
      );
    });
  }, []);

  const scrollTo = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scenes = format === "short" ? SHORT_SCENES : LONG_SCENES;
  const seconds = scenes * SCENE_SEC;
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const aspect = format === "short" ? DEFAULT_ASPECT.short : DEFAULT_ASPECT.long;

  return (
    <main data-landing="" className="flex-1">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <section className="grid gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1fr] lg:items-start lg:gap-16 lg:py-20">
          <div data-reveal>
            <h1 className="font-semibold leading-[1.02] tracking-tight text-xl sm:text-3xl lg:text-4xl">
              {t("hero.titleA")}
              <br />
              {t("hero.titleB")}
            </h1>
            <p data-reveal className="mt-5 max-w-xl text-base leading-relaxed text-foreground">
              {t("hero.standfirst")}
            </p>

            <div data-reveal className="mt-7 flex flex-wrap items-center gap-2">
              <Button
                asChild
                size="lg"
                className="h-11 bg-foreground px-5 font-semibold text-background hover:bg-foreground/90"
              >
                <Link to="/login" search={{ error: undefined }}>
                  {t("hero.ctaPrimary")}
                </Link>
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="h-11 px-5"
                data-scroll-target="alur"
                onClick={() => scrollTo("alur")}
              >
                {t("hero.ctaSecondary")}
              </Button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {t("hero.signInNote")}
            </p>

            <dl data-reveal className="mt-10 grid max-w-md grid-cols-3 gap-6">
              <div>
                <dt className="text-xs text-muted-foreground">{t("hero.factTools")}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{TOOLS.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("hero.factAgents")}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{AGENT_COUNT}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("hero.factSurfaces")}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">
                  {FEEDBACK_SURFACES.length}
                </dd>
              </div>
            </dl>
          </div>

          <div data-reveal className="relative">
            <img
              src="/assets/hero-render.png"
              alt="Tampilan rencana render AIVISO"
              className="w-full h-auto rounded-xl"
              loading="eager"
              decoding="async"
            />
          </div>
          <div data-reveal data-testid="render-plan" className="bg-card p-5 sm:p-7 mt-6 lg:mt-0">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">{t("hero.renderTitle")}</p>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                {t("hero.renderStatus")}
              </span>
            </div>

            <Tabs
              value={format}
              onValueChange={(value) => setFormat(value as "short" | "long")}
              className="mt-4"
            >
              <TabsList className="h-10" aria-label={t("hero.renderFormatLabel")}>
                <TabsTrigger value="short" className="h-9 px-4">
                  {t("hero.renderShort")}
                </TabsTrigger>
                <TabsTrigger value="long" className="h-9 px-4">
                  {t("hero.renderLong")}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <p className="mt-6 text-4xl font-semibold leading-none tracking-tight tabular-nums">
              {clock}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{t("hero.renderDurationNote")}</p>

            <dl className="mt-6 grid grid-cols-3 gap-4">
              <div>
                <dt className="text-xs text-muted-foreground">{t("hero.renderAspect")}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{aspect}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("hero.renderScenes")}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{scenes}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("hero.renderAgents")}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{AGENT_COUNT}</dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap gap-1" aria-hidden="true">
              {Array.from({ length: scenes }, (_, index) => (
                <span key={index} className="h-4 w-2 bg-foreground/15" />
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {t("hero.sceneNote", { scenes, seconds: SCENE_SEC })}
            </p>
          </div>
        </section>

        <hr className="h-0.5 border-0 bg-foreground" aria-hidden="true" />

        <section id="alur" className="scroll-mt-20 py-14 sm:py-20" data-reveal>
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div data-reveal>
              <h2
                data-reveal
                className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
              >
                {t("loop.title")}
              </h2>
              <p data-reveal className="max-w-xl text-base leading-relaxed text-foreground lg:pt-7">
                {t("loop.lede")}
              </p>
            </div>
            <div className="relative mt-10 lg:mt-0">
              <img
                src="/assets/loop-section.png"
                alt="Illustrasi alur kerja kreator"
                className="w-full h-auto rounded-xl"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>

          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {LOOP_STEPS.map((step) => (
              <li data-reveal key={step} className="bg-card p-5">
                <h3 className="text-xl font-semibold tracking-tight">{t(`loop.${step}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  {t(`loop.${step}.body`)}
                </p>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  {t(`loop.${step}.detail`)}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <hr className="h-0.5 border-0 bg-foreground" aria-hidden="true" />

        <section id="tool" className="scroll-mt-20 py-14 sm:py-20" data-reveal>
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div data-reveal>
              <h2
                data-reveal
                className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
              >
                {t("toolIndex.title", { count: TOOLS.length })}
              </h2>
              <p data-reveal className="max-w-xl text-base leading-relaxed text-foreground lg:pt-7">
                {t("toolIndex.lede")}
              </p>
            </div>
            <div className="relative mt-10 lg:mt-0">
              <img
                src="/assets/tool-index.png"
                alt="Daftar tool AIVISO"
                className="w-full h-auto rounded-xl"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>

          <ol data-testid="tool-index" className="mt-8">
            {TOOLS.map((tool) => (
              <li data-reveal key={tool.id} className="odd:bg-muted/30">
                <Link
                  to="/dashboard/studio"
                  className="group grid gap-2 px-2 py-5 sm:grid-cols-[12rem_1fr_auto] sm:items-baseline"
                >
                  <span className="text-lg font-semibold tracking-tight">
                    {t(`toolIndex.items.${tool.id}.name`)}
                  </span>
                  <span className="max-w-xl text-sm leading-relaxed text-foreground">
                    {t(`toolIndex.items.${tool.id}.tagline`)}
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:text-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <hr className="h-0.5 border-0 bg-foreground" aria-hidden="true" />

        <section id="umpan-balik" className="scroll-mt-20 py-14 sm:py-20" data-reveal>
          <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2
                data-reveal
                className="max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
              >
                {t("feedback.title")}
              </h2>
              <p data-reveal className="mt-4 max-w-xl text-base leading-relaxed text-foreground">
                {t("feedback.lede")}
              </p>

              <p data-reveal className="mt-8 text-sm font-semibold">
                {t("feedback.surfacesTitle")}
              </p>
              <ol className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
                {FEEDBACK_SURFACES.map((surface) => (
                  <li data-reveal key={surface} className="text-sm">
                    {t(`feedback.surfaces.${surface}`)}
                  </li>
                ))}
              </ol>
            </div>

            <div className="bg-card p-5 sm:p-6" data-testid="analytics-panel">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold">{t("feedback.panelTitle")}</p>
                <span className="text-xs text-muted-foreground">{t("feedback.panelStatus")}</span>
              </div>

              <ul className="mt-4">
                {METRICS.map((metric) => (
                  <li
                    data-reveal
                    key={metric}
                    className="flex items-baseline justify-between gap-4 py-2 text-sm"
                  >
                    <span className="text-muted-foreground">{t(`feedback.metrics.${metric}`)}</span>
                    <span className="font-mono text-muted-foreground">—</span>
                  </li>
                ))}
              </ul>

              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {t("feedback.panelNote")}
              </p>

              <div className="mt-5 bg-muted p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">{t("feedback.insightTitle")}</p>
                  <span className="text-xs text-muted-foreground">
                    {t("feedback.insightStatus")}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {t("feedback.insightBody")}
                </p>
              </div>
              <div className="relative mt-6">
                <img
                  src="/assets/feedback-panel.png"
                  alt="Panel analitik channel AIVISO"
                  className="w-full h-auto rounded-xl"
                  loading="lazy"
                  decoding="async"
                />
              </div>
            </div>
          </div>
        </section>

        <hr className="h-0.5 border-0 bg-foreground" aria-hidden="true" />

        <section className="py-14 sm:py-20" data-reveal>
          <h2
            data-reveal
            className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
          >
            {t("limits.title")}
          </h2>
          <div className="mt-8 grid gap-8 sm:grid-cols-3">
            {LIMITS.map((item) => (
              <div data-reveal key={item}>
                <h3 className="text-lg font-semibold tracking-tight">
                  {t(`limits.${item}.title`)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  {t(`limits.${item}.body`)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <hr className="h-0.5 border-0 bg-foreground" aria-hidden="true" />

        <section id="video" className="scroll-mt-20 py-14 sm:py-20" data-reveal>
          <div data-reveal>
            <h2
              data-reveal
              className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
            >
              {t("studioSection.title")}
            </h2>
            <div>
              <p data-reveal className="max-w-xl text-base leading-relaxed text-foreground lg:pt-7">
                {t("studioSection.lede")}
              </p>
              <p data-reveal className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {t("studioSection.signInNote")}
              </p>
            </div>
          </div>
          <div className="mt-8 overflow-hidden bg-card px-4 py-5 sm:p-6">
            <VideoStudio />
          </div>
          <div className="mt-8 relative">
            <video
              src="/assets/ui-demo.mp4"
              className="w-full h-auto rounded-xl"
              loop
              muted
              playsInline
              poster="/assets/hero-render.png"
              preload="metadata"
            />
          </div>
        </section>

        <section className="pb-16 sm:pb-20 border-t border-foreground/20 " data-reveal>
          <div className="bg-foreground p-6 text-background sm:p-12">
            <h2
              data-reveal
              className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
            >
              {t("closing.title")}
            </h2>
            <p data-reveal className="mt-3 max-w-xl text-base leading-relaxed text-background/75">
              {t("closing.body")}
            </p>
            <Button
              data-reveal
              asChild
              size="lg"
              className="mt-6 h-11 bg-background px-5 font-semibold text-foreground hover:bg-background/90"
            >
              <Link to="/login" search={{ error: undefined }}>
                {t("closing.cta")}
              </Link>
            </Button>
            <p className="mt-4 text-xs text-background/65">{t("closing.note")}</p>
          </div>
        </section>
      </div>
    </main>
  );
}
