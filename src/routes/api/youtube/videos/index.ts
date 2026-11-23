import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { sameOriginGuard } from "@/lib/security/http";
import { syncOwnedVideosForUser, YoutubeIntegrationError } from "@/lib/youtube/oauth";

export const Route = createFileRoute("/api/youtube/videos/")({
  server: {
    handlers: {
      GET: async () => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const videos = await db.youtubeOwnedVideo.findMany({
          where: { userId: session.user.id },
          orderBy: { lastSyncedAt: "desc" },
          take: 50,
          select: {
            id: true,
            youtubeVideoId: true,
            title: true,
            thumbnailUrl: true,
            publishedAt: true,
            viewCount: true,
            likeCount: true,
            commentCount: true,
            durationSeconds: true,
            privacyStatus: true,
            source: true,
            lastSyncedAt: true,
            channel: { select: { title: true } },
          },
        });

        return Response.json({ videos }, { headers: { "Cache-Control": "private, no-store" } });
      },

      POST: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;

        if (!rateLimit(`youtube-videos:sync:${session.user.id}`, 6, 60_000)) {
          return Response.json(
            { error: "Terlalu banyak permintaan. Coba lagi nanti." },
            { status: 429 }
          );
        }

        try {
          const synced = await syncOwnedVideosForUser(session.user.id);
          return Response.json({ synced }, { headers: { "Cache-Control": "private, no-store" } });
        } catch (error) {
          if (error instanceof YoutubeIntegrationError) {
            return Response.json(
              { error: error.message, code: error.code },
              { status: error.status }
            );
          }
          return Response.json({ error: "Gagal menyinkronkan video YouTube." }, { status: 500 });
        }
      },
    },
  },
});
