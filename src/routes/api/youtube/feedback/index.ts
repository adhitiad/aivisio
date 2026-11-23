import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { rateLimit } from "@/lib/rate-limit";
import { analyzePostPublishFeedback } from "@/lib/youtube/feedback";
import type { Prisma } from "@prisma/client";

const analyzeSchema = z.object({ publicationId: z.string().uuid() }).strict();
const evaluateSchema = z
  .object({
    insightId: z.string().uuid(),
    status: z.enum(["evaluated", "rejected"]),
  })
  .strict();

export const Route = createFileRoute("/api/youtube/feedback/")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
        const url = new URL(request.url);
        const channelId = url.searchParams.get("channelId") ?? undefined;
        const insights = await db.youtubeFeedbackInsight.findMany({
          where: { userId: session.user.id, ...(channelId ? { channelId } : {}) },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            channelId: true,
            publicationId: true,
            youtubeVideoId: true,
            capturedOn: true,
            experimentId: true,
            evaluationStatus: true,
            evaluatedAt: true,
            payload: true,
            createdAt: true,
          },
        });
        return Response.json({ insights }, { headers: { "Cache-Control": "private, no-store" } });
      },

      POST: async ({ request }: { request: Request }) => {
        const originDenied = sameOriginGuard(request);
        if (originDenied) return originDenied;
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
        if (!rateLimit("youtube-feedback:" + session.user.id, 20, 60 * 60 * 1000)) {
          return Response.json({ error: "Batas analisis feedback tercapai." }, { status: 429 });
        }

        let body: unknown;
        try {
          const raw = await request.text();
          if (new TextEncoder().encode(raw).byteLength > 4_000) {
            return Response.json({ error: "Payload terlalu besar." }, { status: 413 });
          }
          body = JSON.parse(raw);
        } catch {
          return Response.json({ error: "Body tidak valid." }, { status: 400 });
        }
        const parsed = analyzeSchema.safeParse(body);
        if (!parsed.success)
          return Response.json({ error: "ID publikasi tidak valid." }, { status: 400 });

        const publication = await db.youtubePublication.findFirst({
          where: { id: parsed.data.publicationId, userId: session.user.id },
          select: {
            id: true,
            channelId: true,
            videoProjectId: true,
            youtubeVideoId: true,
            publishedAt: true,
            title: true,
          },
        });
        if (!publication)
          return Response.json({ error: "Publikasi tidak ditemukan." }, { status: 404 });
        if (!publication.youtubeVideoId)
          return Response.json(
            { error: "Publikasi belum memiliki video ID dari YouTube." },
            { status: 409 }
          );

        const snapshots = await db.youtubeVideoPerformanceSnapshot.findMany({
          where: { channelId: publication.channelId, videoId: publication.youtubeVideoId },
          orderBy: { capturedOn: "desc" },
          take: 2,
        });
        const current = snapshots[0];
        const previous = snapshots[1];
        const countries = current
          ? await db.youtubeCountryPerformanceSnapshot.findMany({
              where: { channelId: publication.channelId, capturedOn: current.capturedOn },
              orderBy: { views: "desc" },
              take: 20,
            })
          : [];

        const experimentVariant = await db.thumbnailVariant.findFirst({
          where: {
            videoProjectId: publication.videoProjectId,
            experimentId: { not: null },
          },
          orderBy: { createdAt: "desc" },
          select: { experimentId: true, qualityScore: true },
        });
        const experiment = experimentVariant?.experimentId
          ? {
              experimentId: experimentVariant.experimentId,
              concepts: (
                await db.thumbnailVariant.findMany({
                  where: { experimentId: experimentVariant.experimentId },
                  select: { concept: true },
                  orderBy: { createdAt: "asc" },
                })
              ).map((row) => row.concept),
              selectedConcept:
                (
                  await db.thumbnailVariant.findFirst({
                    where: { experimentId: experimentVariant.experimentId, isSelected: true },
                    select: { concept: true },
                  })
                )?.concept ?? null,
              qualityScore: experimentVariant.qualityScore,
            }
          : null;

        const niche = await db.youtubeNicheProfile.findUnique({
          where: { channelId: publication.channelId },
          select: { niche: true, subNiche: true, contentPillars: true },
        });
        let contentPillars: string[] = [];
        try {
          const raw = JSON.parse(niche?.contentPillars ?? "[]") as unknown;
          if (Array.isArray(raw)) contentPillars = raw.filter((x) => typeof x === "string");
        } catch {
          contentPillars = [];
        }

        const result = analyzePostPublishFeedback({
          userId: session.user.id,
          publication: {
            id: publication.id,
            channelId: publication.channelId,
            videoProjectId: publication.videoProjectId,
            youtubeVideoId: publication.youtubeVideoId,
            publishedAt: publication.publishedAt,
            title: publication.title,
          },
          performance: current
            ? {
                capturedOn: current.capturedOn,
                views: current.views,
                estimatedMinutesWatched: current.estimatedMinutesWatched,
                averageViewDuration: current.averageViewDuration,
                averageViewPercentage: current.averageViewPercentage,
                impressions: current.impressions,
                impressionsCtr: current.impressionsCtr,
                estimatedRevenue: current.estimatedRevenue,
                estimatedAdRevenue: current.estimatedAdRevenue,
              }
            : null,
          previousPerformance: previous
            ? {
                capturedOn: previous.capturedOn,
                views: previous.views,
                estimatedMinutesWatched: previous.estimatedMinutesWatched,
                averageViewDuration: previous.averageViewDuration,
                averageViewPercentage: previous.averageViewPercentage,
                impressions: previous.impressions,
                impressionsCtr: previous.impressionsCtr,
                estimatedRevenue: previous.estimatedRevenue,
                estimatedAdRevenue: previous.estimatedAdRevenue,
              }
            : null,
          countries: countries.map((row) => ({
            countryCode: row.countryCode,
            views: row.views,
            estimatedRevenue: row.estimatedRevenue,
            estimatedAdRevenue: row.estimatedAdRevenue,
          })),
          experiment,
          niche: niche ? { niche: niche.niche, subNiche: niche.subNiche, contentPillars } : null,
        });

        const capturedOn = current?.capturedOn ?? new Date();
        const existing = await db.youtubeFeedbackInsight.findUnique({
          where: { publicationId_capturedOn: { publicationId: publication.id, capturedOn } },
          select: { id: true, evaluationStatus: true },
        });
        if (existing && existing.evaluationStatus !== "pending") {
          return Response.json({
            insightId: existing.id,
            result,
            note: "Insight sudah dievaluasi; tidak ditimpa.",
          });
        }

        const insight = await db.youtubeFeedbackInsight.upsert({
          where: { publicationId_capturedOn: { publicationId: publication.id, capturedOn } },
          create: {
            userId: session.user.id,
            channelId: publication.channelId,
            publicationId: publication.id,
            youtubeVideoId: publication.youtubeVideoId,
            capturedOn,
            source: result.lineage.source,
            experimentId: result.lineage.experimentId,
            payload: result as unknown as Prisma.InputJsonValue,
          },
          update: {
            source: result.lineage.source,
            experimentId: result.lineage.experimentId,
            payload: result as unknown as Prisma.InputJsonValue,
          },
          select: { id: true, evaluationStatus: true },
        });
        return Response.json({ insightId: insight.id, result }, { status: 201 });
      },

      PATCH: async ({ request }: { request: Request }) => {
        const originDenied = sameOriginGuard(request);
        if (originDenied) return originDenied;
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        let body: unknown;
        try {
          body = JSON.parse(await request.text());
        } catch {
          return Response.json({ error: "Body tidak valid." }, { status: 400 });
        }
        const parsed = evaluateSchema.safeParse(body);
        if (!parsed.success)
          return Response.json({ error: "Permintaan evaluasi tidak valid." }, { status: 400 });

        const existing = await db.youtubeFeedbackInsight.findFirst({
          where: { id: parsed.data.insightId, userId: session.user.id },
          select: { id: true },
        });
        if (!existing) return Response.json({ error: "Insight tidak ditemukan." }, { status: 404 });
        const updated = await db.youtubeFeedbackInsight.update({
          where: { id: existing.id },
          data: { evaluationStatus: parsed.data.status, evaluatedAt: new Date() },
          select: { id: true, evaluationStatus: true, evaluatedAt: true },
        });
        return Response.json({ insight: updated });
      },
    },
  },
});
