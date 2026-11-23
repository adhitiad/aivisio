import { createFileRoute } from "@tanstack/react-router";
import { getApiSession } from "@/lib/session";
import { env } from "@/lib/env";
import { rateLimit, rateLimitRemainingMs } from "@/lib/rate-limit";
import { sameOriginGuard } from "@/lib/security/http";
import { createYoutubeAuthorizationUrl, YoutubeIntegrationError } from "@/lib/youtube/oauth";

/**
 * Logik koneksi YouTube: cek sesi + rate limit lalu redirect ke consent.
 * Dipanggil dari GET dan POST. Anchor (GET) dipakai UI supaya tidak bentrok
 * dengan CSP `form-action 'self'` (lihat youtube-analytics).
 */
async function handleConnect(request: Request): Promise<Response> {
  const session = await getApiSession();
  if (!session) {
    return Response.redirect(new URL("/login", env.SITE_URL ?? "http://localhost:3000"), 302);
  }

  const rateKey = "youtube-oauth-connect:" + session.user.id;
  if (!rateLimit(rateKey, 10, 60 * 60 * 1000)) {
    const remainingMs = rateLimitRemainingMs(rateKey);
    const retryAfterSec = remainingMs ? Math.ceil(remainingMs / 1000) : null;
    return Response.json(
      {
        error: "Batas percobaan koneksi YouTube tercapai. Coba lagi nanti.",
        retryAfterSec,
        hint: "Batas ini disimpan di memori server; restart bun run dev untuk meresetnya saat pengembangan.",
      },
      {
        status: 429,
        headers: retryAfterSec ? { "Retry-After": String(retryAfterSec) } : {},
      }
    );
  }

  try {
    const authorizationUrl = await createYoutubeAuthorizationUrl(session.user.id);
    return Response.redirect(authorizationUrl, 302);
  } catch (error) {
    if (error instanceof YoutubeIntegrationError) {
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return Response.json({ error: "Tidak dapat memulai koneksi YouTube." }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/youtube/oauth/connect")({
  server: {
    handlers: {
      GET: ({ request }) => handleConnect(request),
      POST: ({ request }) => {
        const originDenied = sameOriginGuard(request);
        if (originDenied) return originDenied;
        return handleConnect(request);
      },
    },
  },
});
