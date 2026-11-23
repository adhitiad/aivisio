# Runbook — YouTube Publishing Reliability & Operations

**Scope:** P3.8 (worker health, alert) dan P3.9 (alert escalation, webhook delivery, guarded recovery).  
**Workstream:** YouTube Publishing · **branch:** `adhitiad_gpt`  
**Status:** prosedur lokal; **belum diverifikasi di staging/produksi** (lihat bagian 14).  
**Keputusan terkunci:** `DEC-01` (2026-11-20) — generic HTTPS, owner-only, dry-run default + approval, retensi 60 hari. `DEC-02` (2026-11-21) menggantikan poin 3: **kanal notifikasi webhook saja**, in-app dimatikan.

> Dokumen ini bukan bukti produksi. Setiap tindakan yang mengubah data harus dicatat dengan timestamp, pelaku, dan hasil verifikasi.

## 1. Prinsip operasi

- **System of record:** PostgreSQL. Job state, alert, delivery ledger, dan recovery audit ada di database.
- **Kanal aktif:** event webhook (`youtube.publishing.alert.created` dan `.escalated`) ke endpoint milik owner. **In-app, email, SMS, dan push tidak aktif** — jangan mengklaim sebaliknya.
- **Owner-only:** endpoint webhook, secret, alert, recovery action, dan delivery ledger hanya untuk pemilik akun (`userId`).
- **Default aman:** recovery `dryRun=true`; mutasi butuh approval + kill switch off. Tidak ada auto-execution.
- **Rahasia:** jangan menyalin secret, token OAuth, cookie sesi, atau isi header signing ke chat, commit, tiket, atau log.
- **Retensi:** execution history (`YoutubeWorkerRun`) dan terminal webhook delivery disimpan **60 hari**.

## 2. Peta komponen

| Komponen             | Lokasi                                                                                                                                          | Fungsi                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Dashboard            | `/dashboard/publishing`                                                                                                                         | Worker health, alert aktif, riwayat eskalasi, delivery webhook, riwayat publikasi |
| Scheduler            | `GET/POST /api/youtube/publish/scheduler`                                                                                                       | Observability (GET) dan batch worker + escalation + delivery (POST)               |
| Alert lifecycle API  | `GET /api/youtube/publishing-alerts`, `PATCH /api/youtube/publishing-alerts/$alertId`                                                           | Riwayat alert; acknowledge/snooze                                                 |
| Webhook endpoint API | `GET/POST /api/youtube/webhooks`, `PATCH/DELETE /api/youtube/webhooks/$endpointId`                                                              | Konfigurasi endpoint/secret/aktif                                                 |
| Delivery API         | `GET /api/youtube/webhook-delivery`, `GET /api/youtube/webhook-delivery/$deliveryId`                                                            | Ledger pengiriman                                                                 |
| Recovery API         | `GET/POST /api/youtube/recovery`, `GET/POST /api/youtube/recovery/$actionId?cmd=approve\|execute`, `GET/POST /api/youtube/recovery/kill-switch` | Guarded recovery                                                                  |
| Retention            | `scripts/retention-cleanup.ts`                                                                                                                  | Hapus data terminal > 60 hari                                                     |

Kode utama: `src/lib/youtube/publishing-escalation.ts`, `src/lib/youtube/webhook-delivery.ts`, `src/lib/youtube/recovery-guard.ts`, `src/lib/youtube/publishing-reconciliation.ts`.

## 3. Deteksi & triase

1. Buka `/dashboard/publishing`.
2. Periksa **Kondisi scheduler**:
   - `Health` = `ok` → lanjut.
   - `running` dengan heartbeat baru → tunggu satu siklus.
   - `degraded`/`unknown` → lanjut ke langkah 3.
3. Periksa angka:
   - `Lease stale` > 0 → upload mungkin macet.
   - `Antrean terlambat` > 0 → worker tidak memproses jadwal.
   - `Heartbeat` null atau > 15 menit → scheduler kemungkinan berhenti.
4. Periksa **Riwayat eskalasi** (read-only):
   - severity, level eskalasi, acknowledged, snoozed.
   - Alert `critical` yang belum di-acknowledge akan dieskalasi tiap 60 menit hingga level 3.
5. Periksa **Pengiriman Webhook**:
   - `retrying` → upstream gagal sementara; cek error dan `Percobaan berikutnya`.
   - `failed` → 4xx/validasi; jangan menunggu retry, perbaiki endpoint/secret.
   - `dead-letter` → retry habis; perlu tindakan operator.
6. Baca log server dengan modul: `youtube-publishing-scheduler`, `youtube-publishing-escalation`, `youtube-webhook-delivery`, `youtube-recovery-guard`. Log tidak memuat token/secret.

**Jangan** menyimpulkan upload gagal hanya dari lease stale atau heartbeat; keduanya bukan bukti status video di YouTube. Gunakan rekonsiliasi dan riwayat publikasi.

## 4. Respons insiden (ringkas)

