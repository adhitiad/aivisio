# Engineering Tasks

Folder ini berisi task implementasi yang ditugaskan, diusulkan, atau sedang berjalan. Task harus terhubung ke [AIVISO Master Roadmap](../workflows/AIVISO-MASTER-ROADMAP.md) dan menyebutkan master phase serta workstream terkait.

> **Registry terpusat:** [TASK-REGISTRY.md](./TASK-REGISTRY.md) — daftar seluruh task Master PHASE 0–8, priority backlog, dan workstream Publishing beserta checklist verifikasi dan evidence log.

## Identitas dan status task

Setiap task harus menyatakan:

- status: proposed / ready / in_progress / blocked / done;
- master phase (PHASE 0–PHASE 8);
- workstream/namespace bila task lintas fase;
- tujuan dan non-goals;
- dependency;
- file/komponen yang perlu dianalisis;
- acceptance criteria yang dapat diuji;
- security, data, dan operational risks;
- test plan dan rollout/rollback plan.

## Penomoran

- Master PHASE 0–PHASE 8 adalah fase tingkat produk.
- Priority P0/P1/P2 adalah kelas prioritas fitur.
- Task YouTube Publishing lama dengan ID P3.1–P3.9 wajib disebut **YouTube Publishing P3.x**, bukan Master PHASE 3.
- Task baru harus memakai nama/ID yang menyebutkan workstream agar tidak ambigu.

## Status task (bukan usulan)

Selesai secara lokal dengan bukti di `TASK-REGISTRY.md` (Vitest 121/121, E2E 39/39, gate hijau):

- **M0** — audit & sign-off lokal (`docs/AUDIT-P0-P1.md`), storage/Redis/PostgreSQL foundation, test foundation.
- **M1** — acceptance lokal: adminGate server-side, ownership scoping, Zod + rate limit, enkripsi secret, OAuth-only, E2E security.
- **M3** — Market & Opportunity Engine: Opportunity Score v1 explainable + klasifikasi deterministik (breakout/high-demand/low-competition/high-competition/content-gap/evergreen/seasonal) + badge UI + i18n.
- **T06/MST-01** — finalisasi status Master PHASE 0–8 selesai (dokumenter).
- **YouTube Publishing P3.9** — implemented locally; `DEC-01` (2026-11-20) + `DEC-02` (2026-11-21, webhook saja); `PUB-02` selesai lokal.
- **M2** — retry/backoff, video sync (`YoutubeOwnedVideo`), provenance, env example, test + E2E.
- **M4** — integritas monetari, rekomendasi i18n, manual revenue streams; continuous forecasting masih tertunda.
- **M5** — metadata hak, quality gate, validasi klaim, SRT, UI penautan aset, TTS Cartesia/Camb AI; fact-checking penuh & runtime proof tertunda.
- **OPS-01** — artefak monitor & template bukti produksi siap; aktivasi produksi `not verified`.

Masih terbuka (butuh owner/akses nyata): staging `db:push` + staging-network E2E (`PUB-01`), aktivasi monitor & verifikasi produksi (`OPS-01`), continuous forecasting (`M4`), runtime proof AI/Storage (`M5`), dan finalisasi T06.

Task proposal bukan izin untuk mulai coding. Jangan memulai task berikutnya secara otomatis.
