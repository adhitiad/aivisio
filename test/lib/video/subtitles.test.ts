import { describe, expect, test } from "vitest";
import { buildSrt } from "@/lib/video/subtitles";

describe("M5 — deterministic SRT", () => {
  test("builds timed cues from scene narration", () => {
    const srt = buildSrt([
      {
        narration: "Ini adalah narasi scene pertama yang cukup panjang untuk dibaca.",
      },
      { narration: null },
      { narration: "Narasi scene ketiga juga ditulis lengkap." },
    ]);

    expect(srt).toContain("1\n00:00:00,000 --> 00:00:10,000");
    expect(srt).toContain("2\n00:00:20,000 --> 00:00:30,000");
    expect(srt).not.toContain("2\n00:00:10,000");
    expect(srt).not.toContain("null");
  });

  test("skips empty narration entirely", () => {
    expect(buildSrt([{ narration: "" }])).toBe("");
  });
});
