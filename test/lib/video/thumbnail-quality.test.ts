import { describe, expect, test } from "vitest";
import { THUMBNAIL_QUALITY } from "@/lib/video/config";
import { analyzeThumbnailQuality } from "@/lib/video/thumbnail-quality";

function png(width: number, height: number, extraBytes = 1200): Buffer {
  const head = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head, 0);
  head.write("IHDR", 12, "ascii");
  head.writeUInt32BE(width, 16);
  head.writeUInt32BE(height, 20);
  return Buffer.concat([head, Buffer.alloc(extraBytes, 7)]);
}

const GOOD_BRIEF = {
  topic: "Belajar investasi pemula",
  titleSuggestion: "Investasi Mulai Rp10k",
  visualHook: "Close-up subjek dengan angka besar, negative space, high contrast",
  rationale: "Cinematic lighting, sharp detail, clean background, readable at mobile size",
  imagePrompt:
    "One unmistakable focal subject, clear hierarchy, rule of thirds, high contrast, no logo, no watermark, avoid garbled typography",
};

describe("M6 — deterministik kualitas thumbnail", () => {
  test("konfigurasi global konsisten", () => {
    const total = Object.values(THUMBNAIL_QUALITY.weights).reduce((a, b) => a + b, 0);
    expect(total).toBe(100);
    expect(THUMBNAIL_QUALITY.minScore).toBe(70);
    expect(THUMBNAIL_QUALITY.criticalChecks).toEqual(["focal", "brand", "image"]);
  });

  test("brief baik + PNG 16:9 valid lolos dengan skor penuh", () => {
    const result = analyzeThumbnailQuality({ brief: GOOD_BRIEF, image: png(1344, 768) });
    expect(result.score).toBe(100);
    expect(result.passed).toBe(true);
    expect(result.checks.every((c) => c.passed)).toBe(true);
  });

  test("brief tanpa berkas gambar tetap dinilai (image tidak dihukum)", () => {
    const result = analyzeThumbnailQuality({ brief: GOOD_BRIEF });
    expect(result.score).toBe(100);
    expect(result.passed).toBe(true);
    expect(result.checks.find((c) => c.id === "image")?.detail).toContain("Tidak dinilai");
  });

  test("brief buruk + PNG bukan 16:9 gagal pada pemeriksaan kritis", () => {
    const result = analyzeThumbnailQuality({
      brief: {
        titleSuggestion:
          "Judul yang sangat panjang dan melebihi batas karakter yang ditentukan dalam konfigurasi global",
        imagePrompt:
          "logo watermark competitor screenshot of another channel crowded many subjects",
      },
      image: png(1024, 1024),
    });
    expect(result.passed).toBe(false);
    expect(result.checks.find((c) => c.id === "focal")?.passed).toBe(false);
    expect(result.checks.find((c) => c.id === "brand")?.passed).toBe(false);
    expect(result.checks.find((c) => c.id === "image")?.passed).toBe(false);
    expect(result.summary).toContain("Perbaiki");
  });

  test("PNG rusak ditolak", () => {
    const result = analyzeThumbnailQuality({
      brief: GOOD_BRIEF,
      image: Buffer.from("bukan png", "utf8"),
    });
    expect(result.checks.find((c) => c.id === "image")?.detail).toContain("bukan PNG");
  });

  test("kontras rendah menurunkan skor tetapi tidak menggagalkan bila kritis lolos", () => {
    const result = analyzeThumbnailQuality({
      brief: {
        ...GOOD_BRIEF,
        rationale: "flat lighting, low contrast",
        visualHook: "close-up subject",
      },
      image: png(1344, 768),
    });
    expect(result.checks.find((c) => c.id === "contrast")?.passed).toBe(false);
    expect(result.score).toBeLessThan(100);
  });
});
