import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { sameOriginGuard } from "@/lib/security/http";

const KINDS = ["affiliate", "product", "sponsorship", "membership"] as const;
const STATUSES = ["recorded", "pending", "paid", "cancelled"] as const;

const createSchema = z
  .object({
    kind: z.enum(KINDS),
    name: z.string().min(1).max(200),
    status: z.enum(STATUSES).default("recorded"),
    amount: z.number().finite().min(0).max(1_000_000_000_000).nullable().optional(),
    currencyCode: z
      .string()
      .length(3)
      .regex(/^[A-Z]{3}$/)
      .default("IDR"),
    occurredAt: z.string().datetime(),
    evidenceUrl: z
      .string()
      .url()
      .refine((value) => value.startsWith("https://"), "HTTPS only")
      .nullable()
      .optional(),
    consentReference: z.string().min(1).max(200).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    channelId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const Route = createFileRoute("/api/youtube/revenue-streams/")({
  server: {
    handlers: {
      GET: async () => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const streams = await db.youtubeRevenueStream.findMany({
          where: { userId: session.user.id },
          orderBy: { occurredAt: "desc" },
          take: 50,
          select: {
            id: true,
            kind: true,
            name: true,
            status: true,
            amount: true,
            currencyCode: true,
            occurredAt: true,
            evidenceUrl: true,
            consentReference: true,
            source: true,
            notes: true,
            channel: { select: { title: true } },
          },
        });
        return Response.json({ streams }, { headers: { "Cache-Control": "private, no-store" } });
      },

      POST: async ({ request }: { request: Request }) => {
        const session = await getApiSession();
        if (!session) return Response.json({ error: "Masuk terlebih dahulu." }, { status: 401 });

        const guard = sameOriginGuard(request);
        if (guard) return guard;
        if (!rateLimit(`revenue-streams:create:${session.user.id}`, 12, 60_000)) {
          return Response.json(
            { error: "Terlalu banyak permintaan. Coba lagi nanti." },
            { status: 429 }
          );
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
        }
        const parsed = createSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            {
              error: "Permintaan tidak valid.",
              issues: parsed.error.flatten(),
            },
            { status: 400 }
          );
        }

        const input = parsed.data;
        if (input.channelId) {
          const owned = await db.youtubeChannel.findFirst({
            where: { id: input.channelId, userId: session.user.id },
            select: { id: true },
          });
          if (!owned) {
            return Response.json(
              { error: "Channel tidak ditemukan atau bukan milik akun ini." },
              { status: 404 }
            );
          }
        }

        const created = await db.youtubeRevenueStream.create({
          data: {
            userId: session.user.id,
            channelId: input.channelId ?? null,
            kind: input.kind,
            name: input.name,
            status: input.status,
            amount: input.amount ?? null,
            currencyCode: input.currencyCode,
            occurredAt: new Date(input.occurredAt),
            evidenceUrl: input.evidenceUrl ?? null,
            consentReference: input.consentReference ?? null,
            notes: input.notes ?? null,
          },
          select: {
            id: true,
            kind: true,
            name: true,
            status: true,
            amount: true,
            currencyCode: true,
            occurredAt: true,
            evidenceUrl: true,
            consentReference: true,
            source: true,
            notes: true,
          },
        });

        return Response.json(
          { stream: created },
          { headers: { "Cache-Control": "private, no-store" } }
        );
      },
    },
  },
});
