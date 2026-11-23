import { describe, expect, test } from "vitest";
import { evaluateProductionQuality, isPlaceholderNarration } from "@/lib/video/quality-gate";

describe("M5 — production quality gate", () => {
  test("marks a clean render as production ready", () => {
    const result = evaluateProductionQuality({
      scenes: [
        {
          narration: "Penjelasan lengkap tentang topik video yang benar-benar ditulis.",
          asset: "video",
        },
        {
          narration: "Contoh kedua dengan narasi yang memadai dan tidak placeholder.",
          asset: "image",
        },
      ],
      durationSec: 20,
      expectedDurationSec: 20,
      rightsCleared: true,
    });
    expect(result.status).toBe("production_ready");
    expect(result.reasons).toEqual([]);
  });

  test("rejects placeholder narration, excessive fallback, and duration drift", () => {
    const result = evaluateProductionQuality({
      scenes: [
        { narration: "lorem ipsum", asset: "fallback" },
        { narration: "", asset: "fallback" },
        { narration: "https://example.test", asset: "fallback" },
      ],
      durationSec: 40,
      expectedDurationSec: 30,
      rightsCleared: false,
      claimIssues: ["Klaim tanpa sitasi."],
    });
    expect(result.status).toBe("needs_review");
    expect(result.reasons.join(" ")).toMatch(/narasi placeholder/i);
    expect(result.reasons.join(" ")).toMatch(/fallback/i);
    expect(result.reasons.join(" ")).toMatch(/durasi/i);
    expect(result.reasons.join(" ")).toMatch(/hak penggunaan/i);
    expect(result.reasons).toContain("Klaim tanpa sitasi.");
  });

  test("narration helper treats short and URL text as placeholders", () => {
    expect(isPlaceholderNarration("pendek")).toBe(true);
    expect(isPlaceholderNarration("https://example.test/sumber")).toBe(true);
    expect(
      isPlaceholderNarration("Narasi yang cukup panjang untuk dipakai sebagai subtitle video.")
    ).toBe(false);
  });
});
