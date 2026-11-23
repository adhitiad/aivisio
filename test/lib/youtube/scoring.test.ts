import { describe, expect, test } from "vitest";
import {
  classifyOpportunity,
  deriveObservedMomentum,
  scoreYoutubeOpportunity,
} from "@/lib/youtube/scoring";

describe("YouTube opportunity scoring", () => {
  test("derives views/day from two observed public-stat snapshots", () => {
    const momentum = deriveObservedMomentum({
      currentViews: 13_000n,
      previousViews: 10_000n,
      sampleHours: 24,
    });
    expect(momentum?.viewsPerDay).toBe(3000);
    expect(momentum?.growthPct).toBe(30);
    expect(momentum?.sampleHours).toBe(24);
  });

  test("does not infer momentum from missing or invalid history", () => {
    expect(
      deriveObservedMomentum({
        currentViews: 13_000n,
        previousViews: 10_000n,
        sampleHours: 12,
      })
    ).toBe(null);
    expect(
      deriveObservedMomentum({
        currentViews: 10_000n,
        previousViews: 13_000n,
        sampleHours: 24,
      })
    ).toBe(null);
  });

  test("returns bounded, explainable scores and limited confidence without history", () => {
    const result = scoreYoutubeOpportunity(
      {
        viewsPerDay: 1200,
        engagementRate: 4.2,
        subscriberCount: 20_000n,
        publishedAt: new Date("2026-11-10T00:00:00.000Z"),
        momentumViewsPerDay: null,
        momentumGrowthPct: null,
        momentumSampleHours: null,
        sampleVelocityIndex: 135,
        observationCount: 0,
      },
      new Date("2026-11-20T00:00:00.000Z")
    );

    expect(result.score >= 0 && result.score <= 100).toBe(true);
    expect(result.confidence).toBe("limited");
    expect(result.components.momentum.available).toBe(false);
    expect(result.rationale.length).toBe(7);
  });

  test("increases confidence after repeated observations", () => {
    const result = scoreYoutubeOpportunity({
      viewsPerDay: 1200,
      engagementRate: 4.2,
      subscriberCount: 20_000n,
      publishedAt: new Date("2026-11-10T00:00:00.000Z"),
      momentumViewsPerDay: 2400,
      momentumGrowthPct: 100,
      momentumSampleHours: 48,
      sampleVelocityIndex: 135,
      observationCount: 4,
    });
    expect(result.confidence).toBe("high");
    expect(result.components.momentum.available).toBe(true);
  });
});

describe("YouTube opportunity classification", () => {
  test("detects breakout from rapid momentum acceleration", () => {
    const labels = classifyOpportunity({
      viewsPerDay: 100,
      engagementRate: 3,
      subscriberCount: 5_000n,
      publishedAt: new Date("2026-11-10T00:00:00.000Z"),
      momentumViewsPerDay: 400,
      momentumGrowthPct: 200,
      momentumSampleHours: 48,
      sampleVelocityIndex: 160,
      observationCount: 2,
    });
    expect(labels).toContain("breakout");
  });

  test("detects low-competition content gap", () => {
    const labels = classifyOpportunity({
      viewsPerDay: 2000,
      engagementRate: 5,
      subscriberCount: 1_000n,
      publishedAt: new Date("2026-11-10T00:00:00.000Z"),
      momentumViewsPerDay: null,
      momentumGrowthPct: null,
      momentumSampleHours: null,
      sampleVelocityIndex: 180,
      observationCount: 0,
    });
    expect(labels).toContain("high-demand");
    expect(labels).toContain("low-competition");
    expect(labels).toContain("content-gap");
  });

  test("detects high-competition when reach ratio is tiny", () => {
    const labels = classifyOpportunity({
      viewsPerDay: 50,
      engagementRate: 1,
      subscriberCount: 1_000_000n,
      publishedAt: new Date("2026-11-10T00:00:00.000Z"),
      momentumViewsPerDay: null,
      momentumGrowthPct: null,
      momentumSampleHours: null,
      sampleVelocityIndex: 60,
      observationCount: 0,
    });
    expect(labels).toContain("high-competition");
  });

  test("detects evergreen for older sustained videos", () => {
    const labels = classifyOpportunity(
      {
        viewsPerDay: 500,
        engagementRate: 4,
        subscriberCount: 10_000n,
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
        momentumViewsPerDay: null,
        momentumGrowthPct: null,
        momentumSampleHours: null,
        sampleVelocityIndex: 120,
        observationCount: 0,
      },
      new Date("2026-11-21T00:00:00.000Z")
    );
    expect(labels).toContain("evergreen");
  });

  test("returns neutral when no strong signal", () => {
    const labels = classifyOpportunity({
      viewsPerDay: 5,
      engagementRate: 0.5,
      subscriberCount: null,
      publishedAt: new Date("2026-11-10T00:00:00.000Z"),
      momentumViewsPerDay: null,
      momentumGrowthPct: null,
      momentumSampleHours: null,
      sampleVelocityIndex: 40,
      observationCount: 0,
    });
    expect(labels).toEqual(["neutral"]);
  });
});
