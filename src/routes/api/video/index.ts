import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { db } from "@/lib/db";
import { removeMediaDir, type SceneState } from "@/lib/video/pipeline";
import { defaultVoiceFor, isAllowedTtsVoice, TTS_PROVIDERS } from "@/lib/video/tts-voices";
import {
  AGENT_COUNT,
  DEFAULT_ASPECT,
  LONG_DURATIONS,
  SHORT_DURATIONS,
  SHORT_SCENES,
  STYLES,
  isAspectAllowed,
  type Aspect,
} from "@/lib/video/config";
import { moduleLogger } from "@/lib/logger";
import { deleteObject } from "@/lib/storage/neon-object-storage";
import { enqueueVideoJob } from "@/lib/redis/video-queue";
import { getApiSession } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { sameOriginGuard } from "@/lib/security/http";

const log = moduleLogger("api-video");
const createSchema = z
  .object({
    topic: z.string().trim().min(5).max(300),
    contentIdeaId: z.string().uuid().optional(),
    format: z.enum(["short", "long"]).optional(),
    renderMode: z.enum(["cinematic", "fast"]).optional(),
    visualSource: z.enum(["ai", "approved_footage"]).optional(),
    style: z.string().max(80).optional(),
    voice: z.enum(["off", "on", "tongtong", "alloy"]).optional(),
    ttsProvider: z.enum(TTS_PROVIDERS).optional(),
    ttsVoiceId: z.string().max(120).optional(),
    researchEnabled: z.boolean().optional(),
    targetScenes: z.number().int().optional(),
    aspect: z.string().max(8).optional(),
    footageAssetIds: z.array(z.string().uuid()).max(20).optional(),
  })
  .strict();

function safeStrategyContext(snapshotPayload: string | undefined): string {
  if (!snapshotPayload) return "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(snapshotPayload);
  } catch {
    return "";
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "";
  const value = parsed as Record<string, unknown>;
  const cleanText = (item: unknown, max = 420): string =>
    typeof item === "string"
      ? Array.from(item, (character) => {
          const codePoint = character.codePointAt(0) ?? 0;
          return codePoint <= 0x1f || codePoint === 0x7f ? " " : character;
        })
          .join("")
          .trim()
          .slice(0, max)
      : "";
  const cleanList = (item: unknown): string[] =>
    Array.isArray(item)
      ? item
          .filter((entry): entry is string => typeof entry === "string")
          .map((entry) => cleanText(entry, 140))
          .filter(Boolean)
          .slice(0, 8)
      : [];
  const lines = [
    ["Profile version", cleanText(value.profileVersion, 24)],
    ["Niche", cleanText(value.niche, 120)],
    ["Sub-niche", cleanText(value.subNiche, 120)],
    ["Primary market", cleanText(value.primaryMarket, 12)],
    ["Secondary markets", cleanList(value.secondaryMarkets).join(", ")],
    ["Audience persona", cleanText(value.audiencePersona)],
    ["Audience needs", cleanList(value.audienceProblems).join("; ")],
    ["Channel positioning", cleanText(value.channelPositioning)],
    ["Content pillars", cleanList(value.contentPillars).join(", ")],
    ["Languages", cleanList(value.languages).join(", ")],
    ["Short-form direction", cleanText(value.shortStrategy)],
    ["Long-form direction", cleanText(value.longFormStrategy)],
    ["Preferred hook", cleanText(value.defaultHook)],
    ["Outline template", cleanText(value.outlineTemplate)],
    ["Primary CTA", cleanText(value.callToAction)],
  ].filter(([, item]) => item);
  return lines
    .map(([label, item]) => label + ": " + item)
    .join("\n")
    .slice(0, 5_000);
}

function agentSummary(scenes: SceneState[]) {
  return Array.from({ length: AGENT_COUNT }, (_, index) => {
    const mine = scenes.filter((scene) => scene.agent === index + 1);
    const current = mine.find((scene) => scene.status === "processing");
    return {
      id: index + 1,
      done: mine.filter((scene) => scene.status === "done").length,
      currentIdx: current?.idx ?? null,
      state: current
        ? ("working" as const)
        : mine.length > 0
          ? ("standby" as const)
          : ("idle" as const),
    };
  });
}

