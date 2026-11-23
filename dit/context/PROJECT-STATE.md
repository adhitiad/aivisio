# AIVISO Project State

**Master roadmap:** PHASE 0–PHASE 8  
**Last documented YouTube Publishing milestone:** P3.9  
**Repository:** `adhitiad/aivisio`  
**Working branch:** `main` (HEAD `a645981` saat finalisasi MST-01; pekerjaan terbaru belum di-commit)  
**Baseline historis:** `08655899178ab98995f3ab86ba4545f89fc6b056`  
**PR #5 merge commit:** `e0bae09e08f3e2e7e0ac00b07060f25fa64aedc6`  
**PR #5 validation CI:** [GitHub Actions #44716846919](https://github.com/adhitiad/aivisio/actions/runs/44716846919) — success  
**PR #5 review/security checks:** Kilo Code Review and GitGuardian — success at the time of verification.

> Snapshot dokumentasi, bukan asumsi HEAD permanen. Selalu fetch branch dan cek HEAD/CI terbaru sebelum bekerja.

## Roadmap identity

AIVISO mempunyai master product phases PHASE 0–PHASE 8. Prioritas fitur P0/P1/P2 adalah priority classification, bukan nomor phase.

YouTube Publishing Reliability & Operations adalah workstream teknis lintas fase. Label historis P3.1–P3.9 pada workstream ini bukan Master PHASE 3. Lihat:

- `dit/workflows/AIVISO-MASTER-ROADMAP.md`
- `dit/context/ROADMAP-NUMBERING.md`
- `dit/workflows/YOUTUBE-PUBLISHING-ROADMAP.md`

## Master phase status snapshot

- **Master PHASE 0:** audit lokal selesai 2026-11-21 (`docs/AUDIT-P0-P1.md`): storage/Redis abstraction, PostgreSQL sebagai system of record, dependency map. Runtime bucket/backup/rollback produksi belum diverifikasi.
- **Master PHASE 1:** acceptance lokal selesai 2026-11-21 (`docs/AUDIT-P0-P1.md`, E2E `e2e/api/security.spec.ts`): adminGate server-side, ownership scoping, Zod + rate limit, enkripsi token/secret, OAuth-only. Verifikasi runtime produksi belum.
- **Master PHASE 2:** OAuth YouTube, private Analytics, dan public market data terdokumentasi. Audit 2026-11-21 menutup gap retry/backoff, video sync (`YoutubeOwnedVideo`), provenance metrik harian, env example, dan otomatisasi test. Runtime dengan kredensial Google nyata di staging/produksi belum diverifikasi.
- **Master PHASE 3:** implementasi lokal selesai 2026-11-21 — Opportunity Score v1 explainable + klasifikasi deterministik (breakout/high-demand/low-competition/high-competition/content-gap/evergreen/seasonal) + badge UI; test scoring (10 tes). Runtime Google API (kuota/key) masih tertunda.
- **Master PHASE 4:** actual revenue/RPM, scenario baseline, dan manual revenue streams (affiliate/product/sponsorship/membership dengan bukti+consent) terimplementasi secara lokal; monetari null tidak dipaksa 0. Continuous forecasting dan runtime proof produksi masih tertunda.
- **Master PHASE 5:** ✅ **runtime proof nyata 2026-11-23** — `runVideoPipeline()` → `status: done`, video final 6.907.735 byte (90 dtk) terverifikasi di Neon Object Storage (`headObject` size+sha256), 11 `MediaAsset` (1 final_video + 9 thumbnail + 1 SRT), chat NVIDIA nyata, TTS Cartesia/Camb/Inworld/Chatterbox (fallback), FFmpeg drawtext Windows + mux SRT lolos. Asset ingestion bukti hak (upload + Field UI + E2E 6/6) dan fact-check LLM (`verifyClaimsWithLlm`) aktif. Gate: Vitest 153/153, E2E rights 6/6 + providers 4/4, typecheck/lint/build/i18n 880/880 exit 0. `qualityStatus: needs_review` wajar (visual fallback/image-gen sedang diisi; research diaktifkan ulang).
- **Master PHASE 6:** implementasi lokal M6 v2 + quality gate: 7 pemeriksaan deterministik + 7 dimensi **vision via OpenRouter** (`visionComplete()`, config terpusat di `src/lib/video/config.ts`), skor gabungan dipersisten di `ThumbnailVariant`. `generateImage()` provider-agnostic + Neon storage + mode single/three_concepts + export JSON + UI tab thumbnails. Vitest 146/146, E2E 44/44 hijau. OpenRouter aktif untuk image-gen; teks/vision memakai override model VL gratis (`model-config.ts`) — terbukti live `chatComplete` dan `analyzeThumbnailVision` berhasil. Runtime proof 2026-11-21: storage **PASS** (bucket aktual `coba`, `NEON_STORAGE_BUCKET` diperbaiki); yang masih blocked: hanya provider `zai-bawaan` aktif (tidak dipakai) → acceptance 3 konsep menunggu provider image-gen non-Z.AI + OpenRouter aktif. A/B telemetry belum ada.
- **Master PHASE 7:** ✅ **DITUTUP 2026-11-23** dengan bukti end-to-end produksi. Harness `scripts/verify-phase7-runtime.ts` → `BUKTI LENGKAP`: Google OAuth connected (`uewfau@gmail.com`, scope analytics+upload+monetary), channel `UCsCbEXNRCm18UvwhBiiUkfA` "Admiral topik" + 46 video milik user + 261 baris analytics harian tersinkron, publikasi nyata `01a206d2-c11f-75bb-b3c3-7c4610ff5400` video `HQ7vpC8aSsM` (tayang 2026-06-10, public, views=21, avgView%=88.31), insight `01a206d3-5072-775d-8e0e-761ae8cb5a6a` 6 surface berstatus **evaluated** 2026-11-23T05:14:01Z. Gate: format/typecheck/lint, Vitest, E2E 54/54, build — exit 0. Bug runtime diperbaiki: `videos.list?mine=true` (400 Google) → uploads playlist; pagination Analytics `startIndex=201` (500 Google) → segmen ≤180 hari.
- **Master PHASE 8:** CI, worker, tests, structured logging/observability memiliki fondasi; quality engineering adalah gate berkelanjutan.

