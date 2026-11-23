/**
 * Post-Publish Feedback Loop — analisis deterministik.
 *
 * Menghubungkan hasil aktual (YouTube Analytics yang sudah tersinkron) ke
 * permukaan keputusan: niche, topik, script, hook, thumbnail, publishing, dan
 * revenue. Tidak mengarang metrik yang tidak tersedia; tidak mengubah strategi.
 * Semua hasil berstatus `pending` sampai dievaluasi pemiliknya.
 */

export type PerformanceInput = {
  capturedOn: Date | string;
  views: bigint | number;
  estimatedMinutesWatched: number;
  averageViewDuration: number;
  averageViewPercentage: number;
  impressions: number | null;
  impressionsCtr: number | null;
  estimatedRevenue: number | null;
  estimatedAdRevenue: number | null;
};

export type CountryInput = {
  countryCode: string;
  views: bigint | number;
  estimatedRevenue: number | null;
  estimatedAdRevenue: number | null;
};

export type PublicationInput = {
  id: string;
  channelId: string;
  videoProjectId: string;
  youtubeVideoId: string | null;
  publishedAt: Date | string | null;
  title: string;
};

export type ExperimentInput = {
  experimentId: string;
  concepts: string[];
  selectedConcept?: string | null;
  qualityScore?: number | null;
} | null;

export type NicheInput = {
  niche: string;
  subNiche?: string | null;
  contentPillars?: string[];
} | null;

export type FeedbackInput = {
  userId: string;
  publication: PublicationInput;
  performance: PerformanceInput | null;
  previousPerformance?: PerformanceInput | null;
  countries?: CountryInput[];
  experiment?: ExperimentInput;
  niche?: NicheInput;
};

export type FeedbackSurface =
  "niche" | "topic" | "script" | "hook" | "thumbnail" | "publishing" | "revenue";

/** Permukaan keputusan yang dianalisis setelah tayang. */
export const FEEDBACK_SURFACES = [
  "niche",
  "topic",
  "script",
  "hook",
  "thumbnail",
  "publishing",
  "revenue",
] as const satisfies readonly FeedbackSurface[];

export type FeedbackInsightItem = {
  surface: FeedbackSurface;
  verdict: "positive" | "negative" | "neutral" | "unknown";
  finding: string;
  recommendation: string;
  confidence: "low" | "medium" | "high";
};

export type FeedbackResult = {
  status: "ok" | "insufficient_data";
  metrics: {
    views: number;
    averageViewPercentage: number;
    averageViewDurationSec: number;
    minutesPerView: number | null;
    impressions: number | null;
    impressionsCtr: number | null;
    revenue: number | null;
    revenueAvailable: boolean;
    viewsTrend: number | null;
    topCountry: string | null;
  };
  insights: FeedbackInsightItem[];
  lineage: {
    userId: string;
    channelId: string;
    publicationId: string;
    youtubeVideoId: string | null;
    videoProjectId: string;
    performanceCapturedOn: string | null;
    experimentId: string | null;
    source: string;
  };
  evaluation: { status: "pending"; evaluatedAt: null };
  notes: string[];
};

