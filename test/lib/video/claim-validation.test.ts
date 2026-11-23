import { describe, expect, test } from "vitest";
import { validateClaims } from "@/lib/video/claim-validation";

const hits = [
  {
    title: "Sumber A",
    url: "https://example.test/a",
    snippet: "data",
    engine: "google",
  },
  {
    title: "Sumber B",
    url: "https://example.test/b",
    snippet: "data",
    engine: "bing",
  },
];

describe("M5 — claim validation", () => {
  test("numeric claims need a cited verification source", () => {
    const result = validateClaims({
      hits,
      scenes: [
        {
          narration: "Menurut riset, pertumbuhannya mencapai 25% tahun ini.",
          citations: ["https://example.test/a"],
        },
        { narration: "Jumlah penontonnya 12 ribu orang minggu ini." },
      ],
    });
    expect(result.unsupportedNumericClaims).toHaveLength(1);
    expect(result.unsupportedNumericClaims[0]).toContain("Scene 2");
  });

  test("detects contradictory values for the same unit", () => {
    const result = validateClaims({
      hits,
      scenes: [
        {
          narration: "Pertumbuhan 25% pada periode pertama.",
          citations: ["https://example.test/a"],
        },
        {
          narration: "Pertumbuhan 40% pada periode berikutnya.",
          citations: ["https://example.test/b"],
        },
      ],
    });
    expect(result.unsupportedNumericClaims).toHaveLength(0);
    expect(result.contradictions.join(" ")).toMatch(/bertentangan/);
  });
});