Status ini harus diperbarui saat ada evidence baru; jangan menandai fase done hanya berdasarkan roadmap atau UI.

## YouTube Publishing workstream status

- Publishing P3.1–P3.4: selesai menurut riwayat implementasi/CI.
- Publishing P3.5: live publishing runbook tersedia; live upload dan YouTube Studio verification belum dibuktikan.
- Publishing P3.6: observability/production readiness diimplementasikan dan CI lulus; production runtime belum diverifikasi.
- Publishing P3.7: operations dashboard/state-derived alerts diimplementasikan dan CI lulus; production runtime belum diverifikasi.
- Publishing P3.8: execution history dan persistent alerts diimplementasikan; notifikasi bersejarah in-app dimatikan sejak `DEC-02` (webhook saja). CI lokal lulus; production schema rollout dan end-to-end webhook delivery belum diverifikasi.
- Publishing P3.9: implemented locally (proposal → implementation). Alert escalation, external webhook delivery, and guarded recovery implemented with DEC-01 locked decisions: generic HTTPS, owner-only webhook config, dry-run-only recovery (non-dry-run mutations require approval), 60-day retention. `DEC-02` (2026-11-21) menggantikan poin 3: **webhook saja**, in-app dimatikan. `PUB-02` selesai 2026-11-21: runbook + dashboard delivery/escalation read-only.
  - **Bukti lokal (2026-11-20):** schema Prisma berhasil di-`push` ke DB development `aiviso` (`localhost:5432`); Vitest **77/77 passed** (termasuk controlled-receiver webhook integration tests); `typecheck`, `lint`, `build`, dan Playwright E2E exit code 0. CI workflow dikonfigurasi untuk Postgres service + schema push + test/e2e (bukti CI remote pending push). Route parameter `recovery/$actionId` dan `recovery/kill-switch` terdaftar di `routeTree.gen.ts`.
  - **Bukti lokal (2026-11-21, PUB-02 + DEC-02):** Vitest **83/83**, Playwright **13/13** (7 tes dashboard publishing), `typecheck`/`lint`/`build` exit 0. Runbook `docs/RUNBOOK-YOUTUBE-PUBLISHING.md`; API alert baru owner-scoped; alert activation meng-enqueue webhook, bukan `Notification`. Perbaikan routing dashboard (`<Outlet />` + index route) dan breadcrumb tanpa nested `<li>`. E2E port 3100 agar tidak bentrok dengan tooling lokal.
  - **Belum diverifikasi:** production deploy/migration, staging E2E dengan webhook receiver terkontrol, real notification/webhook delivery, external uptime monitor, dan live YouTube upload.

