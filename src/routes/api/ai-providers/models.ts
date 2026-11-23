import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/lib/db";
import { adminGate } from "@/lib/admin-gate";
import { assertSafeProviderBaseUrl } from "@/lib/provider-security";
import { decryptProviderApiKey } from "@/lib/provider-secrets";
import { moduleLogger } from "@/lib/logger";

const log = moduleLogger("ai-provider-models");

/** Ambil daftar model langsung dari provider (GET {baseUrl}/models). */
export const Route = createFileRoute("/api/ai-providers/models")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const denied = await adminGate();
        if (denied) return denied;
        const url = new URL(request.url);
        const key = url.searchParams.get("key") ?? "";
        if (!key) return Response.json({ error: "key wajib diisi." }, { status: 400 });

        const row = await db.aiProvider.findUnique({ where: { key } });
        if (!row || !row.enabled || !row.baseUrl) {
          return Response.json({ models: [], error: "Provider belum dikonfigurasi." });
        }

        try {
          const base = await assertSafeProviderBaseUrl(row.baseUrl, row.key);
          const headers: Record<string, string> = { Accept: "application/json" };
          if (row.apiKey) headers.Authorization = `Bearer ${decryptProviderApiKey(row.apiKey)}`;
          const res = await fetch(`${base.replace(/\/+$/, "")}/models`, {
            headers,
            redirect: "error",
            signal: AbortSignal.timeout(15_000),
            cache: "no-store",
          });
          if (!res.ok) {
            const body = (await res.text().catch(() => "")).slice(0, 200);
            return Response.json({ models: [], error: `HTTP ${res.status}: ${body}` });
          }
          const data = (await res.json()) as {
            data?: Array<{ id?: string }>;
            models?: Array<{ id?: string; name?: string }>;
          };
          const ids = (data.data ?? data.models ?? [])
            .map((m) => m.id ?? (m as { name?: string }).name ?? "")
            .filter((id) => typeof id === "string" && id.length > 0);
          return Response.json({ models: [...new Set(ids)].slice(0, 200) });
        } catch (err) {
          const msg = err instanceof Error ? err.message.slice(0, 200) : String(err);
          log.error({ key, err: msg }, "gagal memuat model provider");
          return Response.json({ models: [], error: msg });
        }
      },
    },
  },
});
