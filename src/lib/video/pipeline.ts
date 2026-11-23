import fsp from "fs/promises";
import path from "path";
import { db } from "@/lib/db";
import { chatComplete } from "@/lib/ai/router";
import { resolveCapability, type ResolvedCapability } from "@/lib/ai/capabilities";
import { assertSafeProviderBaseUrl } from "@/lib/provider-security";
import { moduleLogger } from "@/lib/logger";
import { decryptProviderApiKey } from "@/lib/provider-secrets";
import { evaluateProductionQuality } from "@/lib/video/quality-gate";
import { validateClaims } from "@/lib/video/claim-validation";
import { buildSrt } from "@/lib/video/subtitles";
import { synthesizeCartesiaSpeech } from "@/lib/video/cartesia-tts";
import { synthesizeCambSpeech } from "@/lib/video/camb-tts";
import { synthesizeInworldSpeech } from "@/lib/video/inworld-tts";
import { synthesizeChatterboxSpeech } from "@/lib/video/chatterbox-tts";
import { defaultVoiceFor } from "@/lib/video/tts-voices";
import { analyzeNarrativeConsistency } from "@/lib/video/narrative-consistency";
import { factCheckAgainstDigest } from "@/lib/video/fact-check";
import { verifyClaimsWithLlm } from "@/lib/video/fact-check-llm";
import { headObject, isNeonStorageConfigured, putFile } from "@/lib/storage/neon-object-storage";
import {
  AGENT_COUNT,
  DIMS,
  IMG_SIZE,
  LONG_SCENES,
  SCENE_SEC,
  SHORT_SCENES,
  VIDEO_SIZE,
  type ImageSize,
  VIDEO_SLOTS,
  getDim,
  getStyleById,
} from "./config";
import { projectDir } from "./paths";
import {
  buildClipPlanMessages,
  buildPlannerMessages,
  parseClipPlan,
  parseStoryboard,
  type ClipAssignment,
  type FootageClipOption,
  type Storyboard,
} from "./prompts";
import { researchTopic } from "./research";
import {
  concatScenes,
  cutFootageClip,
  downloadToFile,
  ensureDir,
  extractThumb,
  fileExists,
  gradientToClip,
  imageToClip,
  makeSilence,
  muxAudio,
  muxSubtitles,
  normalizeVideoClip,
  padTts,
  probeDuration,
  run,
  wrapOverlay,
} from "./media";

export type SceneStatus = "pending" | "processing" | "done" | "error";
export type SceneAsset = "video" | "image" | "footage" | "fallback" | null;

export type SceneState = {
  idx: number;
  narration: string;
  visual: string;
  overlay: string;
  status: SceneStatus;
  agent: number | null;
  asset: SceneAsset;
  durationSec?: number;
  error?: string;
  thumbObjectKey?: string;
  /** Sumber footage approved (hanya saat visualSource=approved_footage). */
  sourceFootageId?: string;
  sourceStartSec?: number;
  sourceEndSec?: number;
  sourceLabel?: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = moduleLogger("video-pipeline");

/** Registry job aktif (bertahan di globalThis agar aman dari hot-reload dev). */
const globalForJobs = globalThis as unknown as {
  aivisoVideoJobs?: Set<string>;
};
const runningJobs = globalForJobs.aivisoVideoJobs ?? new Set<string>();
globalForJobs.aivisoVideoJobs = runningJobs;

export function isJobRunning(id: string): boolean {
  return runningJobs.has(id);
}

export function startVideoJob(id: string) {
  if (runningJobs.has(id)) return;
  runningJobs.add(id);
  log.info({ id }, "job video dimulai");
  void runVideoPipeline(id)
    .catch(async (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Kesalahan tidak diketahui";
      log.error({ id, err: msg.slice(0, 200) }, "job video error tak tertangani");
      await db.videoProject
        .update({
          where: { id },
          data: { status: "error", error: msg.slice(0, 500) },
        })
        .catch(() => {});
    })
    .finally(() => {
      runningJobs.delete(id);
      log.info({ id }, "job video selesai");
    });
}

/** Semaphore pembatas akses paralel (untuk API video yang punya rate-limit). */
function createSemaphore(n: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  return async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= n) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active++;
    try {
      return await fn();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}

type ApprovedFootage = {
  id: string;
  title: string;
  sourceName: string;
  assetUrl: string;
  durationSec: number | null;
  localPath?: string;
};

type PipelineCtx = {
  id: string;
  dir: string;
  dim: { w: number; h: number };
  portrait: boolean;
  videoSize: string;
  imageSize: ImageSize;
  renderMode: "cinematic" | "fast";
  visualSource: "ai" | "approved_footage";
  voice: string;
  ttsProvider: string;
  ttsVoiceId: string | null;
  stylePrompt: string;
  videoCap: ResolvedCapability;
  imageCap: ResolvedCapability;
  ttsCap: ResolvedCapability;
  withVideoSlot: <T>(fn: () => Promise<T>) => Promise<T>;
  videoFailures: number;
  videoBroken: boolean;
  footageById: Map<string, ApprovedFootage>;
  footageDir: string;
};

/** Ambil API key provider TTS langsung (bukan key capability yang bisa beda provider). */
async function ttsProviderKey(providerKey: string): Promise<string | undefined> {
  const row = await db.aiProvider.findUnique({
    where: { key: providerKey },
    select: { apiKey: true },
  });
  return row?.apiKey ? decryptProviderApiKey(row.apiKey) : undefined;
}

function capHeaders(cap: ResolvedCapability): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (cap.apiKey) headers.Authorization = `Bearer ${cap.apiKey}`;
  return headers;
}

