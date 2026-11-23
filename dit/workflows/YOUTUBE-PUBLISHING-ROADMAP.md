# AIVISO — YouTube Publishing Reliability & Operations Workstream

> **Penjelasan penomoran:** dokumen ini memakai label historis submilestone YouTube Publishing `P3.1–P3.9`. Label tersebut adalah namespace workstream teknis dan **bukan** Master PHASE 3 AIVISO. Master PHASE 3 adalah Market & Opportunity Engine. Master roadmap berada di [AIVISO-MASTER-ROADMAP.md](./AIVISO-MASTER-ROADMAP.md).

**Status terakhir terdokumentasi: YouTube Publishing P3.9 (implemented secara lokal; `PUB-02` dan `DEC-02` selesai 2026-11-21).** Branch aktual: `main`. `DEC-01` terkunci (2026-11-20), `DEC-02` menggantikan poin 3 menjadi webhook saja. Runbook dan dashboard delivery/escalation tersedia secara lokal. Verifikasi produksi dan item P3.9.5 staging masih tertunda. Lihat `dit/tasks/TASK-REGISTRY.md`.

## Scope workstream

Workstream ini mengelola reliabilitas alur publikasi YouTube: upload foundation, resumable upload, scheduler, preflight, observability, operations dashboard, worker history, persistent alerts, notification delivery, escalation, external webhook, dan guarded recovery.

Workstream melintasi master PHASE 2 (YouTube integration), PHASE 5 (production), dan PHASE 8 (engineering quality). Ia bukan pengganti atau batas akhir roadmap produk.

## YouTube Publishing submilestones (legacy IDs)

| Milestone       | Fokus                                                                                  | Status                                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publishing P3.1 | Publishing foundation, API, OAuth upload scope, worker/scheduler foundation            | Selesai menurut riwayat proyek                                                                                                                                          |
| Publishing P3.2 | Resumable upload reliability, retry/recovery, session reconciliation, dashboard        | Selesai menurut riwayat proyek                                                                                                                                          |
| Publishing P3.3 | Scheduled worker workflow, retry configuration, CI/test integration                    | Selesai menurut riwayat proyek                                                                                                                                          |
| Publishing P3.4 | YouTube preflight dan scheduled publishing safeguards                                  | Selesai menurut riwayat proyek                                                                                                                                          |
| Publishing P3.5 | Production live publishing runbook                                                     | Runbook selesai; live upload belum diverifikasi                                                                                                                         |
| Publishing P3.6 | Observability dan production readiness                                                 | Implementasi/CI selesai; production runtime belum diverifikasi                                                                                                          |
| Publishing P3.7 | Operational dashboard dan state-derived alert visibility                               | Implementasi/CI selesai; production runtime belum diverifikasi                                                                                                          |
| Publishing P3.8 | Durable worker execution history, persistent alert lifecycle, webhook event (`DEC-02`) | Implementasi/CI selesai; schema deployment dan production delivery belum diverifikasi                                                                                   |
| Publishing P3.9 | Alert escalation, external webhook integration, recovery automation                    | **Implemented secara lokal** — schema dev ter-apply, gate hijau (snapshot awal 77/77; terbaru lihat `TASK-REGISTRY.md`), CI DB-config siap; produksi belum diverifikasi |

## Milestone exit criteria

Sebuah milestone hanya boleh berstatus selesai jika:

1. Scope dan acceptance criteria terpenuhi.
2. Implementasi sudah berada pada branch yang ditetapkan.
3. Typecheck, lint, tests, Prisma generation (jika relevan), dan production build lulus.
4. Tidak ada regression blocker yang diketahui.
5. Dokumentasi dan handoff diperbarui.
6. Production-only claims dipisahkan dari hasil CI/staging.

## Publishing P3.8 delivered scope

- Durable scheduler run records melalui `YoutubeWorkerRun`.
- Persistent alert lifecycle melalui `YoutubePublishingAlert`.
- Idempotency key pada webhook event (historis P3.8 memakai dedupe key in-app, sejak `DEC-02` tidak aktif).
- Operations API mengembalikan history terbaru dan active alerts.
- Dashboard menampilkan execution history dan alert timestamps.
- Scheduler POST dan protected health GET melakukan alert synchronization.

## Publishing P3.8 limitations

- Notifikasi in-app dinonaktifkan sejak `DEC-02`; kanal aktif adalah webhook event milik owner. Email/SMS/push tidak tersedia.
- External monitor sudah tersedia sebagai workflow (`.github/workflows/youtube-publishing-monitor.yml`), tetapi aktivasi produksi + secret/var GitHub masih butuh owner.
- Run yang prosesnya mati sebelum finalisasi dapat tertinggal dalam status `running`; P3.9.1 sudah menyediakan reconciliation, tetapi bukti produksinya belum ada.
- Database schema deployment dan end-to-end notification delivery pada production belum diverifikasi.
- CI success tidak membuktikan deployment atau integrasi YouTube live.

## Publishing P3.9 delivered scope (lokal)

Task rinci: [P3.9 Next Task](../tasks/P3.9-NEXT.md). Dokumen teknis: [YOUTUBE-PUBLISHING-P3.9.md](../../docs/YOUTUBE-PUBLISHING-P3.9.md).

1. Stale-running execution detection dan reconciliation policy (P3.9.1).
2. Alert acknowledgement/snooze/escalation lifecycle dan severity policy (P3.9.2).
3. External webhook delivery dengan signing, timeout, retry/backoff, idempotency, dan delivery ledger (P3.9.3).
4. Recovery automation terbatas dengan guardrails, dry-run, audit log, dan kill switch (P3.9.4).
5. Retention cleanup 60 hari (DEC-01 terkunci) dan integrasi scheduler (P3.9.5 sebagian).

Bukti lokal: schema dev ter-apply, gate hijau (Vitest terbaru 111/111, Playwright 35/35 — lihat `TASK-REGISTRY.md` Evidence Log), typecheck/lint/build exit code 0, CI workflow dikonfigurasi untuk Postgres + tests (remote pending push).

## Publishing P3.9 outstanding

- P3.9.5: runbook incident/replay/endpoint disable/secret rotation/rollback serta dashboard delivery status dan escalation history — ✅ selesai lokal (`docs/RUNBOOK-YOUTUBE-PUBLISHING.md`, `e2e/dashboard/publishing.spec.ts`); verifikasi staging/produksi masih tertunda.
- Staging E2E dengan webhook receiver terkontrol (duplicate delivery, provider outage, secret rotation, cross-user isolation).
- Verifikasi produksi: deploy, migrasi, notification/webhook delivery, external uptime monitor, live YouTube upload.
- `DEC-01`: **terkunci 2026-11-20** (Generic HTTPS, owner-only, in-app + webhook event, dry-run default + mutasi wajib approval, retention 60 hari).
- `DEC-02`: **terkunci 2026-11-21** — menggantikan poin 3 `DEC-01`: **webhook event saja**, in-app dimatikan, tanpa push lokal/browser/email/SMS.

Jangan mengaktifkan recovery otomatis yang dapat mengulang upload YouTube tanpa reconciliation dan approval guard.
