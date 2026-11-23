import { describe, expect, test } from "vitest";
import { analyzePostPublishFeedback, type FeedbackInput } from "@/lib/youtube/feedback";

const publication = {
  id: "11111111-1111-4111-8111-111111111111",
  channelId: "22222222-2222-4222-8222-222222222222",
  videoProjectId: "33333333-3333-4333-8333-333333333333",
  youtubeVideoId: "vid-1",
  publishedAt: "2026-11-01T00:00:00.000Z",
  title: "Judul video",
};

function input(overrides: Partial<FeedbackInput> = {}): FeedbackInput {
  return {
    userId: "user-1",
    publication,
    performance: {
      capturedOn: "2026-11-10T00:00:00.000Z",
      views: 2000n,
      estimatedMinutesWatched: 1200,
      averageViewDuration: 36,
      averageViewPercentage: 45,
      impressions: 50000,
      impressionsCtr: 0.04,
      estimatedRevenue: 250000,
      estimatedAdRevenue: 200000,
    },
    niche: {
      niche: "Investasi pemula",
      subNiche: "literasi finansial",
      contentPillars: ["dasar investasi", "manajemen risiko"],
    },
    ...overrides,
  };
}

describe("M7 — post-publish feedback loop", () => {
  test("menghasilkan insight untuk semua permukaan dengan data lengkap", () => {
    const result = analyzePostPublishFeedback(input());
    expect(result.status).toBe("ok");
    expect(result.metrics.views).toBe(2000);
    expect(result.metrics.minutesPerView).toBe(36);
    expect(result.metrics.revenue).toBe(250000);
    expect(result.metrics.topCountry).toBeNull();
    const surfaces = result.insights.map((i) => i.surface);
    for (const surface of ["hook", "script", "topic", "thumbnail", "niche", "revenue"])
      expect(surfaces).toContain(surface);
    expect(result.evaluation).toEqual({ status: "pending", evaluatedAt: null });
  });

  test("retensi rendah menghasilkan rekomendasi hook/script negatif", () => {
    const result = analyzePostPublishFeedback(
      input({
        performance: {
          capturedOn: "2026-11-10T00:00:00.000Z",
          views: 5000n,
          estimatedMinutesWatched: 500,
          averageViewDuration: 6,
          averageViewPercentage: 20,
          impressions: 100000,
          impressionsCtr: 0.01,
          estimatedRevenue: null,
          estimatedAdRevenue: null,
        },
      })
    );
    const hook = result.insights.find((i) => i.surface === "hook");
    const script = result.insights.find((i) => i.surface === "script");
    const thumbnail = result.insights.find((i) => i.surface === "thumbnail");
    expect(hook?.verdict).toBe("negative");
    expect(script?.verdict).toBe("negative");
    expect(thumbnail?.verdict).toBe("negative");
    expect(result.metrics.revenueAvailable).toBe(false);
    expect(result.notes.join(" ")).toContain("Revenue tidak tersedia");
  });

  test("CTR null tidak diestimasi dan dinyatakan unknown", () => {
    const base = input();
    const result = analyzePostPublishFeedback({
      ...base,
      performance: { ...base.performance!, impressionsCtr: null, impressions: null },
    });
    const thumbnail = result.insights.find((i) => i.surface === "thumbnail");
    expect(thumbnail?.verdict).toBe("unknown");
    expect(result.metrics.impressionsCtr).toBeNull();
    expect(result.notes.join(" ")).toContain("CTR tidak tersedia");
  });

  test("tanpa snapshot: insufficient_data dan tidak mengarang angka", () => {
    const result = analyzePostPublishFeedback(input({ performance: null }));
    expect(result.status).toBe("insufficient_data");
    expect(result.metrics.views).toBe(0);
    expect(result.metrics.revenue).toBeNull();
    expect(result.metrics.impressionsCtr).toBeNull();
    expect(result.insights.every((i) => i.verdict === "unknown")).toBe(true);
    expect(result.lineage.performanceCapturedOn).toBeNull();
  });

  test("data lebih awal dari 7 hari menurunkan confidence", () => {
    const result = analyzePostPublishFeedback(
      input({
        publication: { ...publication, publishedAt: "2026-11-09T00:00:00.000Z" },
      })
    );
    expect(result.notes.join(" ")).toContain("kurang dari 7 hari");
    expect(result.insights.every((i) => i.confidence !== "high")).toBe(true);
  });

  test("lineage memuat eksperimen dan negara teratas", () => {
    const result = analyzePostPublishFeedback(
      input({
        countries: [
          { countryCode: "ID", views: 1500n, estimatedRevenue: null, estimatedAdRevenue: null },
          { countryCode: "US", views: 500n, estimatedRevenue: null, estimatedAdRevenue: null },
        ],
        experiment: {
          experimentId: "exp-1",
          concepts: ["A", "B", "C"],
          selectedConcept: "B",
          qualityScore: 88,
        },
      })
    );
    expect(result.metrics.topCountry).toBe("ID");
    expect(result.lineage.experimentId).toBe("exp-1");
    expect(result.lineage.userId).toBe("user-1");
    expect(result.insights.some((i) => i.surface === "publishing")).toBe(true);
  });

  test("views trend dihitung dari snapshot sebelumnya", () => {
    const result = analyzePostPublishFeedback(
      input({
        previousPerformance: {
          capturedOn: "2026-11-03T00:00:00.000Z",
          views: 1000n,
          estimatedMinutesWatched: 600,
          averageViewDuration: 30,
          averageViewPercentage: 40,
          impressions: null,
          impressionsCtr: null,
          estimatedRevenue: null,
          estimatedAdRevenue: null,
        },
      })
    );
    expect(result.metrics.viewsTrend).toBe(1);
  });
});