## P3.8 code-level additions

- `YoutubeWorkerRun`: durable scheduler run lifecycle.
- `YoutubePublishingAlert`: per-user persistent alert state dengan fingerprint dan active/resolved status.
- `Notification.dedupeKey`: unique dedupe key untuk notifikasi.
- `src/lib/youtube/publishing-alerts.ts`: sinkronisasi alert dan webhook event (`DEC-02`), tanpa in-app notification.
- Scheduler POST dan protected scheduler GET memicu alert synchronization.
- Operations API mengembalikan history dan alert aktif.
- Publishing dashboard menampilkan riwayat eksekusi dan alert timestamps.

Verifikasi ulang schema, route, dan response contract sebelum mengubahnya.

## Operational caveats

- Sesuai `DEC-02`, kanal notifikasi Publishing adalah **webhook event saja**; in-app/email/SMS/push tidak aktif.
- External uptime monitor: artefak workflow sudah ada (`.github/workflows/youtube-publishing-monitor.yml`, cron 10 menit), tetapi secret/var GitHub dan bukti cron produksi belum tersedia — tetap `not verified`.
- Run yang prosesnya mati sebelum update terminal dapat tertinggal `running`.
- Heartbeat hanya bukti scheduler invocation, bukan bukti upload sukses.
- Stale upload lease bukan bukti bahwa YouTube gagal membuat video.
- Schema Prisma sudah diterapkan pada **database development lokal**, tetapi production deploy/migration, real notification/webhook delivery, dan live YouTube upload belum diverifikasi dari bukti yang tersedia.
- Jangan meminta atau menaruh OAuth/refresh token, client secret, cron secret, cookie, atau credential di chat/commit.

## Repository rules

- Sumber aturan utama: `docs/RULES.md`.
- Branch kerja aktual: `main` (HEAD `a645981`); dokumen lama menyebut `adhitiad_gpt` sebagai referensi historis. Jangan commit/push tanpa instruksi eksplisit.
- Commit dan push hanya setelah perintah eksplisit pemilik.
- Jangan menghapus/memindahkan file, folder, skill, scaffold, atau generated code tanpa persetujuan.
- Pertahankan direktori `skills/` yang sudah ada. Jangan membuat `skils/` sebagai duplikat typo.
- UI harus bilingual Indonesia/Inggris dan mendukung light/dark theme.
- Semua model Prisma baru wajib `createdAt` dan `updatedAt`; tambahkan indexes yang relevan.

## Next step

- **Saat ini: `T06`/`MST-01` — finalisasi status Master PHASE 0–8 berdasarkan bukti lokal/CI.** Tidak ada phase yang ditandai "done produksi" hanya karena roadmap/UI/CI hijau.
- Ikuti master phase yang ditugaskan dalam [Master Roadmap](../workflows/AIVISO-MASTER-ROADMAP.md).
- Untuk YouTube Publishing workstream, P3.9 sudah implemented secara lokal. `DEC-01` terkunci (2026-11-20), `DEC-02` (2026-11-21) menggantikan poin 3 menjadi webhook saja. `PUB-02` (runbook + dashboard delivery/escalation) selesai secara lokal 2026-11-21. Yang tersisa: staging E2E webhook & staging `db:push` (`PUB-01`), dan verifikasi produksi (`OPS-01`). Lihat `dit/tasks/TASK-REGISTRY.md`.
