/**
 * Bukti runtime PHASE 7 — post-publish feedback loop.
 *
 * Read-only. Tidak memanggil Google dan tidak menulis ke database. Membaca
 * koneksi YouTube, channel, publikasi, snapshot performa, dan insight feedback
 * yang benar-benar ada, lalu menyatakan item mana yang sudah/belum terbukti.
 *
 * Jalankan: bun run scripts/verify-phase7-runtime.ts
 *
 * Catatan: skrip ini hanya membuktikan data di database. Video yang benar-benar
 * tayang tetap harus dikonfirmasi di YouTube Studio oleh pemilik.
 */
import "@/lib/env";
import { db } from "@/lib/db";

const REDACTED = "[redacted]";

function scopeNames(raw: string): string[] {
  return raw
    .split(/\s+/)
    .map((scope) => scope.trim())
    .filter(Boolean)
    .map((scope) => scope.replace("https://www.googleapis.com/auth/", ""))
    .sort();
}

function fmt(value: Date | null | undefined): string {
  return value ? value.toISOString() : "—";
}

const checks: { name: string; ok: boolean; detail: string }[] = [];
function check(name: string, ok: boolean, detail: string) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "MISS"}  ${name}: ${detail}`);
}

const connection = await db.youtubeOAuthConnection.findFirst({
  orderBy: { createdAt: "desc" },
  select: {
    id: true,
    userId: true,
    googleEmail: true,
    connectionStatus: true,
    lastVerifiedAt: true,
    tokenExpiresAt: true,
    scopes: true,
    createdAt: true,
  },
});

if (!connection) {
  check(
    "Koneksi YouTube",
    false,
    "belum ada YoutubeOAuthConnection. Pemilik harus menyelesaikan consent Google di /dashboard/analytics."
  );
} else {
  const scopes = scopeNames(connection.scopes);
  const hasAnalytics = scopes.includes("yt-analytics.readonly");
  const hasUpload = scopes.includes("youtube.upload");
  check(
    "Koneksi YouTube",
    connection.connectionStatus === "connected" && hasAnalytics,
    `status=${connection.connectionStatus}, email=${connection.googleEmail ?? REDACTED}, ` +
      `scope analytics=${hasAnalytics}, upload=${hasUpload}, lastVerified=${fmt(connection.lastVerifiedAt)}`
  );
  console.log(`       tokenExpiresAt=${fmt(connection.tokenExpiresAt)} (token tidak dicetak)`);
}

const channels = await db.youtubeChannel.findMany({
  where: connection ? { userId: connection.userId } : undefined,
  orderBy: { createdAt: "desc" },
  select: {
    id: true,
    userId: true,
    youtubeChannelId: true,
    title: true,
    connectionStatus: true,
    lastSyncedAt: true,
    lastAnalyticsSyncedAt: true,
    analyticsSyncError: true,
  },
});

if (channels.length === 0) {
  check("Channel terhubung", false, "belum ada YoutubeChannel untuk user ini.");
} else {
  for (const channel of channels) {
    check(
      `Channel ${channel.title}`,
      channel.connectionStatus === "connected",
      `youtubeChannelId=${channel.youtubeChannelId}, status=${channel.connectionStatus}, ` +
        `lastSynced=${fmt(channel.lastSyncedAt)}, lastAnalyticsSynced=${fmt(channel.lastAnalyticsSyncedAt)}` +
        (channel.analyticsSyncError ? `, syncError=${channel.analyticsSyncError}` : "")
    );
  }
}

const publications = await db.youtubePublication.findMany({
  where: connection ? { userId: connection.userId } : undefined,
  orderBy: { createdAt: "desc" },
  take: 10,
  select: {
    id: true,
    channelId: true,
    videoProjectId: true,
    youtubeVideoId: true,
    title: true,
    status: true,
    privacyStatus: true,
    publishedAt: true,
    createdAt: true,
  },
});

if (publications.length === 0) {
  check(
    "Publikasi nyata",
    false,
    "belum ada YoutubePublication. Perlu video yang benar-benar terbit."
  );
} else {
  for (const pub of publications) {
    check(
      `Publikasi ${pub.youtubeVideoId ?? "(tanpa video id)"}`,
      Boolean(pub.youtubeVideoId) && pub.status === "published",
      `id=${pub.id}, status=${pub.status}, privacy=${pub.privacyStatus}, ` +
        `publishedAt=${fmt(pub.publishedAt)}, title="${pub.title}"`
    );
  }
}

if (publications.length > 0) {
  const snapshots = await db.youtubeVideoPerformanceSnapshot.findMany({
    where: {
      videoId: { in: publications.map((p) => p.youtubeVideoId).filter(Boolean) as string[] },
    },
    orderBy: { capturedOn: "desc" },
    take: 10,
    select: {
      videoId: true,
      capturedOn: true,
      views: true,
      impressions: true,
      impressionsCtr: true,
      averageViewPercentage: true,
      estimatedMinutesWatched: true,
      estimatedRevenue: true,
    },
  });
  if (snapshots.length === 0) {
    check(
      "Snapshot performa nyata",
      false,
      "belum ada YoutubeVideoPerformanceSnapshot untuk publikasi ini. Jalankan sinkronisasi analitik."
    );
  } else {
    for (const snap of snapshots) {
      check(
        `Snapshot ${snap.videoId}`,
        true,
        `capturedOn=${fmt(snap.capturedOn)}, views=${snap.views?.toString() ?? "unknown"}, ` +
          `impressions=${snap.impressions ?? "unknown"}, ctr=${snap.impressionsCtr ?? "unknown"}, ` +
          `avgView%=${snap.averageViewPercentage ?? "unknown"}, ` +
          `minutes=${snap.estimatedMinutesWatched ?? "unknown"}, revenue=${snap.estimatedRevenue ?? "unknown"}`
      );
    }
  }
}

const insights = await db.youtubeFeedbackInsight.findMany({
  where: connection ? { userId: connection.userId } : undefined,
  orderBy: { createdAt: "desc" },
  take: 20,
  select: {
    id: true,
    publicationId: true,
    youtubeVideoId: true,
    evaluationStatus: true,
    evaluatedAt: true,
    createdAt: true,
    payload: true,
  },
});

function surfacesOf(payload: unknown): string {
  const insights = (payload as { insights?: { surface?: string }[] } | null)?.insights;
  if (!Array.isArray(insights) || insights.length === 0) return "tanpa surface";
  return insights.map((item) => item.surface ?? "?").join(", ");
}

if (insights.length === 0) {
  check(
    "Insight feedback",
    false,
    "belum ada YoutubeFeedbackInsight. Jalankan POST /api/youtube/feedback/ untuk publikasi nyata."
  );
} else {
  const evaluated = insights.filter((i) => i.evaluationStatus !== "pending");
  for (const insight of insights) {
    check(
      `Insight ${insight.youtubeVideoId}`,
      true,
      `id=${insight.id}, publication=${insight.publicationId}, ` +
        `surfaces=[${surfacesOf(insight.payload)}], ` +
        `evaluation=${insight.evaluationStatus}, evaluatedAt=${fmt(insight.evaluatedAt)}, ` +
        `createdAt=${fmt(insight.createdAt)}`
    );
  }
  check(
    "Evaluasi owner",
    evaluated.length > 0,
    evaluated.length > 0
      ? `${evaluated.length} insight sudah dievaluasi pemilik.`
      : "semua insight masih pending; pemilik harus PATCH status evaluated/rejected."
  );
}

const ok = checks.every((c) => c.ok);
console.log(`\nVERDICT: ${ok ? "BUKTI LENGKAP" : "BELUM LENGKAP"}`);
if (!ok) {
  console.log(
    "PHASE 7 tetap tidak ditutup. Item MISS di atas harus dipenuhi dengan data produksi nyata, " +
      "bukan fixture. Konfirmasi video tayang di YouTube Studio sebelum menandai selesai."
  );
}

await db.$disconnect();
process.exit(ok ? 0 : 1);
