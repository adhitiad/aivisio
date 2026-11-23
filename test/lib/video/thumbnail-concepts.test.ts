import { describe, expect, test, vi } from "vitest";

vi.mock("@/lib/ai/router", () => ({
  chatComplete: vi.fn(),
}));

import { chatComplete } from "@/lib/ai/router";
import { fallbackThumbnailConcepts, planThumbnailConcepts } from "@/lib/video/thumbnail-concepts";

describe("M6 — thumbnail concept planning", () => {
  test("fallback returns three distinct concepts A/B/C", () => {
    const concepts = fallbackThumbnailConcepts("Belajar investasi", "bold text");
    expect(concepts).toHaveLength(3);
    expect(concepts.map((c) => c.concept)).toEqual(["A", "B", "C"]);
    for (const c of concepts) {
      expect(c.titleSuggestion.length).toBeGreaterThan(0);
      expect(c.visualHook.length).toBeGreaterThan(0);
      expect(c.rationale.length).toBeGreaterThan(0);
      expect(c.imagePrompt.length).toBeGreaterThan(0);
    }
  });

  test("planThumbnailConcepts parses valid JSON from LLM", async () => {
    vi.mocked(chatComplete).mockResolvedValueOnce(
      JSON.stringify([
        {
          concept: "A",
          titleSuggestion: "T1",
          visualHook: "H1",
          rationale: "R1",
          imagePrompt: "P1",
        },
        {
          concept: "B",
          titleSuggestion: "T2",
          visualHook: "H2",
          rationale: "R2",
          imagePrompt: "P2",
        },
        {
          concept: "C",
          titleSuggestion: "T3",
          visualHook: "H3",
          rationale: "R3",
          imagePrompt: "P3",
        },
      ])
    );
    const concepts = await planThumbnailConcepts({
      topic: "Investasi",
      creativeDirection: "dramatic",
    });
    expect(concepts.map((c) => c.titleSuggestion)).toEqual(["T1", "T2", "T3"]);
    expect(concepts.map((c) => c.concept)).toEqual(["A", "B", "C"]);
  });

  test("planThumbnailConcepts falls back on invalid output", async () => {
    vi.mocked(chatComplete).mockResolvedValueOnce("not json");
    const concepts = await planThumbnailConcepts({
      topic: "Investasi",
      creativeDirection: "dramatic",
    });
    expect(concepts).toHaveLength(3);
    expect(concepts[0].concept).toBe("A");
  });
});
