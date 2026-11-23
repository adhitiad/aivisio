import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("@/lib/ai/router", () => ({
  visionComplete: vi.fn(),
}));

import { visionComplete } from "@/lib/ai/router";
import { analyzeThumbnailVision } from "@/lib/video/thumbnail-vision";

/** Buffer unik per test supaya cache sha256 tidak saling mengganggu. */
function image(seed: string): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from(seed.repeat(40)),
  ]);
}
const BRIEF = {
  topic: "Investasi pemula",
  titleSuggestion: "Mulai Rp10k",
  visualHook: "Close-up subjek",
};

const GOOD_JSON = JSON.stringify({
  scene: { score: 90, reason: "Sesuai topik" },
  focal: { score: 88, reason: "Satu subjek jelas" },
  composition: { score: 80, reason: "Komposisi seimbang" },
  textPlacement: { score: 85, reason: "Teks tidak mengganggu" },
  contrast: { score: 92, reason: "Kontras tinggi" },
  brand: { score: 95, reason: "Tanpa logo" },
  enhancement: { score: 84, reason: "Tajam" },
  overall: 88,
  summary: "Layak untuk eksperimen.",
});

beforeEach(() => {
  vi.mocked(visionComplete).mockReset();
});

describe("M6 — deteksi visual berbasis vision", () => {
  test("mem-parse respons JSON dan menghitung skor/passed", async () => {
    vi.mocked(visionComplete).mockResolvedValueOnce(GOOD_JSON);
    const result = await analyzeThumbnailVision({ image: image("ok"), brief: BRIEF });
    expect(result.status).toBe("ok");
    expect(result.score).toBe(88);
    expect(result.passed).toBe(true);
    expect(result.checks).toHaveLength(7);
    expect(result.checks.find((c) => c.id === "focal")?.score).toBe(88);
    expect(visionComplete).toHaveBeenCalledWith(
      expect.objectContaining({ imageBase64: expect.any(String) })
    );
  });

  test("toleransi markdown fence", async () => {
    vi.mocked(visionComplete).mockResolvedValueOnce(`\`\`\`json\n${GOOD_JSON}\n\`\`\``);
    const result = await analyzeThumbnailVision({ image: image("fence"), brief: BRIEF });
    expect(result.status).toBe("ok");
    expect(result.score).toBe(88);
  });

  test("skor rendah pada pemeriksaan kritis menggagalkan", async () => {
    const parsed = JSON.parse(GOOD_JSON);
    parsed.focal.score = 40;
    vi.mocked(visionComplete).mockResolvedValueOnce(JSON.stringify(parsed));
    const result = await analyzeThumbnailVision({ image: image("low"), brief: BRIEF });
    expect(result.status).toBe("ok");
    expect(result.passed).toBe(false);
  });

  test("kegagalan provider dikembalikan sebagai error, tidak melempar", async () => {
    vi.mocked(visionComplete).mockRejectedValueOnce(new Error("HTTP 401 dari OpenRouter"));
    const result = await analyzeThumbnailVision({ image: image("error"), brief: BRIEF });
    expect(result.status).toBe("error");
    expect(result.score).toBeNull();
    expect(result.error).toContain("401");
  });

  test("provider belum aktif dilaporkan unavailable", async () => {
    vi.mocked(visionComplete).mockRejectedValueOnce(
      new Error('Provider vision "openrouter" belum aktif.')
    );
    const result = await analyzeThumbnailVision({ image: image("unavailable"), brief: BRIEF });
    expect(result.status).toBe("unavailable");
  });

  test("cache berdasarkan sha256 berkas", async () => {
    vi.mocked(visionComplete).mockResolvedValue(GOOD_JSON);
    const cachedImage = image("cache");
    await analyzeThumbnailVision({ image: cachedImage, brief: BRIEF });
    await analyzeThumbnailVision({ image: cachedImage, brief: BRIEF });
    expect(visionComplete).toHaveBeenCalledTimes(1);
  });
});