| Gejala                  | Tindakan pertama                                                                                              | Verifikasi                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Scheduler berhenti      | Pastikan cron/monitor memanggil `POST /api/youtube/publish/scheduler` dengan `Authorization: Bearer <secret>` | `GET` scheduler mengembalikan `status` dan `worker.lastRun` terbaru |
| Job tertahan `running`  | Jalankan rekonsiliasi otomatis lewat scheduler; jangan edit row manual                                        | `YoutubeWorkerRun.status` menjadi `interrupted` bila stale          |
| Upload macet            | Cek lease stale + riwayat publikasi; gunakan recovery dry-run                                                 | `canRetryUploadSafely()` dan hasil dry-run                          |
| Alert tidak dieskalasi  | Cek `snoozedUntil` dan `acknowledgedAt`; alert yang snoozed/acknowledged memang tidak dieskalasi              | `escalationLevel` bertambah tiap window                             |
| Webhook gagal terus     | Disable endpoint sementara, rotasi secret, uji receiver                                                       | Delivery baru `delivered`; event lama tetap di ledger               |
| Dugaan kebocoran secret | Rotasi secret segera, disable endpoint, audit log akses                                                       | Secret lama ditolak receiver; delivery baru sukses                  |

## 5. Eskalasi, acknowledge, dan snooze (API only)

Dashboard hanya menampilkan **riwayat eskalasi read-only**. Sesuai `DEC-02`, tidak ada tombol acknowledge/snooze di UI dan tidak ada notifikasi in-app.

- **Acknowledge:** `PATCH /api/youtube/publishing-alerts/<id>` `{"action":"acknowledge"}` — mengisi `acknowledgedBy`/`acknowledgedAt` dan menghentikan eskalasi berikutnya.
- **Snooze:** `PATCH /api/youtube/publishing-alerts/<id>` `{"action":"snooze","snoozeMinutes":60}` — mengisi `snoozedUntil`; alert tidak dieskalasi sampai waktu tersebut lewat.
- **Resolved:** alert tetap terlihat di riwayat eskalasi dengan status selesai.
- Alert yang sudah resolved tidak bisa di-acknowledge/snooze (API mengembalikan 404).
- Jangan meng-acknowledge alert yang belum ditangani hanya untuk menghentikan eskalasi. Catat tindakan di tiket insiden.

## 6. Replay pengiriman webhook

Ledger menyimpan `idempotencyKey` unik, payload, status, attempt, dan error. Replay **tidak** dilakukan dengan mengirim ulang request mentah tanpa signature.

Prosedur aman:

1. Pastikan penerima mendukung idempotency (`Idempotency-Key`) agar replay tidak membuat efek ganda.
2. Ambil delivery bermasalah dari `/api/youtube/webhook-delivery` atau detailnya.
3. Jika kegagalan bersifat sementara dan status `retrying`, biarkan scheduler memproses backoff (maksimum 1 jam per percobaan).
4. Jika status `failed`/`dead-letter`, perbaiki penyebabnya dulu (URL, secret, receiver).
5. Untuk replay terkontrol, enqueue event baru dari server dengan **idempotency key baru** dan payload yang sudah diverifikasi. Jangan mengubah `status` row lama secara manual; ledger adalah audit.
6. Verifikasi hasil: delivery baru `delivered`, signature `sha256=...` valid di penerima, dan tidak ada duplikasi efek.

> Belum ada API replay khusus. Replay manual harus lewat prosedur tervalidasi dan dicatat di tiket insiden.

## 7. Menonaktifkan endpoint webhook

Tujuan: menghentikan pengiriman tanpa menghapus konfigurasi/audit.

1. Dari sesi pemilik, kirim `PATCH /api/youtube/webhooks/<endpointId>` dengan body `{"isActive": false}`.
2. Pastikan respons `isActive: false`.
3. Event baru tidak lagi dikirim ke endpoint tersebut. Delivery yang sudah `pending`/`retrying` tetap diproses sesuai ledger — bila harus berhenti total, gunakan kill switch recovery dan pantau delivery.
4. Aktifkan kembali dengan `{"isActive": true}` setelah receiver sehat.
5. Jangan menghapus endpoint saat investigasi; hapus hanya setelah audit selesai.

## 8. Rotasi secret webhook

Secret disimpan terenkripsi (AES-256-GCM) dan tidak pernah dikembalikan API.

1. Siapkan receiver untuk menerima **dua secret** sementara (lama dan baru).
2. Dari sesi pemilik, `PATCH /api/youtube/webhooks/<endpointId>` dengan `{"secret": "<secret-baru>"}`.
3. Kirim event uji terkontrol; pastikan signature memakai secret baru dan diterima.
4. Hapus secret lama dari receiver.
5. Pastikan delivery baru `delivered`; delivery lama tetap memakai secret saat dikirim, jadi jangan hapus secret lama sebelum antrean kosong.
6. Catat waktu rotasi dan pelaku. Jangan menulis secret di tiket/commit.

## 9. Guarded recovery & kill switch