async function createVideoTask(
  ctx: PipelineCtx,
  prompt: string,
  size: string | undefined
): Promise<string> {
  const base = await assertSafeProviderBaseUrl(
    ctx.videoCap.baseUrl,
    ctx.videoCap.tool || ctx.videoCap.providerKey || "video"
  );
  const res = await fetch(`${base.replace(/\/+$/, "")}/videos`, {
    method: "POST",
    headers: capHeaders(ctx.videoCap),
    body: JSON.stringify({
      model: ctx.videoCap.model,
      prompt,
      seconds: SCENE_SEC,
      size: size ?? ctx.videoSize,
    }),
    signal: AbortSignal.timeout(120_000),
    redirect: "error",
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`HTTP ${res.status} dari ${ctx.videoCap.label}: ${body}`);
  }
  const data = (await res.json()) as {
    id?: string;
    task_id?: string;
    output?: Array<{ url?: string }>;
    video_url?: string;
    error?: { message?: string };
  };
  const taskId = data.id || data.task_id;
  if (!taskId) throw new Error(`Task video tidak dibuat: ${data.error?.message ?? "id kosong"}`);
  return taskId;
}

async function pollVideoResult(
  ctx: PipelineCtx,
  taskId: string,
  timeoutMs: number
): Promise<string> {
  const base = await assertSafeProviderBaseUrl(
    ctx.videoCap.baseUrl,
    ctx.videoCap.tool || ctx.videoCap.providerKey || "video"
  );
  const t0 = Date.now();
  for (;;) {
    await sleep(5000);
    const res = await fetch(`${base.replace(/\/+$/, "")}/videos/${encodeURIComponent(taskId)}`, {
      headers: capHeaders(ctx.videoCap),
      signal: AbortSignal.timeout(30_000),
      redirect: "error",
    });
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 200);
      throw new Error(`HTTP ${res.status} saat poll video: ${body}`);
    }
    const st = (await res.json()) as {
      status?: string;
      task_status?: string;
      output?: Array<{ url?: string }>;
      video_url?: string;
      url?: string;
    };
    const status = (st.status || st.task_status || "").toLowerCase();
    if (status === "success" || status === "succeeded" || status === "completed") {
      // Beberapa provider mengembalikan URL; yang lain (pola Sora) hanya id,
      // lalu binary diambil dari /videos/{id}/content.
      return st.output?.[0]?.url || st.video_url || st.url || taskId;
    }
    if (status === "fail" || status === "failed" || status === "error") {
      throw new Error("Generator video melaporkan gagal");
    }
    if (Date.now() - t0 > timeoutMs) throw new Error("Timeout menunggu klip video AI");
  }
}

/** Unduh klip dari capability: URL eksternal ATAU /videos/{id}/content (binary). */
async function downloadCapVideo(
  ctx: PipelineCtx,
  taskIdOrUrl: string,
  outPath: string
): Promise<void> {
  if (/^https?:\/\//i.test(taskIdOrUrl)) {
    await downloadTo(taskIdOrUrl, outPath);
    return;
  }
  const base = await assertSafeProviderBaseUrl(
    ctx.videoCap.baseUrl,
    ctx.videoCap.tool || ctx.videoCap.providerKey || "video"
  );
  const res = await fetch(
    `${base.replace(/\/+$/, "")}/videos/${encodeURIComponent(taskIdOrUrl)}/content`,
    { headers: capHeaders(ctx.videoCap), signal: AbortSignal.timeout(180_000), redirect: "error" }
  );
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`HTTP ${res.status} saat unduh video: ${body}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10000) throw new Error("Klip video kosong/korup");
  await fsp.writeFile(outPath, buf);
}

async function downloadTo(url: string, outPath: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!res.ok) throw new Error(`Unduh klip gagal: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10000) throw new Error("Klip video kosong/korup");
  await fsp.writeFile(outPath, buf);
}

