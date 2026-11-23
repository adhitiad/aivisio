import { describe, expect, test } from "vitest";
import { analyzeNarrativeConsistency } from "@/lib/video/narrative-consistency";

describe("M5 — narrative consistency", () => {
  test("accepts adjacent scenes that share an entity", () => {
    expect(
      analyzeNarrativeConsistency([
        { narration: "Kopi Gayo tumbuh di Aceh dan dikenal luas." },
        { narration: "Kopi Gayo kemudian diproses dengan metode tradisional." },
      ])
    ).toEqual([]);
  });

  test("flags adjacent scenes with no shared entity", () => {
    const issues = analyzeNarrativeConsistency([
      { narration: "Kopi Gayo tumbuh di Aceh dan dikenal luas." },
      { narration: "Sepeda Balap diproduksi di Bandung untuk kompetisi." },
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("Scene 1 dan 2");
  });
});