- Allowlist: `retry-upload`, `cancel-upload`, `reset-session`, `requeue-publication`.
- Buat aksi dengan `dryRun=true` (default). Periksa hasil/precondition.
- Mutasi non-dry-run wajib **approve** lebih dulu, lalu **execute**.
- `retry-upload` hanya boleh bila `canRetryUploadSafely()` terpenuhi (rekonsiliasi sesi/status).
- **Kill switch:** `POST /api/youtube/recovery/kill-switch` `{"enabled": true}` memblokir semua mutasi. Gunakan saat insiden, lalu matikan setelah root cause diperbaiki.
- Audit ada di `YoutubeRecoveryAction`; jangan hapus row audit.

**Urutan aman:** dry-run → verifikasi → kill switch off → approve → execute → verifikasi → catat bukti.

## 10. Rollback

1. **Aplikasi:** deploy artefak versi sebelumnya. Perubahan P3.9 bersifat aditif (tabel/kolom baru), jadi rollback aplikasi tidak memerlukan drop tabel.
2. **Schema:** jangan menjalankan migrasi destruktif saat rollback. Jika `db:push` staging berubah, simpan backup sebelum push dan ikuti rencana rollback yang disetujui.
3. **Webhook:** nonaktifkan endpoint (bagian 7) bila versi lama tidak memahami event baru.
4. **Recovery:** aktifkan kill switch sebelum rollback bila ada aksi recovery berjalan.
5. **Worker:** hentikan cron sementara, lalu jalankan satu siklus manual setelah rollback untuk memastikan heartbeat dan rekonsiliasi berjalan.
6. Verifikasi: dashboard `Health`, delivery ledger, dan alert tidak bertambah tanpa sebab.

## 11. Retensi & cleanup

- Retensi default **60 hari** (`scripts/retention-cleanup.ts`).
- Script menghapus `YoutubeWorkerRun` terminal (`success`/`error`/`interrupted`) dan delivery terminal (`delivered`/`failed`/`dead-letter`) yang lebih tua dari cutoff.
- Delivery `pending`/`retrying` tidak dihapus.
- Jalankan dengan service account/DB yang disetujui:
  ```bash
  bun run scripts/retention-cleanup.ts
  ```
- Catat jumlah `workerRunsDeleted` dan `deliveriesDeleted` di tiket operasional.

## 12. Uptime monitor eksternal

Kontrak endpoint yang boleh dipantau:

| Endpoint                              | Auth                                          | Perilaku                                                                               | Status                                       |
| ------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| `GET /api/health`                     | tidak ada                                     | DB smoke check (`SELECT 1`)                                                            | 200 up / 503 down                            |
| `GET /api/youtube/publish/scheduler`  | `Authorization: Bearer <YOUTUBE_CRON_SECRET>` | Observability + rekonsiliasi stale run, sinkronisasi alert, enqueue webhook idempotent | 200 `ok`/`running`, 503 `degraded`/`unknown` |
| `POST /api/youtube/publish/scheduler` | sama                                          | Worker batch + escalation + delivery                                                   | 200 sukses / 500 gagal                       |
| `GET /api/youtube/scheduler`          | sama                                          | Worker Analytics/market (bukan health pasif)                                           | 200 sukses / 207 sebagian gagal              |

- Artefak monitor tersedia di `.github/workflows/youtube-publishing-monitor.yml`: cron tiap 10 menit, `workflow_dispatch`, memanggil `GET /api/health` lalu `GET /api/youtube/publish/scheduler`. Tidak ada secret di URL; secret dibaca dari `vars.AIVISO_BASE_URL` dan `secrets.YOUTUBE_CRON_SECRET`.
- Cadence 10 menit dipilih karena GET memiliki efek samping idempotent (rekonsiliasi + sinkronisasi alert). Jangan menurunkan cadence tanpa meninjau idempotency dan beban DB.
- GET dengan secret salah/pendek mengembalikan 401; secret minimal 32 karakter.
- **Aktivasi produksi belum terbukti:** workflow harus berada di default branch dan owner harus menyetel variable/secret GitHub. Catat run URL + status HTTP sebagai bukti.

## 13. Bukti yang harus dicatat

Setiap insiden/recovery mencatat:

- waktu mulai/selesai (timezone),
- pelaku,
- endpoint/alert/publication/recovery ID,
- status sebelum/sesudah,
- hasil verifikasi (dashboard, ledger, log, atau respons API),
- apakah ada secret yang dirotasi (tanpa menulis secret).

## 14. Batasan & item terbuka

- **Belum diverifikasi staging/produksi:** `db:push` staging, E2E dengan receiver jaringan nyata, dashboard di lingkungan produksi.
- **Belum ada:** notifikasi in-app, email/SMS/push, API replay khusus, auto-execution recovery.
- **Belum aktif/terbukti:** external uptime monitor di produksi dan production deploy.
- Untuk perubahan desain di luar `DEC-01`/`DEC-02`, ajukan task/approval terpisah.