function asNumber(value: bigint | number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function analyzePostPublishFeedback(input: FeedbackInput): FeedbackResult {
  const { publication, performance: p, previousPerformance: prev, countries = [] } = input;
  const views = p ? asNumber(p.views) : 0;
  const minutesPerView = p && views > 0 ? (p.estimatedMinutesWatched * 60) / views : null;
  const revenue = p ? (p.estimatedRevenue ?? p.estimatedAdRevenue) : null;
  const topCountry =
    [...countries].sort((a, b) => asNumber(b.views) - asNumber(a.views))[0]?.countryCode ?? null;
  const viewsTrend =
    p && prev && asNumber(prev.views) > 0
      ? (views - asNumber(prev.views)) / asNumber(prev.views)
      : null;

  const notes: string[] = [];
  if (!p) notes.push("Belum ada snapshot performa pasca-publikasi.");
  if (p && p.impressionsCtr === null)
    notes.push("CTR tidak tersedia dari metrik yang disinkronkan; tidak diestimasi.");
  if (revenue === null) notes.push("Revenue tidak tersedia; tidak diisi dengan nol.");

  const daysSincePublish = p
    ? (new Date(p.capturedOn).getTime() -
        new Date(publication.publishedAt ?? p.capturedOn).getTime()) /
      (24 * 60 * 60 * 1000)
    : null;
  const earlyData = daysSincePublish !== null && daysSincePublish >= 0 && daysSincePublish < 7;
  if (earlyData) notes.push("Data kurang dari 7 hari setelah publikasi; interpretasi sementara.");

  const confidence: FeedbackInsightItem["confidence"] =
    views >= 1000 && !earlyData ? "high" : views > 0 ? "medium" : "low";

  const insights: FeedbackInsightItem[] = [];
  const push = (item: FeedbackInsightItem) => insights.push(item);

  if (!p || views === 0) {
    push({
      surface: "publishing",
      verdict: "unknown",
      finding: "Belum cukup data performa untuk menilai publikasi ini.",
      recommendation: "Sinkronkan Analytics untuk rentang tanggal setelah publikasi.",
      confidence: "low",
    });
  } else {
    const retention = p.averageViewPercentage;
    if (retention < 30) {
      push({
        surface: "hook",
        verdict: "negative",
        finding: `Retensi rata-rata ${retention.toFixed(1)}% tergolong rendah.`,
        recommendation: "Uji ulang hook 3 detik pertama dan pacing bagian awal.",
        confidence,
      });
      push({
        surface: "script",
        verdict: "negative",
        finding: "Kesesuaian isi dengan judul perlu diperiksa.",
        recommendation: "Rapikan struktur script agar janji judul dipenuhi lebih awal.",
        confidence,
      });
    } else if (retention >= 50) {
      push({
        surface: "hook",
        verdict: "positive",
        finding: `Retensi rata-rata ${retention.toFixed(1)}% tergolong kuat.`,
        recommendation: "Pertahankan pola hook ini untuk seri lanjutan.",
        confidence,
      });
      push({
        surface: "script",
        verdict: "positive",
        finding: "Struktur script selaras dengan retensi yang kuat.",
        recommendation: "Gunakan pola script ini sebagai baseline seri berikutnya (advisori).",
        confidence,
      });
    } else {
      push({
        surface: "hook",
        verdict: "neutral",
        finding: `Retensi rata-rata ${retention.toFixed(1)}% masih menengah.`,
        recommendation: "Bandingkan dengan video sejenis sebelum mengubah hook.",
        confidence,
      });
      push({
        surface: "script",
        verdict: "neutral",
        finding: "Belum ada sinyal kuat bahwa struktur script perlu diubah.",
        recommendation: "Evaluasi urutan informasi sebelum memutuskan revisi script.",
        confidence,
      });
    }

    if (retention >= 50 || (minutesPerView !== null && minutesPerView >= 30)) {
      push({
        surface: "topic",
        verdict: "positive",
        finding: "Topik/video ini menunjukkan keterlibatan di atas ambang dasar.",
        recommendation: "Prioritaskan topik serupa dalam rekomendasi berikutnya (advisori).",
        confidence,
      });
    } else if (retention < 30) {
      push({
        surface: "topic",
        verdict: "negative",
        finding: "Topik/video ini belum menunjukkan keterlibatan kuat.",
        recommendation: "Uji sudut pandang berbeda sebelum memprioritaskan topik ini.",
        confidence,
      });
    }

    if (p.impressionsCtr === null) {
      push({
        surface: "thumbnail",
        verdict: "unknown",
        finding: "CTR tayangan tidak tersedia pada metrik aktual.",
        recommendation:
          "Gunakan eksperimen thumbnail A/B/C sebagai pembanding, bukan estimasi CTR.",
        confidence: "low",
      });
    } else {
      const ctr = p.impressionsCtr;
      push({
        surface: "thumbnail",
        verdict: ctr < 0.02 ? "negative" : ctr >= 0.05 ? "positive" : "neutral",
        finding: `CTR tayangan aktual ${(ctr * 100).toFixed(2)}%.`,
        recommendation:
          ctr < 0.02
            ? "Bandingkan konsep A/B/C dan uji hook visual yang lebih jelas."
            : "Pertahankan konsep pemenang sebagai baseline eksperimen berikutnya.",
        confidence,
      });
    }

    if (input.experiment?.experimentId) {
      push({
        surface: "thumbnail",
        verdict: "neutral",
        finding: `Eksperimen ${input.experiment.experimentId} terhubung ke publikasi ini.`,
        recommendation:
          "Bandingkan konsep terpilih dengan metrik aktual setelah evaluasi; jangan otomatis terapkan.",
        confidence,
      });
    }

    if (input.niche?.niche) {
      push({
        surface: "niche",
        verdict: retention >= 50 ? "positive" : retention < 30 ? "negative" : "neutral",
        finding: `Niche "${input.niche.niche}" memiliki sinyal performa dari video ini.`,
        recommendation: "Perbarui peringkat niche hanya setelah insight dievaluasi.",
        confidence,
      });
    }

    if (topCountry) {
      push({
        surface: "publishing",
        verdict: "neutral",
        finding: `Negara dengan views tertinggi: ${topCountry}.`,
        recommendation: "Sesuaikan jadwal/bahasa dengan audiens tersebut setelah evaluasi.",
        confidence,
      });
    }

    if (revenue === null) {
      push({
        surface: "revenue",
        verdict: "unknown",
        finding: "Revenue aktual tidak tersedia untuk video ini.",
        recommendation: "Jangan memakai proyeksi sebagai pendapatan tercatat.",
        confidence: "low",
      });
    } else {
      const rpm = views > 0 ? (revenue / views) * 1000 : null;
      push({
        surface: "revenue",
        verdict: "neutral",
        finding: `Revenue aktual tercatat${rpm !== null ? ` (setara RPM ${rpm.toFixed(2)})` : ""}.`,
        recommendation: "Pakai sebagai baseline historis, bukan jaminan video berikutnya.",
        confidence,
      });
    }
  }

  return {
    status: p && views > 0 ? "ok" : "insufficient_data",
    metrics: {
      views,
      averageViewPercentage: p?.averageViewPercentage ?? 0,
      averageViewDurationSec: p?.averageViewDuration ?? 0,
      minutesPerView,
      impressions: p?.impressions ?? null,
      impressionsCtr: p?.impressionsCtr ?? null,
      revenue,
      revenueAvailable: revenue !== null,
      viewsTrend,
      topCountry,
    },
    insights,
    lineage: {
      userId: input.userId,
      channelId: publication.channelId,
      publicationId: publication.id,
      youtubeVideoId: publication.youtubeVideoId,
      videoProjectId: publication.videoProjectId,
      performanceCapturedOn: p ? new Date(p.capturedOn).toISOString() : null,
      experimentId: input.experiment?.experimentId ?? null,
      source: p ? "youtube-analytics-api" : "none",
    },
    evaluation: { status: "pending", evaluatedAt: null },
    notes,
  };
}