export const Route = createFileRoute("/api/video/")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const originDenied = sameOriginGuard(request);
        if (originDenied) return originDenied;

        try {
          const session = await getApiSession();
          if (!session) {
            return Response.json(
              { error: "Masuk terlebih dahulu untuk membuat project video." },
              { status: 401 }
            );
          }

          if (!rateLimit("video:create:" + session.user.id, 2, 15 * 60 * 1000)) {
            return Response.json(
              {
                error: "Batas pembuatan video sementara tercapai. Coba lagi nanti.",
              },
              { status: 429 }
            );
          }

          const raw = await request.text();
          if (new TextEncoder().encode(raw).byteLength > 16_000) {
            return Response.json({ error: "Payload terlalu besar." }, { status: 413 });
          }

          let body: unknown;
          try {
            body = JSON.parse(raw);
          } catch {
            return Response.json({ error: "Body tidak valid." }, { status: 400 });
          }

          const parsed = createSchema.safeParse(body);
          if (!parsed.success) {
            return Response.json({ error: "Parameter video tidak valid." }, { status: 400 });
          }

          const input = parsed.data;
          const contentIdea = input.contentIdeaId
            ? await db.contentIdea.findFirst({
                where: {
                  id: input.contentIdeaId,
                  channel: { is: { userId: session.user.id } },
                },
                include: {
                  strategySnapshots: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                    select: { payload: true },
                  },
                  videoProjects: {
                    where: {
                      status: {
                        in: ["queued", "planning", "building", "stitching"],
                      },
                    },
                    take: 1,
                    select: { id: true },
                  },
                },
              })
            : null;
          if (input.contentIdeaId && !contentIdea) {
            return Response.json(
              {
                error: "Ide konten tidak ditemukan atau bukan milik akun ini.",
              },
              { status: 404 }
            );
          }
          if (contentIdea?.videoProjects.length) {
            return Response.json(
              {
                error: "Ide ini masih memiliki project video yang sedang diproses.",
              },
              { status: 409 }
            );
          }
          if (contentIdea && input.format && input.format !== contentIdea.format) {
            return Response.json(
              { error: "Format video harus sesuai dengan format ide konten." },
              { status: 400 }
            );
          }
          const format = input.format ?? (contentIdea?.format === "long" ? "long" : "short");
          const renderMode = input.renderMode ?? "cinematic";
          const styleId = STYLES.some((style) => style.id === input.style)
            ? input.style!
            : STYLES[0].id;
          const voice = input.voice === "off" ? "off" : "alloy";
          const ttsProvider = input.ttsProvider ?? "custom";
          const ttsVoiceId =
            ttsProvider === "custom"
              ? (input.ttsVoiceId ?? "alloy")
              : (input.ttsVoiceId ?? defaultVoiceFor(ttsProvider));
          if (!isAllowedTtsVoice(ttsProvider, ttsVoiceId)) {
            return Response.json(
              { error: "Voice TTS tidak dikenali untuk provider ini." },
              { status: 400 }
            );
          }
          const researchEnabled = input.researchEnabled === true && format === "short";

          const visualSource: "ai" | "approved_footage" =
            input.visualSource === "approved_footage" && format === "short"
              ? "approved_footage"
              : "ai";

          let targetScenes: number;
          if (format === "short") {
            if (visualSource === "approved_footage") {
              targetScenes = SHORT_DURATIONS.some((d) => d.scenes === input.targetScenes)
                ? input.targetScenes!
                : 3;
            } else {
              targetScenes = SHORT_SCENES;
            }
          } else {
            targetScenes = LONG_DURATIONS.some((duration) => duration.scenes === input.targetScenes)
              ? input.targetScenes!
              : 30;
          }

          const requestedAspect = input.aspect ?? "";
          const aspect: Aspect =
            visualSource === "approved_footage"
              ? "9:16"
              : isAspectAllowed(requestedAspect, format)
                ? (requestedAspect as Aspect)
                : DEFAULT_ASPECT[format];

          const footageAssetIds = Array.from(new Set(input.footageAssetIds ?? []));
          if (visualSource === "approved_footage") {
            if (footageAssetIds.length === 0) {
              return Response.json(
                { error: "Pilih minimal 1 footage approved untuk mode footage." },
                { status: 400 }
              );
            }
            const approvedCount = await db.footageAsset.count({
              where: {
                id: { in: footageAssetIds },
                userId: session.user.id,
                reviewStatus: "approved",
                commercialUse: true,
                OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
              },
            });
            if (approvedCount !== footageAssetIds.length) {
              return Response.json(
                {
                  error:
                    "Semua footage harus milik Anda, approved, komersial, dan belum kedaluwarsa.",
                },
                { status: 400 }
              );
            }
          }

          const activeJobs = await db.videoProject.count({
            where: {
              userId: session.user.id,
              status: { in: ["queued", "planning", "building", "stitching"] },
            },
          });
          if (activeJobs >= 2) {
            return Response.json(
              { error: "Maksimal dua project video dapat diproses bersamaan." },
              { status: 409 }
            );
          }

          const strategyContext = safeStrategyContext(contentIdea?.strategySnapshots[0]?.payload);
          const created = await db.$transaction(async (tx) => {
            if (contentIdea) {
              const activeProject = await tx.videoProject.findFirst({
                where: {
                  contentIdeaId: contentIdea.id,
                  status: {
                    in: ["queued", "planning", "building", "stitching"],
                  },
                },
                select: { id: true },
              });
              if (activeProject) throw new Error("CONTENT_IDEA_ALREADY_PROCESSING");
            }
            const project = await tx.videoProject.create({
              data: {
                userId: session.user.id,
                contentIdeaId: contentIdea?.id ?? null,
                strategyContext,
                topic: input.topic,
                format,
                style: styleId,
                renderMode,
                visualSource,
                voice,
                ttsProvider,
                ttsVoiceId,
                aspect,
                researchEnabled,
                targetScenes,
                footageAssetIds: JSON.stringify(footageAssetIds),
                status: "queued",
                stageDetail: "Menunggu worker video...",
              },
            });
            await tx.videoJob.create({ data: { videoProjectId: project.id } });
            if (contentIdea) {
              await tx.contentIdea.update({
                where: { id: contentIdea.id },
                data: { status: "producing" },
              });
            }
            return project;
          });
          try {
            await enqueueVideoJob(created.id);
          } catch (queueError) {
            // PostgreSQL remains the durable queue; the worker reconciles rows when Redis is unavailable.
            log.warn(
              {
                id: created.id,
                err: queueError instanceof Error ? queueError.message.slice(0, 180) : "unknown",
              },
              "Redis enqueue unavailable; PostgreSQL fallback retained"
            );
          }
          log.info(
            {
              id: created.id,
              userId: session.user.id,
              format,
              aspect,
              renderMode,
              researchEnabled,
            },
            "project video dibuat"
          );
          return Response.json(
            { id: created.id, status: created.status, queue: "queued" },
            { status: 202 }
          );
        } catch (err) {
          if (err instanceof Error && err.message === "CONTENT_IDEA_ALREADY_PROCESSING") {
            return Response.json(
              {
                error: "Ide ini sudah memiliki project video yang sedang diproses.",
              },
              { status: 409 }
            );
          }
          log.error(
            {
              err: err instanceof Error ? err.message.slice(0, 200) : "unknown",
            },
            "video POST error"
          );
          return Response.json({ error: "Gagal membuat project video." }, { status: 500 });
        }
      },

      GET: async ({ request }: { request: Request }) => {
        try {
          const session = await getApiSession();
          if (!session) {
            return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
          }
          const { searchParams } = new URL(request.url);
          const id = searchParams.get("id");

          if (!id) {
            const list = await db.videoProject.findMany({
              where: { userId: session.user.id },
              orderBy: { createdAt: "desc" },
              take: 12,
              select: {
                id: true,
                topic: true,
                title: true,
                format: true,
                renderMode: true,
                visualSource: true,
                status: true,
                qualityStatus: true,
                footageAssetIds: true,
                stageDetail: true,
                progress: true,
                scenesTotal: true,
                scenesDone: true,
                durationSec: true,
                fileBytes: true,
                createdAt: true,
              },
            });
            return Response.json({ list }, { headers: { "Cache-Control": "private, no-store" } });
          }

          const project = await db.videoProject.findFirst({
            where: { id, userId: session.user.id },
          });
          if (!project) {
            return Response.json({ error: "Project video tidak ditemukan." }, { status: 404 });
          }
          const queueJob = await db.videoJob.findUnique({
            where: { videoProjectId: project.id },
            select: {
              status: true,
              attempts: true,
              maxAttempts: true,
              availableAt: true,
              heartbeatAt: true,
              lastError: true,
            },
          });

          let scenes: SceneState[] = [];
          try {
            const parsed = JSON.parse(project.scenes) as SceneState[];
            if (Array.isArray(parsed)) scenes = parsed;
          } catch {
            scenes = [];
          }

          return Response.json(
            {
              project: {
                id: project.id,
                topic: project.topic,
                title: project.title,
                description: project.description,
                format: project.format,
                style: project.style,
                renderMode: project.renderMode,
                visualSource: project.visualSource,
                voice: project.voice,
                aspect: project.aspect,
                researchEnabled: project.researchEnabled,
                footageAssetIds: project.footageAssetIds,
                qualityStatus: project.qualityStatus,
                status: project.status,
                stageDetail: project.stageDetail,
                progress: project.progress,
                scenesTotal: project.scenesTotal,
                scenesDone: project.scenesDone,
                durationSec: project.durationSec,
                fileBytes: project.fileBytes,
                error: project.error,
                queue: queueJob
                  ? {
                      status: queueJob.status,
                      attempts: queueJob.attempts,
                      maxAttempts: queueJob.maxAttempts,
                      availableAt: queueJob.availableAt,
                      heartbeatAt: queueJob.heartbeatAt,
                      lastError: queueJob.lastError,
                    }
                  : null,
                createdAt: project.createdAt,
                updatedAt: project.updatedAt,
                scenes,
                research: (() => {
                  try {
                    return JSON.parse(project.research) as unknown;
                  } catch {
                    return null;
                  }
                })(),
              },
              agents: agentSummary(scenes),
            },
            { headers: { "Cache-Control": "private, no-store" } }
          );
        } catch (err) {
          log.error(
            {
              err: err instanceof Error ? err.message.slice(0, 200) : "unknown",
            },
            "video GET error"
          );
          return Response.json({ error: "Gagal mengambil status video." }, { status: 500 });
        }
      },

      DELETE: async ({ request }: { request: Request }) => {
        const originDenied = sameOriginGuard(request);
        if (originDenied) return originDenied;
        try {
          const session = await getApiSession();
          if (!session) {
            return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
          }
          const id = new URL(request.url).searchParams.get("id");
          if (!id || id.length > 80) {
            return Response.json({ error: "Parameter id tidak valid." }, { status: 400 });
          }
          const queueJob = await db.videoJob.findUnique({
            where: { videoProjectId: id },
            select: { status: true },
          });
          if (queueJob?.status === "processing") {
            return Response.json(
              { error: "Video sedang diproses worker. Tunggu sampai selesai." },
              { status: 409 }
            );
          }
          const project = await db.videoProject.findFirst({
            where: { id, userId: session.user.id },
            select: { id: true },
          });
          if (!project) {
            return Response.json({ error: "Project video tidak ditemukan." }, { status: 404 });
          }
          const mediaAssets = await db.mediaAsset.findMany({
            where: { videoProjectId: project.id },
            select: { objectKey: true },
          });
          for (const asset of mediaAssets) await deleteObject(asset.objectKey);
          await db.videoProject.delete({ where: { id: project.id } });
          await removeMediaDir(id);
          return Response.json({ ok: true });
        } catch (err) {
          log.error(
            {
              err: err instanceof Error ? err.message.slice(0, 200) : "unknown",
            },
            "video DELETE error"
          );
          return Response.json({ error: "Gagal menghapus project video." }, { status: 500 });
        }
      },
    },
  },
});
