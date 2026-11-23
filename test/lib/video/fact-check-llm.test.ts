import { afterEach, describe, expect, test, vi } from "vitest";

const complete = vi.fn();
vi.mock("@/lib/ai/router", () => ({ chatComplete: (...args: unknown[]) => complete(...args) }));

afterEach(() => complete.mockReset());

describe("M5 — LLM fact-check against research digest", () => {
  test("parses JSON issues from LLM", async () => {
    complete.mockResolvedValue('["Scene 1: angka 20% tidak ada di sumber"]');
    const { verifyClaimsWithLlm } = await import("@/lib/video/fact-check-llm");
    const issues = await verifyClaimsWithLlm({
      scenes: [{ narration: "View naik 20%" }],
      digest: "view naik 10 persen",
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("LLM:");
  });

  test("returns empty when digest missing", async () => {
    const { verifyClaimsWithLlm } = await import("@/lib/video/fact-check-llm");
    expect(await verifyClaimsWithLlm({ scenes: [{ narration: "Halo" }], digest: "" })).toEqual([]);
    expect(complete).not.toHaveBeenCalled();
  });

  test("degrades gracefully on LLM failure", async () => {
    complete.mockRejectedValue(new Error("timeout"));
    const { verifyClaimsWithLlm } = await import("@/lib/video/fact-check-llm");
    expect(
      await verifyClaimsWithLlm({ scenes: [{ narration: "Halo" }], digest: "sumber" })
    ).toEqual([]);
  });
});