async function generateSceneImage(ctx: PipelineCtx, prompt: string, outPath: string) {
  const base = await assertSafeProviderBaseUrl(
    ctx.imageCap.baseUrl,
    ctx.imageCap.tool || ctx.imageCap.providerKey || "image"
  );
  const sizes: ImageSize[] = [ctx.imageSize, "1024x1024"];
  let lastErr: unknown = null;
  for (const size of sizes) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(`${base.replace(/\/+$/, "")}/images/generations`, {
          method: "POST",
          headers: capHeaders(ctx.imageCap),
          body: JSON.stringify({
            model: ctx.imageCap.model,
            prompt,
            size,
            n: 1,
            response_format: "b64_json",
          }),
          signal: AbortSignal.timeout(120_000),
          redirect: "error",
        });
        if (!res.ok) {
          const body = (await res.text().catch(() => "")).slice(0, 200);
          throw new Error(`HTTP ${res.status} dari ${ctx.imageCap.label}: ${body}`);
        }
        const data = (await res.json()) as {
          data?: Array<{ b64_json?: string; base64?: string }>;
        };
        const b64 = data.data?.[0]?.b64_json ?? data.data?.[0]?.base64;
        if (!b64) throw new Error("Gambar kosong");
        await fsp.writeFile(outPath, Buffer.from(b64, "base64"));
        return;
      } catch (err) {
        lastErr = err;
        await sleep(1200 * attempt);
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Generator gambar gagal");
}

