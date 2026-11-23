# OPS-01 — Production Verification Template

**Status:** artefak dari repo siap; **belum ada bukti produksi**. Jangan tandai item selesai hanya karena konfigurasi ini ada.

## 1. Apa yang bisa dibuktikan dari repo

- Gate lokal/CI: `typecheck`, `lint`, `bun run test`, `bun run test:e2e`, `build` (lihat evidence log `dit/tasks/TASK-REGISTRY.md`).
- Artefak monitor: `.github/workflows/youtube-publishing-monitor.yml` + kontrak di `docs/RUNBOOK-YOUTUBE-PUBLISHING.md` §12.
- E2E kontrak: `e2e/api/publishing-scheduler.spec.ts` (401 tanpa/secret pendek, payload observability, health).
- Kanal notifikasi publishing: webhook event saja (`DEC-02`), bukan in-app/email/SMS/push.

## 2. Apa yang TIDAK bisa dibuktikan dari repo

Semua item berikut butuh akses produksi/kredensial owner dan tetap **not verified** sampai diisi:

| Item                                   | Bukti yang dibutuhkan                                                    | Status       |
| -------------------------------------- | ------------------------------------------------------------------------ | ------------ |
| P3.5 live upload                       | Publication ID + YouTube video ID, timestamp, screenshot YouTube Studio  | not verified |
| P3.6/P3.7 runtime produksi             | Deploy URL, CI run URL, commit SHA, health/monitor response              | not verified |
| P3.8 schema rollout                    | Migration/deploy log, timestamp, rollback plan                           | not verified |
| Real webhook delivery                  | Delivery ID, event name, receiver response/log, timestamp (tanpa secret) | not verified |
| Monitor aktif                          | GitHub Actions run URL, cron fire timestamp, HTTP 200 dari GET scheduler | not verified |
| Deploy & migrasi                       | SHA, environment, operator, log deploy, hasil verifikasi                 | not verified |
| Staging db:push + staging E2E receiver | Backup/rollback approval, receiver jaringan nyata, hasil test            | not verified |

## 3. Prasyarat sebelum verifikasi

- Branch/worktree yang akan di-deploy sudah berisi perubahan kerja (saat ini belum di-commit/push).
- `vars.AIVISO_BASE_URL` dan `secrets.YOUTUBE_CRON_SECRET` diset di GitHub repository (nilai secret tidak pernah ditulis di chat/commit/log).
- Workflow monitor berada di **default branch** agar scheduled event berjalan.
- Receiver webhook milik owner tersedia dan idempoten (`Idempotency-Key`).
- Channel YouTube terhubung dengan scope `youtube.upload` untuk uji live upload.

## 4. Checklist eksekusi (isi saat verifikasi dilakukan)

- [ ] Deploy produksi selesai: SHA `........`, environment `........`, operator `........`, timestamp `........`.
- [ ] `GET /api/health` → HTTP `....`, body `status: ....`, waktu `........`.
- [ ] `GET /api/youtube/publish/scheduler` dengan Bearer secret → HTTP `....`, `status: ....`, `observedAt: ........`.
- [ ] Monitor cron terbukti firing: run URL `........`, waktu `........`.
- [ ] Schema produksi sinkron: `prisma db push` / migrasi log `........`.
- [ ] Webhook delivery nyata: delivery ID `........`, event `........`, receiver status `........`, bukti tanpa secret `........`.
- [ ] Live upload: publication ID `........`, YouTube video ID `........`, screenshot Studio `........`.
- [ ] rollback plan diuji/didokumentasikan: `........`.
- [ ] Tidak ada credential/token/secret di chat, commit, log, atau tiket publik.

## 5. Aturan pelaporan

- Tulis `not verified` untuk item yang belum punya bukti; jangan gunakan "probably", "should be", atau "mirip produksi".
- Heartbeat, queue count, atau `status: ok` **bukan** bukti video berhasil terbit di YouTube Studio.
- CI hijau **bukan** bukti schema produksi sudah diterapkan atau webhook benar-benar terkirim.
- Jangan menjalankan uji kegagalan di produksi; gunakan staging/lingkungan yang disetujui owner.
