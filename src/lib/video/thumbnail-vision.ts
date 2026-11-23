/**
 * Deteksi visual thumbnail berbasis model multimodal (vision).
 *
 * Gambar dikirim ke provider vision yang ditentukan di THUMBNAIL_QUALITY.vision
 * via visionComplete(). Hasil divalidasi dengan Zod. Kegagalan apa pun
 * dikembalikan sebagai status "error"/"unavailable" — tidak melempar — agar
 * pipeline generate tetap memakai skor deterministik sebagai fallback.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { visionComplete } from "@/lib/ai/router";
import { THUMBNAIL_QUALITY } from "./config";
import type { ThumbnailBrief } from "./thumbnail-quality";

export type VisionCheckId =
  "scene" | "focal" | "composition" | "textPlacement" | "contrast" | "brand" | "enhancement";

export type VisionCheck = {
  id: VisionCheckId;
  label: string;
  score: number;
  reason: string;
};

export type VisionResult = {
  status: "ok" | "unavailable" | "error";
  score: number | null;
  passed: boolean | null;
  checks: VisionCheck[];
  summary: string;
  provider?: string;
  model?: string;
  error?: string;
};

const CHECK_LABELS: Record<VisionCheckId, string> = {
  scene: "Kesesuaian adegan",
  focal: "Subjek fokus",
  composition: "Komposisi",
  textPlacement: "Penempatan teks",
  contrast: "Kontras & warna",
  brand: "Konsistensi brand",
  enhancement: "Ketajaman & latar",
};

const scoreSchema = z.object({
  score: z.number().min(0).max(100),
  reason: z.string().max(300),
});
const visionSchema = z.object({
  scene: scoreSchema,
  focal: scoreSchema,
  composition: scoreSchema,
  textPlacement: scoreSchema,
  contrast: scoreSchema,
  brand: scoreSchema,
  enhancement: scoreSchema,
  overall: z.number().min(0).max(100),
  summary: z.string().max(400),
});

const cache = new Map<string, VisionResult>();
const CACHE_LIMIT = 200;

function parseVision(raw: string): z.infer<typeof visionSchema> {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const json = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return visionSchema.parse(JSON.parse(json));
}

function promptFor(brief: ThumbnailBrief): string {
  return [
    "You are a strict YouTube thumbnail quality reviewer. Analyze the IMAGE itself, not the text description.",
    "Return ONLY a JSON object. No markdown, no prose outside JSON.",
    "Fields (each with `score` 0-100 and `reason` max 200 chars):",
    "- scene: does the depicted scene match the actual video topic?",
    "- focal: is there one unmistakable focal subject, or is it crowded/ambiguous?",
    "- composition: framing, rule of thirds, negative space, visual hierarchy.",
    "- textPlacement: any rendered text — is it legible at mobile size, garbled, overlapping the subject, or badly placed? Score high if no text or clean minimal text.",
    "- contrast: brightness/color contrast and readability in a small feed.",
    "- brand: no logos/watermarks/copied competitor artwork; style consistency.",
    "- enhancement: sharpness, clean background, absence of artifacts.",
    "Then `overall` 0-100 and `summary` max 250 chars.",
    `Video topic: ${brief.topic ?? "-"}`,
    `Title suggestion: ${brief.titleSuggestion ?? "-"}`,
    `Visual hook: ${brief.visualHook ?? "-"}`,
    `Creative direction: ${brief.imagePrompt ?? brief.prompt ?? "-"}`,
  ].join("\n");
}

export async function analyzeThumbnailVision(input: {
  image: Buffer;
  brief: ThumbnailBrief;
}): Promise<VisionResult> {
  const cfg = THUMBNAIL_QUALITY.vision;
  if (!input.image?.length) {
    return {
      status: "unavailable",
      score: null,
      passed: null,
      checks: [],
      summary: "Tidak ada berkas gambar untuk dianalisis.",
    };
  }
  const key = createHash("sha256").update(input.image).digest("hex");
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    const raw = await visionComplete({
      prompt: promptFor(input.brief),
      imageBase64: input.image.toString("base64"),
      timeoutMs: cfg.timeoutMs,
    });
    const parsed = parseVision(raw);
    const entries = Object.entries(parsed).filter(
      ([name]) => name !== "overall" && name !== "summary"
    ) as Array<[VisionCheckId, { score: number; reason: string }]>;
    const checks: VisionCheck[] = entries.map(([id, value]) => ({
      id,
      label: CHECK_LABELS[id],
      score: Math.round(value.score),
      reason: value.reason.slice(0, 300),
    }));
    const critical = ["focal", "brand"] as const;
    const criticalOk = critical.every((id) => checks.find((c) => c.id === id)!.score >= 60);
    const passed = parsed.overall >= THUMBNAIL_QUALITY.minScore && criticalOk;
    const result: VisionResult = {
      status: "ok",
      score: Math.round(parsed.overall),
      passed,
      checks,
      summary: parsed.summary.slice(0, 400),
      provider: cfg.providerKey,
      model: cfg.model || undefined,
    };
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const unavailable = /belum aktif|belum diisi|not configured/i.test(message);
    return {
      status: unavailable ? "unavailable" : "error",
      score: null,
      passed: null,
      checks: [],
      summary: "Analisis vision tidak tersedia; pakai skor deterministik.",
      provider: cfg.providerKey,
      error: message.slice(0, 300),
    };
  }
}