async function generateNarrationAudio(
  ctx: PipelineCtx,
  narration: string,
  outWav: string,
  rawPath: string
): Promise<number> {
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      // Attempt 2 = fallback Chatterbox bila provider utama gagal.
      if (attempt === 2) {
        const bytes = await synthesizeChatterboxSpeech({
          transcript: narration.slice(0, 1000),
          voiceId: defaultVoiceFor("chatterbox"),
        });
        if (bytes.byteLength < 2000) throw new Error("Audio TTS kosong");
        await fsp.writeFile(rawPath, bytes);
        const rawDuration = await probeDuration(rawPath);
        const targetSec = Math.max(6, Math.min(20, Math.ceil(rawDuration + 0.5)));
        await padTts(rawPath, outWav, targetSec);
        return targetSec;
      }
      let bytes: Buffer;
      if (ctx.ttsProvider === "chatterbox") {
        bytes = await synthesizeChatterboxSpeech({
          transcript: narration.slice(0, 1000),
          voiceId: ctx.ttsVoiceId ?? defaultVoiceFor("chatterbox"),
        });
      } else if (ctx.ttsProvider === "cartesia") {
        bytes = await synthesizeCartesiaSpeech({
          transcript: narration.slice(0, 1000),
          voiceId: ctx.ttsVoiceId ?? defaultVoiceFor("cartesia"),
          apiKey: ((await ttsProviderKey("cartesia")) ?? ctx.ttsCap.apiKey) || undefined,
        });
      } else if (ctx.ttsProvider === "camb") {
        bytes = await synthesizeCambSpeech({
          transcript: narration.slice(0, 1000),
          voiceId: ctx.ttsVoiceId ?? defaultVoiceFor("camb"),
          apiKey: ((await ttsProviderKey("camb")) ?? ctx.ttsCap.apiKey) || undefined,
        });
      } else if (ctx.ttsProvider === "inworld") {
        bytes = await synthesizeInworldSpeech({
          transcript: narration.slice(0, 1000),
          voiceId: ctx.ttsVoiceId ?? defaultVoiceFor("inworld"),
          apiKey: ((await ttsProviderKey("inworld")) ?? ctx.ttsCap.apiKey) || undefined,
        });
      } else if (ctx.ttsProvider === "custom" && ctx.ttsCap?.configured) {
        // Input manual: endpoint OpenAI-compatible /audio/speech.
        const base = await assertSafeProviderBaseUrl(
          ctx.ttsCap.baseUrl,
          ctx.ttsCap.tool || ctx.ttsCap.providerKey || "tts"
        );
        const resp = await fetch(`${base.replace(/\/+$/, "")}/audio/speech`, {
          method: "POST",
          headers: capHeaders(ctx.ttsCap),
          body: JSON.stringify({
            model: ctx.ttsCap.model,
            input: narration.slice(0, 1000),
            voice: ctx.ttsVoiceId || "alloy",
            response_format: "wav",
          }),
          signal: AbortSignal.timeout(120_000),
          redirect: "error",
        });
        if (!resp.ok) {
          const body = (await resp.text().catch(() => "")).slice(0, 200);
          throw new Error(`HTTP ${resp.status} dari ${ctx.ttsCap.label}: ${body}`);
        }
        bytes = Buffer.from(await resp.arrayBuffer());
      } else {
        throw new Error(
          "TTS belum dikonfigurasi. Pilih Cartesia/Camb AI/Inworld/Chatterbox atau isi AI name/id TTS manual di /dashboard/providers."
        );
      }
      if (bytes.byteLength < 2000) throw new Error("Audio TTS kosong");
      await fsp.writeFile(rawPath, bytes);
      const rawDuration = await probeDuration(rawPath);
      const targetSec = Math.max(6, Math.min(20, Math.ceil(rawDuration + 0.5)));
      await padTts(rawPath, outWav, targetSec);
      return targetSec;
    } catch (err) {
      lastErr = err;
      await sleep(1000 * attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("TTS gagal");
}

/** Proses satu scene: visual (klip video AI / gambar bergerak) + audio + mux. */
async function processScene(ctx: PipelineCtx, scene: SceneState, agentId: number) {
  const { dir, dim } = ctx;
  const overlayLines = wrapOverlay(scene.overlay, 20, 2);
  const srcPath = path.join(dir, `scene-${scene.idx}-src.mp4`);
  const imgPath = path.join(dir, `scene-${scene.idx}.png`);
  const clipPath = path.join(dir, `scene-${scene.idx}.mp4`);
  const wavPath = path.join(dir, `scene-${scene.idx}.wav`);
  const ttsRawPath = path.join(dir, `scene-${scene.idx}-tts-raw.wav`);
  const finalPath = path.join(dir, `scene-${scene.idx}-final.mp4`);
  const thumbPath = path.join(dir, `scene-${scene.idx}.jpg`);
  const fullPrompt = `${scene.visual}. ${ctx.stylePrompt}. No text, no watermark, high quality, detailed.`;

  try {
    // Audio dibuat lebih dulu agar durasi visual mengikuti panjang narasi,
    // bukan sebaliknya (audio sync berbasis durasi TTS aktual).
    let sceneSec = SCENE_SEC;
    try {
      if (ctx.voice !== "off" && scene.narration) {
        sceneSec = await generateNarrationAudio(ctx, scene.narration, wavPath, ttsRawPath);
      } else {
        await makeSilence(wavPath, sceneSec);
      }
    } catch {
      await makeSilence(wavPath, sceneSec);
    }
    scene.durationSec = sceneSec;

    let visualDone = false;

    // Jalur footage approved: potong segmen dari FootageAsset yang sudah lolos hak.
    if (ctx.visualSource === "approved_footage" && scene.sourceFootageId) {
      const footage = ctx.footageById.get(scene.sourceFootageId);
      if (footage) {
        try {
          const footagePath = path.join(ctx.footageDir, `${footage.id}.bin`);
          if (!(await fileExists(footagePath))) {
            await downloadToFile(footage.assetUrl, footagePath);
          }
          footage.localPath = footagePath;
          const rawStart = Math.max(0, scene.sourceStartSec ?? 0);
          const maxDur = footage.durationSec ?? rawStart + sceneSec + 60;
          const startSec = Math.min(rawStart, Math.max(0, maxDur - 1));
          const endSec = Math.min(maxDur, startSec + sceneSec);
          if (endSec - startSec < 1) throw new Error("Durasi footage tidak cukup");
          await cutFootageClip({
            srcPath: footagePath,
            outPath: clipPath,
            startSec,
            endSec,
            dim,
            overlayLines,
            dir,
            sceneIdx: scene.idx,
          });
          scene.asset = "footage";
          visualDone = true;
        } catch (err) {
          scene.error = `footage gagal (${err instanceof Error ? err.message.slice(0, 140) : "unknown"}) - fallback visual`;
        }
      }
    }

    // Jalur 1 (mode sinematik): generator klip video AI, tiap klip <= 10 detik.
    // Gateway hanya mengizinkan 1 task video bersamaan -> pakai slot + backoff.
    if (!visualDone && ctx.renderMode === "cinematic" && !ctx.videoBroken) {
      visualDone = await ctx.withVideoSlot(async () => {
        const sizeCandidates: Array<string | undefined> = [ctx.videoSize, undefined];
        let lastVideoErr = "tidak diketahui";
        for (let attempt = 0; attempt < sizeCandidates.length; attempt++) {
          try {
            const taskId = await createVideoTask(ctx, fullPrompt, sizeCandidates[attempt]);
            const result = await pollVideoResult(ctx, taskId, 6 * 60_000);
            await downloadCapVideo(ctx, result, srcPath);
            await normalizeVideoClip({
              srcPath,
              outPath: clipPath,
              dim,
              overlayLines,
              dir,
              sceneIdx: scene.idx,
              durationSec: sceneSec,
            });
            scene.asset = "video";
            return true;
          } catch (err) {
            lastVideoErr = err instanceof Error ? err.message.slice(0, 160) : "tidak diketahui";
            const rateLimited =
              lastVideoErr.includes("429") || lastVideoErr.toLowerCase().includes("too many");
            if (attempt < sizeCandidates.length - 1) {
              await sleep(rateLimited ? 120000 : 8000);
            }
          }
        }
        ctx.videoFailures += 1;
        if (ctx.videoFailures >= 4) ctx.videoBroken = true;
        scene.error = `klip video gagal (${lastVideoErr}) - fallback gambar`;
        return false;
      });
    }

    // Jalur 2 (mode cepat / fallback): gambar AI + gerakan kamera Ken Burns.
    if (!visualDone) {
      try {
        await generateSceneImage(ctx, fullPrompt, imgPath);
        await imageToClip({
          imgPath,
          outPath: clipPath,
          dim,
          overlayLines,
          dir,
          sceneIdx: scene.idx,
          zoomIn: scene.idx % 2 === 1,
          durationSec: sceneSec,
        });
        scene.asset = "image";
      } catch {
        // Jalur 3: latar gradient brand + caption (jaminan scene tetap jadi).
        await gradientToClip({
          outPath: clipPath,
          dim,
          overlayLines,
          dir,
          sceneIdx: scene.idx,
          durationSec: sceneSec,
        });
        scene.asset = "fallback";
      }
    }

    await muxAudio(clipPath, wavPath, finalPath, sceneSec);
    try {
      await extractThumb(finalPath, thumbPath);
    } catch {
      // thumbnail boleh gagal, tidak fatal
    }
    scene.status = "done";
    scene.agent = agentId;
  } catch (err) {
    scene.status = "error";
    scene.agent = agentId;
    scene.error = err instanceof Error ? err.message.slice(0, 300) : "Gagal memproses scene";
  }
}

export async function runVideoPipeline(id: string) {
  const project = await db.videoProject.findUnique({ where: { id } });
  if (!project) return;

  try {
    if (!isNeonStorageConfigured()) {
      throw new Error(
        "Neon Object Storage wajib dikonfigurasi sebelum video diproduksi. Periksa AWS_ENDPOINT_URL_S3, bucket, dan kredensial storage:read/storage:write."
      );
    }

    // ===== Tahap 0: RISET WEB (khusus Short, opsional) =====
    let researchDigest: string | undefined;
    if (project.format === "short" && project.researchEnabled) {
      await db.videoProject.update({
        where: { id },
        data: {
          status: "planning",
          stageDetail:
            "Mencari referensi nyata di web (YouTube, Google, Bing, DuckDuckGo, Yandex)...",
          progress: 1,
        },
      });
      try {
        const research = await researchTopic(project.topic);
        researchDigest = research.digest || undefined;
        await db.videoProject.update({
          where: { id },
          data: {
            research: JSON.stringify({
              engines: research.engines,
              hits: research.hits,
            }),
          },
        });
      } catch (err) {
        log.warn(
          { err: err instanceof Error ? err.message.slice(0, 120) : "unknown" },
          "riset web gagal, lanjut tanpa riset"
        );
      }
    }

    // ===== Tahap 1: PLANNING (storyboard) =====
    await db.videoProject.update({
      where: { id },
      data: {
        status: "planning",
        stageDetail: researchDigest
          ? "Menyusun storyboard berbasis hasil riset..."
          : "Menyusun storyboard dengan AI...",
        error: null,
        progress: 2,
      },
    });

    const format = project.format === "long" ? "long" : "short";
    const maxScenes = format === "short" ? SHORT_SCENES : LONG_SCENES;
    const sceneCount = Math.max(3, Math.min(project.targetScenes || maxScenes, maxScenes));
    const style = getStyleById(project.style);

    let sb: Storyboard | null = null;
    let plannerErr: unknown = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const raw = await chatComplete(
          buildPlannerMessages(
            project.topic,
            format,
            style.label,
            style.prompt,
            sceneCount,
            researchDigest,
            project.strategyContext || undefined
          )
        );
        sb = parseStoryboard(raw, sceneCount);
        break;
      } catch (err) {
        plannerErr = err;
        await sleep(1500);
      }
    }
    if (!sb) {
      throw plannerErr instanceof Error ? plannerErr : new Error("Storyboard gagal dibuat");
    }

    const scenes: SceneState[] = sb.scenes.map((s, i) => ({
      idx: i + 1,
      narration: s.narration,
      visual: s.visual,
      overlay: s.overlay,
      status: "pending",
      agent: null,
      asset: null,
    }));

    await db.videoProject.update({
      where: { id },
      data: {
        title: sb.title,
        description: sb.description,
        scenes: JSON.stringify(scenes),
        scenesTotal: scenes.length,
        scenesDone: 0,
        status: "building",
        stageDetail: `${scenes.length} scene x ${SCENE_SEC} dtk`,
        progress: 3,
      },
    });

    // ===== Tahap 2: BUILDING (5 agent paralel) =====
    const dir = projectDir(id);
    await ensureDir(dir);
    const dim = getDim(project.aspect, format);
    const aspectKey = (
      project.aspect in DIMS ? project.aspect : format === "long" ? "16:9" : "9:16"
    ) as keyof typeof DIMS;
    const visualSource: "ai" | "approved_footage" =
      (project as { visualSource?: string }).visualSource === "approved_footage" &&
      format === "short"
        ? "approved_footage"
        : "ai";

    const footageById = new Map<string, ApprovedFootage>();
    const footageDir = path.join(dir, "footage");
    if (visualSource === "approved_footage") {
      await ensureDir(footageDir);
      let linkedAssetIds: string[] = [];
      try {
        const parsed: unknown = JSON.parse(project.footageAssetIds || "[]");
        linkedAssetIds = Array.isArray(parsed)
          ? parsed.filter((v): v is string => typeof v === "string")
          : [];
      } catch {
        linkedAssetIds = [];
      }
      const approvedAssets = linkedAssetIds.length
        ? await db.footageAsset.findMany({
            where: {
              id: { in: linkedAssetIds },
              userId: project.userId ?? undefined,
              reviewStatus: "approved",
              commercialUse: true,
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
          })
        : [];
      if (approvedAssets.length === 0) {
        throw new Error(
          "Mode footage approved membutuhkan minimal 1 footage yang approved, komersial, dan belum kedaluwarsa."
        );
      }
      for (const a of approvedAssets) {
        footageById.set(a.id, {
          id: a.id,
          title: a.title,
          sourceName: a.sourceName,
          assetUrl: a.assetUrl,
          durationSec: a.durationSec ?? null,
        });
      }

      await db.videoProject.update({
        where: { id },
        data: { stageDetail: "AI memilih potongan footage approved sesuai storyboard..." },
      });
      const footageOptions: FootageClipOption[] = approvedAssets.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        sourceName: a.sourceName,
        durationSec: a.durationSec ?? null,
        tags: (() => {
          try {
            const t: unknown = JSON.parse(a.tags || "[]");
            return Array.isArray(t) ? t.filter((x): x is string => typeof x === "string") : [];
          } catch {
            return [];
          }
        })(),
      }));
      let assignments: ClipAssignment[] = [];
      try {
        const rawPlan = await chatComplete(
          buildClipPlanMessages(sb.scenes, footageOptions, SCENE_SEC)
        );
        assignments = parseClipPlan(rawPlan, scenes.length);
      } catch (err) {
        log.warn(
          { err: err instanceof Error ? err.message.slice(0, 160) : "unknown" },
          "clip planner gagal, pakai fallback distribusi footage"
        );
      }
      const byScene = new Map<number, ClipAssignment>();
      for (const a of assignments) {
        if (footageById.has(a.footageId)) byScene.set(a.sceneIdx, a);
      }
      const approvedList = [...footageById.values()];
      for (const scene of scenes) {
        const planned = byScene.get(scene.idx);
        const chosen = planned
          ? footageById.get(planned.footageId)
          : approvedList[(scene.idx - 1) % approvedList.length];
        if (!chosen) continue;
        const dur = chosen.durationSec ?? 600;
        const maxStart = Math.max(0, dur - SCENE_SEC);
        const rawStart = planned ? Math.max(0, planned.startSec) : (scene.idx - 1) * SCENE_SEC;
        const startSec = Math.min(rawStart, maxStart);
        const endSec = Math.min(dur, startSec + SCENE_SEC);
        if (endSec - startSec < 3) continue;
        scene.sourceFootageId = chosen.id;
        scene.sourceStartSec = Math.round(startSec * 10) / 10;
        scene.sourceEndSec = Math.round(endSec * 10) / 10;
        scene.sourceLabel = `${chosen.sourceName}: ${chosen.title}`.slice(0, 120);
      }
      await db.videoProject.update({
        where: { id },
        data: {
          scenes: JSON.stringify(scenes),
          stageDetail: `${scenes.filter((s) => s.sourceFootageId).length}/${scenes.length} scene dipetakan ke footage approved`,
        },
      });
    }

    const ctx: PipelineCtx = {
      id,
      dir,
      dim,
      portrait: dim.h > dim.w,
      videoSize: VIDEO_SIZE[aspectKey],
      imageSize: IMG_SIZE[aspectKey],
      renderMode: project.renderMode === "fast" ? "fast" : "cinematic",
      visualSource,
      voice: project.voice || "off",
      ttsProvider: project.ttsProvider || "custom",
      ttsVoiceId: project.ttsVoiceId ?? null,
      stylePrompt: style.prompt,
      // Video/image bisa kosong: cinematic akan fallback ke image, lalu gradient.
      videoCap: await resolveCapability("video"),
      imageCap: await resolveCapability("image"),
      // TTS bisa Cartesia/Camb AI (langsung) ATAU custom (capability).
      // Jangan hard-fail bila capability TTS kosong.
      ttsCap: await resolveCapability("tts"),
      withVideoSlot: createSemaphore(VIDEO_SLOTS),
      videoFailures: 0,
      videoBroken: false,
      footageById,
      footageDir,
    };

    const persist = async () => {
      const done = scenes.filter((s) => s.status === "done").length;
      const settled = scenes.filter((s) => s.status === "done" || s.status === "error").length;
      await db.videoProject
        .update({
          where: { id },
          data: {
            scenes: JSON.stringify(scenes),
            scenesDone: done,
            progress: Math.min(95, 5 + Math.round((settled / scenes.length) * 90)),
            stageDetail: `${AGENT_COUNT} agent paralel merender scene`,
          },
        })
        .catch(() => {});
    };

    const worker = async (agentId: number) => {
      for (;;) {
        // Klaim scene secara sinkron (aman: JS single-threaded, tanpa await di antara).
        const scene = scenes.find((s) => s.status === "pending");
        if (!scene) return;
        scene.status = "processing";
        scene.agent = agentId;
        await persist();
        await processScene(ctx, scene, agentId);
        await persist();
      }
    };

    await Promise.all(Array.from({ length: AGENT_COUNT }, (_, i) => worker(i + 1)));

    const doneCount = scenes.filter((s) => s.status === "done").length;
    if (doneCount === 0) {
      throw new Error("Semua scene gagal diproses. Coba lagi atau ganti topik/mode render.");
    }

    // ===== Tahap 3: STITCHING =====
    await db.videoProject.update({
      where: { id },
      data: {
        status: "stitching",
        stageDetail: `Merakit ${doneCount} scene menjadi video final...`,
        progress: 96,
        scenes: JSON.stringify(scenes),
      },
    });

    const orderedClips = scenes
      .filter((s) => s.status === "done")
      .sort((a, b) => a.idx - b.idx)
      .map((s) => path.join(dir, `scene-${s.idx}-final.mp4`));

    const finalPath = path.join(dir, "final.mp4");
    await concatScenes(orderedClips, finalPath, path.join(dir, "list.txt"));
    const duration = await probeDuration(finalPath);

    // SRT track: build from per-scene narration/duration and mux into the MP4.
    const subtitlePath = path.join(dir, "subtitles.srt");
    const srt = buildSrt(
      scenes.filter((scene) => scene.status === "done"),
      SCENE_SEC
    );
    if (srt.trim()) {
      await fsp.writeFile(subtitlePath, srt, "utf8");
      try {
        const muxedPath = path.join(dir, "final-with-subtitles.mp4");
        await muxSubtitles(finalPath, subtitlePath, muxedPath);
        await fsp.rename(muxedPath, finalPath);
      } catch (error) {
        log.warn(
          {
            err: error instanceof Error ? error.message.slice(0, 120) : "unknown",
          },
          "subtitle mux failed; keeping video without subtitle track"
        );
      }
    }

    const bytes = (await fsp.stat(finalPath)).size;
    const ownerPrefix = project.userId || "system";
    const objectPrefix = "media/users/" + ownerPrefix + "/projects/" + id;

    // A scene thumbnail is a production asset only after its remote copy is verified.
    for (const scene of scenes) {
      const localThumb = path.join(dir, "scene-" + scene.idx + ".jpg");
      if (!(await fileExists(localThumb))) continue;
      const key = objectPrefix + "/scenes/scene-" + scene.idx + ".jpg";
      const uploaded = await putFile(key, localThumb, "image/jpeg");
      const head = await headObject(key);
      if (!head || head.size !== uploaded.size || head.sha256 !== uploaded.sha256) {
        throw new Error("Verifikasi Object Storage gagal untuk thumbnail scene " + scene.idx + ".");
      }
      await db.mediaAsset.upsert({
        where: { objectKey: key },
        create: {
          userId: project.userId,
          videoProjectId: id,
          kind: "scene_thumbnail",
          objectKey: key,
          mimeType: "image/jpeg",
          sizeBytes: BigInt(uploaded.size),
          sha256: uploaded.sha256,
          originalName: "scene-" + scene.idx + ".jpg",
        },
        update: {
          sizeBytes: BigInt(uploaded.size),
          sha256: uploaded.sha256,
          originalName: "scene-" + scene.idx + ".jpg",
        },
      });
      scene.thumbObjectKey = key;
    }

    const finalObjectKey = objectPrefix + "/final/video.mp4";
    const uploadedVideo = await putFile(finalObjectKey, finalPath, "video/mp4");
    const verifiedVideo = await headObject(finalObjectKey);
    if (
      !verifiedVideo ||
      verifiedVideo.size !== bytes ||
      verifiedVideo.sha256 !== uploadedVideo.sha256
    ) {
      throw new Error("Verifikasi video final di Neon Object Storage gagal.");
    }
    await db.mediaAsset.upsert({
      where: { objectKey: finalObjectKey },
      create: {
        userId: project.userId,
        videoProjectId: id,
        kind: "final_video",
        objectKey: finalObjectKey,
        mimeType: "video/mp4",
        sizeBytes: BigInt(bytes),
        sha256: uploadedVideo.sha256,
        originalName: "final.mp4",
      },
      update: {
        sizeBytes: BigInt(bytes),
        sha256: uploadedVideo.sha256,
        originalName: "final.mp4",
      },
    });

    // Simpan SRT juga sebagai MediaAsset terpisah untuk keperluan audit/koreksi.
    try {
      if (srt.trim()) {
        const srtKey = objectPrefix + "/subtitles/subtitles.srt";
        const uploadedSrt = await putFile(srtKey, subtitlePath, "application/x-subrip");
        const headSrt = await headObject(srtKey);
        if (
          !headSrt ||
          headSrt.size !== uploadedSrt.size ||
          headSrt.sha256 !== uploadedSrt.sha256
        ) {
          log.warn({ id }, "subtitle verification failed; subtitle asset not recorded");
        } else {
          await db.mediaAsset.upsert({
            where: { objectKey: srtKey },
            create: {
              userId: project.userId,
              videoProjectId: id,
              kind: "subtitle",
              objectKey: srtKey,
              mimeType: "application/x-subrip",
              sizeBytes: BigInt(uploadedSrt.size),
              sha256: uploadedSrt.sha256,
              originalName: "subtitles.srt",
            },
            update: {
              sizeBytes: BigInt(uploadedSrt.size),
              sha256: uploadedSrt.sha256,
              originalName: "subtitles.srt",
            },
          });
        }
      }
    } catch (error) {
      log.warn(
        {
          err: error instanceof Error ? error.message.slice(0, 120) : "unknown",
        },
        "subtitle generation failed"
      );
    }

    let linkedAssetIds: string[] = [];
    try {
      const parsed: unknown = JSON.parse(project.footageAssetIds || "[]");
      if (Array.isArray(parsed))
        linkedAssetIds = parsed.filter((item): item is string => typeof item === "string");
    } catch {
      linkedAssetIds = [];
    }
    const approvedAssets =
      linkedAssetIds.length > 0
        ? await db.footageAsset.count({
            where: {
              id: { in: linkedAssetIds },
              reviewStatus: "approved",
              ...(project.userId ? { userId: project.userId } : {}),
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
          })
        : 0;
    const rightsCleared = linkedAssetIds.length === 0 || approvedAssets === linkedAssetIds.length;

    let claimIssues: string[] = [];
    const doneScenesForClaimCheck = scenes.filter((scene) => scene.status === "done");
    try {
      const stored = JSON.parse(project.research || "{}") as {
        hits?: Array<{
          title: string;
          url: string;
          snippet: string;
          engine: string;
        }>;
      };
      const hits = Array.isArray(stored.hits) ? stored.hits : [];
      const validation = validateClaims({
        hits,
        scenes: doneScenesForClaimCheck.map((scene) => ({
          narration: scene.narration,
          citations: (scene as { citations?: string[] }).citations ?? null,
        })),
      });
      claimIssues = [
        ...validation.unsupportedNumericClaims,
        ...validation.contradictions,
        ...factCheckAgainstDigest(doneScenesForClaimCheck, researchDigest),
        ...(await verifyClaimsWithLlm({
          scenes: doneScenesForClaimCheck,
          digest: researchDigest,
        })),
      ];
    } catch (error) {
      log.warn(
        {
          err: error instanceof Error ? error.message.slice(0, 120) : "unknown",
        },
        "claim validation skipped"
      );
    }

    const doneScenes = scenes.filter((scene) => scene.status === "done");
    const quality = evaluateProductionQuality({
      scenes: doneScenes,
      durationSec: Math.round(duration),
      expectedDurationSec: doneScenes.reduce(
        (total, scene) => total + (scene.durationSec ?? SCENE_SEC),
        0
      ),
      rightsCleared,
      claimIssues,
      narrativeIssues: analyzeNarrativeConsistency(doneScenes),
    });

    await db.videoProject.update({
      where: { id },
      data: {
        status: "done",
        progress: 100,
        stageDetail:
          quality.status === "production_ready"
            ? "Video tersimpan aman di Object Storage · lolos quality gate"
            : "Video tersimpan aman di Object Storage · perlu tinjauan: " +
              quality.reasons.join("; "),
        qualityStatus: quality.status,
        durationSec: Math.round(duration),
        filePath: null,
        fileObjectKey: finalObjectKey,
        fileBytes: bytes,
        scenes: JSON.stringify(scenes),
      },
    });
    if (project.contentIdeaId) {
      await db.contentIdea
        .updateMany({
          where: { id: project.contentIdeaId },
          data: { status: "produced" },
        })
        .catch((statusError) =>
          log.warn(
            {
              id,
              err: statusError instanceof Error ? statusError.message.slice(0, 120) : "unknown",
            },
            "content idea status update failed"
          )
        );
    }
    await fsp.rm(dir, { recursive: true, force: true }).catch((cleanupError) => {
      log.warn(
        {
          id,
          err: cleanupError instanceof Error ? cleanupError.message.slice(0, 160) : "unknown",
        },
        "temporary render directory cleanup failed"
      );
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Kesalahan tidak diketahui";
    log.error({ id, err: msg.slice(0, 200) }, "pipeline video gagal");
    await db.videoProject
      .update({
        where: { id },
        data: { status: "error", error: msg.slice(0, 500) },
      })
      .catch(() => {});
    if (project.contentIdeaId) {
      await db.contentIdea
        .updateMany({
          where: { id: project.contentIdeaId },
          data: { status: "production_failed" },
        })
        .catch(() => {});
    }
    throw err;
  }
}

/** Hapus direktori media sebuah project. */
export async function removeMediaDir(id: string) {
  await fsp.rm(projectDir(id), { recursive: true, force: true }).catch(() => {});
}

// pastikan `run` tetap terpakai bila dibutuhkan ekspansi berikutnya
void run;
