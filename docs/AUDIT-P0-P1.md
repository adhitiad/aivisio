# Audit — Master PHASE 0 & PHASE 1 (lokal, 2026-11-21)

**Status:** audit dokumenter berdasarkan kode/gate lokal. **Bukan** sertifikasi produksi. Item yang membutuhkan bucket nyata, kredensial Upstash/Redis Cloud, atau backup/rollback drill tetap `not verified` di `docs/OPS-01-PRODUCTION-VERIFICATION.md`.

## 1. Peta dependency & reusable module

| Area                        | Modul reusable                                                                                    | Dipakai oleh                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Database / system of record | `src/lib/db.ts` (Prisma 7 + `PrismaPg`)                                                           | semua route API, worker, lib                                                            |
| Auth & role                 | `src/lib/auth.ts`, `src/lib/session.ts`, `src/lib/authorization.ts`, `src/lib/admin-gate.ts`      | seluruh route privileged                                                                |
| HTTP security               | `src/lib/security/http.ts` (same-origin guard), `src/start.ts`, `vite.config.ts` (CSP/HSTS/dll.)  | mutation endpoints                                                                      |
| Storage                     | `src/lib/storage/neon-object-storage.ts`                                                          | pipeline video, route `api/video/file.ts`, `scripts/migrate-media-to-object-storage.ts` |
| Queue                       | `src/lib/redis/resp-client.ts`, `src/lib/redis/video-queue.ts`                                    | `scripts/video-worker.ts`, `api/video/index.ts`                                         |
| Tokens / secrets            | `src/lib/youtube/token-crypto.ts`, `src/lib/provider-secrets.ts`, `src/lib/logger.ts` (redaction) | OAuth YouTube, provider AI, webhook                                                     |
| YouTube                     | `src/lib/youtube/**` (publishing, market, analytics, recovery, webhook)                           | `src/routes/api/youtube/**`                                                             |
| Video                       | `src/lib/video/**` (config, prompts, research, media, pipeline, quality gate, TTS)                | `scripts/video-worker.ts`, `api/video/**`                                               |

Komponen dengan state lokal tidak dipakai lintas fitur: `src/lib/rate-limit.ts` (in-memory, lihat §5).

## 2. Security boundary & multitenancy boundary

- **Otorisasi:** `getApiSession()` untuk session; `adminGate()` → `requirePrincipal(['OWNER','ADMIN'])` mengambil role dari PostgreSQL, bukan dari browser (`src/lib/authorization.ts:46-65`). Tidak ada self-service mutasi role.
- **Ownership:** query tenant memakai `userId: session.user.id` di channel, video project, analytics, publishing, alert, asset, dan notifikasi. Dua pengecualian (`studio.ts` review footage, `messages.ts`) hanya dapat diakses OWNER/ADMIN.
- **Transport:** `sameOriginGuard()` pada endpoint mutasi; `Authorization: Bearer <cron secret>` + `timingSafeEqual` untuk scheduler.
- **Rahasia:** AES-256-GCM untuk token YouTube (`token-crypto.ts`) dan API key provider (`provider-secrets.ts`); webhook secret terenkripsi; logger meredaksi field sensitif. Tidak ada secret di `src/**` maupun workflow (hanya literal CI-only di `ci.yml`).
- **Tidak ada password auth:** `auth.ts` hanya `socialProviders` Google/Facebook; `emailAndPassword` tidak diaktifkan.

## 3. Audit API routes & model

- ~46 file route di `src/routes/api/**`; seluruh mutation privileged diawali session/adminGate; mayoritas memakai Zod `safeParse` dan `rateLimit()`.
- Field body/query diverifikasi dengan `z.object(...).strict()` pada endpoint baru (publishing alerts, revenue streams, footage link, dll.).
- Model Prisma dengan `userId`/ownership: `User:16`, `Generation`, `VideoProject:120`, `VideoJob:592`, `MediaAsset:668`, `FootageAsset:609`, `YoutubeChannel:165`, `YoutubePublication:803`, `YoutubePublishingAlert:926`, `YoutubeWebhookEndpoint`, `YoutubeRecoveryAction`, `YoutubeRevenueStream`.
- Worker & pipeline: `scripts/video-worker.ts` (claim atomik + heartbeat + backoff), `src/lib/video/pipeline.ts` (quality gate sebelum `done`).

## 4. Storage & queue (verifikasi lokal)

- Neon adapter: HTTPS wajib, endpoint tanpa credentials/query, validasi bucket & object key, SigV4 manual, verifikasi `size` + `sha256` via `headObject` sebelum `MediaAsset` ditulis.
- Migration script `scripts/migrate-media-to-object-storage.ts`: mode dry-run default, `--apply` untuk eksekusi, idempoten, tidak menghapus file lokal. **Belum dieksekusi pada bucket nyata.**
- Redis: `local|upstash|redis-cloud` via `redisConnectionUrl()`; hanya `redis://`/`rediss://`. PostgreSQL tetap system of record; worker fallback ke klaim `VideoJob` bila Redis gagal.
- Test baru: `test/lib/foundation.test.ts` (5 tes) mencakup config guard storage, matrix 3 provider Redis, penolakan URL invalid, rate limit, dan proxy IP.

## 5. Rekomendasi / unfinished behavior (bukan defect)

| Temuan                                                                     | Dampak                                     | Status                                                                                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Rate limiter in-memory (`src/lib/rate-limit.ts`)                           | Tidak aman untuk multi-instance/serverless | Perlu store terpusat (Redis/KV) sebelum deploy multi-instance.                                                           |
| `sameOriginGuard` belum dipakai di `history.ts` DELETE & `settings.ts` PUT | Inkonsistensi guard                        | ✅ Diperbaiki 2026-11-21; E2E `e2e/api/security.spec.ts` (4 tes) menguji 403 cross-origin + admin gate + isolasi tenant. |
| Endpoint password bawaan BetterAuth masih masuk rate-limit config          | Bukan bukti aktif                          | `emailAndPassword` tidak diaktifkan; verifikasi runtime tetap diperlukan.                                                |
| `console.error` mentah di beberapa route                                   | Tidak mengandung secret berdasarkan audit  | Dipertimbangkan untuk migrasi ke `logger`.                                                                               |

## 6. Gate & bukti lokal

- `bun run typecheck`, `bun run lint`, `bun run build` — exit 0.
- `bun run test` — **116/116** (29 file; +5 tes foundation).
- `bun run test:e2e` — **39/39** (8 spec; +4 tes security/ownership).
- Bukti produksi: **tidak ada**. Bucket/backup/rollback drill, Redis Upstash/Redis Cloud, CI remote, deploy, dan live OAuth tetap `not verified`.

## 7. Sign-off

Audit lokal PHASE 0/1 dinyatakan **selesai secara dokumenter** pada 2026-11-21 dengan batasan di atas. Tidak ada klaim produksi. Sign-off produksi menunggu owner + bukti operasional.
