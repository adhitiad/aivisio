import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/session";
import { sameOriginGuard } from "@/lib/security/http";
import { rateLimit } from "@/lib/rate-limit";
import { getObject, putBuffer } from "@/lib/storage/neon-object-storage";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("rights-evidence");
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf"]);

/** Unggah berkas bukti hak ke Object Storage; hanya pemilik berkas yang bisa membaca. */
export const Route = createFileRoute("/api/rights-evidence")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const denied = sameOriginGuard(request);
        if (denied) return denied;
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
        if (!rateLimit(`rights-upload:${session.user.id}`, 20, 60 * 60 * 1000))
          return Response.json({ error: "Batas unggah bukti tercapai." }, { status: 429 });

        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof File))
          return Response.json({ error: "Berkas tidak ditemukan." }, { status: 400 });
        if (!ALLOWED.has(file.type))
          return Response.json({ error: "Jenis berkas tidak didukung." }, { status: 400 });
        if (file.size < 1 || file.size > MAX_BYTES)
          return Response.json({ error: "Ukuran berkas harus 1 byte – 5 MB." }, { status: 400 });

        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1];
        const key = `media/users/${session.user.id}/rights-evidence/${crypto.randomUUID()}.${ext}`;
        try {
          const stored = await putBuffer(key, buffer, file.type);
          log.info({ userId: session.user.id, size: stored.size }, "bukti hak diunggah");
          return Response.json({
            objectKey: key,
            url: `/api/rights-evidence?key=${encodeURIComponent(key)}`,
            size: stored.size,
          });
        } catch (error) {
          log.error(
            { err: error instanceof Error ? error.message.slice(0, 200) : "unknown" },
            "unggah bukti gagal"
          );
          return Response.json({ error: "Gagal menyimpan berkas ke storage." }, { status: 502 });
        }
      },
      GET: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
        const key = new URL(request.url).searchParams.get("key") ?? "";
        if (!key.startsWith(`media/users/${session.user.id}/rights-evidence/`))
          return Response.json({ error: "Akses ditolak." }, { status: 403 });
        try {
          const object = await getObject(key);
          if (!object) return Response.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
          return new Response(object.body, {
            headers: {
              "Content-Type": object.headers.get("content-type") ?? "application/octet-stream",
              "Cache-Control": "private, no-store",
            },
          });
        } catch {
          return Response.json({ error: "Gagal membaca berkas." }, { status: 502 });
        }
      },
    },
  },
});
