# P3.8 — Worker Execution History, Persistent Alerting & Notification Delivery

> **Update (`DEC-02`, 2026-11-21):** deskripsi in-app notification di bawah adalah perilaku P3.8 saat itu. Untuk publishing alerts sekarang berlaku `DEC-02`: kanal aktif **webhook event saja**, `Notification` tidak dibuat lagi. Lihat [`YOUTUBE-PUBLISHING-P3.9.md`](./YOUTUBE-PUBLISHING-P3.9.md).

## Data model

- `YoutubeWorkerRun`: durable scheduler invocation record, created before processing and finalized on success/failure.
- `YoutubePublishingAlert`: per-user alert lifecycle with stable fingerprint, active/resolved state, first/last seen timestamps, and notification reference.
- `Notification.dedupeKey`: historis P3.8. Sejak `DEC-02` tidak dipakai untuk alert publishing.

## Delivery behavior

Secara historis P3.8 membuat satu `Notification` in-app per aktivasi alert. **Perilaku saat ini (`DEC-02`):** scheduler tetap menyinkronisikan alert setelah tiap invokasi, tetapi mengirim event webhook `youtube.publishing.alert.created` / `.escalated` dengan idempotency key per alert — bukan `Notification`. `lastSeenAt` diperbarui tanpa duplikasi; alert resolved saat kondisi hilang, dan aktivasi baru mengirim event baru.

Alert classes: missing heartbeat, degraded worker, stale upload lease, overdue scheduled publication, and failed publication requiring attention.

## APIs and dashboard

- `GET /api/youtube/publish/operations` returns the latest 20 durable worker runs and the signed-in user's active persistent alerts.
- The publishing dashboard shows execution history, duration, batch counts, error summary, alert severity and timestamps.
- Kanal aktif adalah webhook event milik owner (`DEC-02`); email/SMS/push tidak tersedia. Dashboard menampilkan riwayat eskalasi read-only.

## Deployment

Run `bun run db:generate` and apply the additive schema changes using the repository's approved database deployment process (the project currently uses Prisma schema push in its scripts; validate against a backup/staging database first). Then deploy the application and trigger one scheduler invocation to create the first worker history row and synchronize alert states.

## Reliability and limitations

- A scheduler run is created before work begins; a process killed before finalization can leave a `running` record. Monitoring should treat old running records as interrupted invocations.
- Webhook idempotency is enforced by a unique idempotency key per alert activation/escalation.
- Alert evaluation runs after scheduler invocations and whenever the protected scheduler GET endpoint is polled. External uptime monitor tersedia di `.github/workflows/youtube-publishing-monitor.yml` (cadence 10 menit); GET dapat mendeteksi stale heartbeat dan tetap mengirim alert webhook bila POST worker berhenti.
- Tidak ada email/SMS/push. Webhook delivery ledger menyimpan status `pending|delivered|retrying|failed|dead-letter`.
