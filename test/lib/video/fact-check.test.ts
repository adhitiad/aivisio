import { describe, expect, test } from "vitest";
import { factCheckAgainstDigest } from "@/lib/video/fact-check";

describe("M5 — fact check against research digest", () => {
  test("accepts numeric claims present in the digest", () => {
    expect(
      factCheckAgainstDigest(
        [{ narration: "Pertumbuhan 25% terjadi di pasar kopi." }],
        "Sumber A: pertumbuhan 25% di pasar kopi (https://example.test/a)"
      )
    ).toEqual([]);
  });

  test("rejects numeric claims absent from the digest", () => {
    const issues = factCheckAgainstDigest(
      [{ narration: "Pertumbuhan 95% terjadi di pasar kopi." }],
      "Sumber A: pertumbuhan 25% di pasar kopi"
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("95%");
  });

  test("reports missing digest instead of silently passing", () => {
    expect(
      factCheckAgainstDigest([{ narration: "Ada 10 ribu penonton." }], undefined)
    ).toHaveLength(1);
  });
});
