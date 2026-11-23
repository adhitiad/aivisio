# P3.9 — Alert Escalation, External Webhook Delivery & Guarded Recovery

**Workstream:** YouTube Publishing Reliability & Operations  
**Status:** implemented locally (proposal → implementation → verified locally)  
**Branch:** `adhitiad_gpt`  
**Dependency:** P3.8  
**Locked decisions:** `DEC-01` (2026-11-20) — generic HTTPS transport, owner-only endpoint/secret config, dry-run default with non-dry-run mutations requiring approval + kill switch, 60-day retention. **`DEC-02` (2026-11-21)** menggantikan poin 3 `DEC-01`: kanal notifikasi **webhook event saja** (in-app dimatikan; tidak ada email/SMS/push).

> Label `P3.9` adalah submilestone workstream YouTube Publishing, **bukan** Master PHASE 3 AIVISO. Master PHASE 3 adalah Market & Opportunity Engine.

## Scope

### P3.9.1 — Execution reconciliation

- `reconcileStaleWorkerRuns()` marks `running` worker runs older than threshold as `interrupted`.
- Idempotent: concurrent calls do not double-process.
- Does not modify active (`running` within threshold) or terminal (`success`/`error`) runs.
- **Tests:** `test/lib/youtube/publishing-reconciliation.test.ts` — stale detection, process crash, overlapping scheduler, clock boundary.

### P3.9.2 — Alert lifecycle and escalation

- Alert acknowledgement (`acknowledgeAlert`), snooze (`snoozeAlert`), resolve (`resolveAlert`), reopen (`reopenAlert`).
- Escalation: `escalateOverdueAlerts()` increments `escalationLevel`, sets `escalatedAt`, enqueues webhook delivery for escalation events.
- Default escalation window: 60 minutes; max escalation level: 3. **DEC-02:** only channel is a webhook event — `youtube.publishing.alert.created` on activation and `youtube.publishing.alert.escalated` on escalation. No in-app notification row, no email/SMS/push.
- Alert state (acknowledge/snooze/resolve) tetap tersimpan dan tersedia lewat API; dashboard menampilkan riwayat eskalasi **read-only**.
- **APIs:** `GET /api/youtube/publishing-alerts` (owner-scoped history + policy), `PATCH /api/youtube/publishing-alerts/$alertId` (`acknowledge` | `snooze`, Zod + rate limit + same-origin guard).
- **Tests:** `test/lib/youtube/publishing-alert-lifecycle.test.ts` (acknowledge, snooze, tenant isolation, resolved alert), `e2e/dashboard/publishing.spec.ts` (UI lifecycle).

### P3.9.3 — External webhook delivery

- `YoutubeWebhookEndpoint` model: per-owner endpoint config (owner-only), encrypted secret at rest, HTTPS-only, SSRF-validated.
- `YoutubeWebhookDelivery` model (extended with `endpointId` relation): pending → delivered/retrying/failed/dead-letter.
- HMAC-SHA256 signing (`X-Webhook-Signature: sha256=...`), idempotency key, bounded exponential backoff (5s base, 1h cap), 30s HTTP timeout, no redirect following.
- **APIs:**
  - `GET/POST /api/youtube/webhooks` — list/create endpoint (owner-only)
  - `GET/PATCH/DELETE /api/youtube/webhooks/$endpointId` — endpoint CRUD (owner-only)
  - `GET /api/youtube/webhook-delivery` — list deliveries (owner-scoped)
  - `GET /api/youtube/webhook-delivery/$deliveryId` — get delivery (owner-scoped)
- **Tests:** `test/lib/youtube/webhook-delivery.test.ts`, `test/lib/youtube/webhook-ssrf.test.ts`

### P3.9.4 — Guarded recovery automation

- `YoutubeRecoveryAction` model: audit log with dryRun flag, approval, execution timestamps.
- Default `dryRun=true`: validates preconditions without mutation.
- Non-dry-run requires prior approval via `?cmd=approve`.
- Global kill switch (`/api/youtube/recovery/kill-switch`) blocks all mutations when enabled.
- Upload retry requires `canRetryUploadSafely()` precondition (session/state reconciliation first).
- Allowed actions: `retry-upload`, `cancel-upload`, `reset-session`, `requeue-publication`.
- **APIs:**
  - `GET/POST /api/youtube/recovery` — list/create recovery action (owner-only)
  - `GET/POST /api/youtube/recovery/$actionId?cmd=approve|execute` — approve/execute (owner-only)
  - `GET/POST /api/youtube/recovery/kill-switch` — kill switch control (owner-only)
- **Tests:** `test/lib/youtube/recovery-guard.test.ts`

### P3.9.5 — Validation, runbook and dashboard (completed locally)

- **Retention cleanup:** `scripts/retention-cleanup.ts` — deletes worker runs and terminal webhook deliveries older than 60 days (DEC-01).
- **Scheduler integration:** `src/routes/api/youtube/publish/scheduler.ts` runs `escalateOverdueAlerts()` and `processWebhookDeliveries()` after each invocation (success and error paths).
- **Runbook:** `docs/RUNBOOK-YOUTUBE-PUBLISHING.md` — triage, incident response, webhook replay, endpoint disable, secret rotation, guarded recovery/kill switch, rollback, retention, escalation, read-only verification.
- **Dashboard:** `src/component/dashboard/youtube-publishing.tsx` — worker health, webhook delivery ledger (10 recent), escalation history (20 recent, read-only) + policy summary. Tidak ada tombol acknowledge/snooze di UI (DEC-02); kanal webhook saja ditampilkan eksplisit. All endpoints owner-scoped; UI in `messages/id.json` and `messages/en.json`.
- **Routing fix:** `src/routes/_protected.dashboard.tsx` is now a pure layout with `<Outlet />`; overview moved to `_protected.dashboard.index.tsx` so `/dashboard/publishing` and other subpages render instead of the overview. `src/component/layout/breadcrumb.tsx` no longer nests `<li>` separators inside `<li>` (hydration mismatch).
- **Unit tests:** 83/83 passing locally (signing/verification, backoff, SSRF, alert lifecycle, controlled-receiver webhook integration, webhook-only alert sync).
- **E2E:** `e2e/dashboard/publishing.spec.ts` (7 tests: render, webhook-only no in-app actions, empty/error, `en` locale, light/dark, mobile) + existing landing/health specs — `bun run test:e2e` 13/13.
- **Outstanding:** staging E2E with a controlled network receiver, staging `db:push`, aktivasi external uptime monitor di produksi, production verification. Artefak monitor tersedia di `.github/workflows/youtube-publishing-monitor.yml`.

## Files

| File                                                                               | Purpose                                             |
| ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| `src/lib/youtube/webhook-endpoint.ts`                                              | Owner-only webhook endpoint CRUD (encrypted secret) |
| `src/lib/youtube/webhook-delivery.ts`                                              | Webhook enqueue, signing, delivery, retry/backoff   |
| `src/lib/youtube/recovery-guard.ts`                                                | Dry-run guard, kill switch, allowlist, audit        |
| `src/lib/youtube/publishing-escalation.ts`                                         | Alert escalation lifecycle                          |
| `src/lib/youtube/publishing-alert-lifecycle.ts`                                    | Acknowledge/snooze used by API and tests            |
| `src/lib/youtube/publishing-reconciliation.ts`                                     | Stale worker run reconciliation                     |
| `src/routes/api/youtube/webhooks/index.ts`                                         | Webhook endpoint API                                |
| `src/routes/api/youtube/webhooks/$endpointId.ts`                                   | Webhook endpoint detail API                         |
| `src/routes/api/youtube/webhook-delivery/index.ts`                                 | Webhook delivery list API                           |
| `src/routes/api/youtube/webhook-delivery/$deliveryId.ts`                           | Webhook delivery detail API                         |
| `src/routes/api/youtube/publishing-alerts/index.ts`                                | Owner-scoped alert history + escalation policy API  |
| `src/routes/api/youtube/publishing-alerts/$alertId.ts`                             | Acknowledge/snooze API                              |
| `src/routes/api/youtube/recovery/index.ts`                                         | Recovery action list/create API                     |
| `src/routes/api/youtube/recovery/$actionId.ts`                                     | Approve/execute/get recovery action API             |
| `src/routes/api/youtube/recovery/kill-switch.ts`                                   | Kill switch API                                     |
| `scripts/retention-cleanup.ts`                                                     | 60-day retention cleanup script (DEC-01)            |
| `docs/RUNBOOK-YOUTUBE-PUBLISHING.md`                                               | Incident/replay/rotation/rollback runbook           |
| `src/component/dashboard/youtube-publishing.tsx`                                   | Publishing dashboard with delivery/escalation cards |
| `src/routes/_protected.dashboard.tsx`, `src/routes/_protected.dashboard.index.tsx` | Dashboard layout with `<Outlet />` + index overview |
| `test/lib/youtube/*.test.ts`, `e2e/dashboard/publishing.spec.ts`                   | P3.9 unit/integration and Playwright tests          |

Modified: `prisma/schema.prisma` (new models, `endpointId`, relations), `src/routes/api/youtube/publish/scheduler.ts` (escalation + delivery processing), `messages/en.json`, `messages/id.json`.

## Security Notes

- Webhook secrets are encrypted at rest (AES-256-GCM via `token-crypto`) and never returned in API responses.
- SSRF protection: only HTTPS, blocks private/loopback/link-local IPs, no redirect following.
- All webhook/recovery endpoints are owner-scoped (userId ownership check on every query).
- Rate limiting on webhook endpoint creation.
- Same-origin guard on all mutation endpoints.
- Recovery mutations require kill switch off + prior approval (non-dry-run).
- No OAuth/refresh tokens or secrets are logged.

## Acceptance Criteria Status

| Criterion                                                                    | Status                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Stale `running` worker runs detected and reconciled                          | ✅ Implemented + tested locally                                          |
| Alert lifecycle acknowledge + deterministic escalation                       | ✅ API + unit-tested locally; UI sengaja tidak menyediakan aksi (DEC-02) |
| Webhook delivery idempotent, signed, retry-bounded, auditable, tenant-scoped | ✅ Implemented + unit-tested locally                                     |
| SSRF protection and endpoint validation tested                               | ✅ Implemented + tested locally                                          |
| Recovery automation default dry-run with kill switch                         | ✅ Implemented + tested locally                                          |
| No ambiguous upload retry without reconciliation                             | ✅ `canRetryUploadSafely()` precondition                                 |
| New APIs have Zod validation, authz, ownership scoping, tests                | ✅ Zod + session + owner-scoped + unit + Playwright tests                |
| Prisma schema/indexes and migration plan reviewed                            | ✅ Schema/indexes applied to local dev DB                                |
| CI passes (typecheck, lint, build)                                           | ✅ All local gates pass (see below)                                      |
| Docs, workflow, and project state updated                                    | ✅ DOC-01 + PUB-02 runbook/dashboard docs complete                       |

## Verification evidence (local)

| Gate                                     | Result (2026-11-20)                                       | Result (2026-11-21, PUB-02)                                       |
| ---------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| `bun run typecheck`                      | exit code 0                                               | exit code 0                                                       |
| `bun run lint`                           | exit code 0                                               | exit code 0                                                       |
| `bun run test` (Vitest)                  | 77/77 passed                                              | 83/83 passed (19 files; +4 alert lifecycle, +2 webhook-only sync) |
| `bun run build`                          | exit code 0                                               | exit code 0                                                       |
| `bun run test:e2e` (Playwright)          | exit code 0                                               | exit code 0 — 13/13 (7 dashboard publishing tests)                |
| `bunx prisma db push --accept-data-loss` | schema synced on local dev DB `aiviso` @ `localhost:5432` | tidak diulang (schema tidak berubah)                              |

Gate terbaru seluruh repo (2026-11-21, setelah M2/M4/M5): Vitest **111/111**, Playwright **35/35**, typecheck/lint/build exit 0 — lihat `dit/tasks/TASK-REGISTRY.md` Evidence Log. Angka di atas adalah snapshot historis P3.9/PUB-02.

E2E memakai port 3100 (`E2E_PORT` override) karena port 3000 dipakai tooling lokal; webServer menyetel `SITE_URL`/`BETTER_AUTH_URL` ke port yang sama agar same-origin guard PATCH lolos. Sesi di-seed langsung ke DB (`better-auth.session_token` ditandatangani dengan `BETTER_AUTH_SECRET`) — tidak ada auth bypass di produk.

## Remaining (not verified locally)

- Staging E2E with a controlled webhook receiver (duplicate delivery, provider outage, secret rotation, cross-user isolation).
- Staging `db:push` with backup/rollback plan and explicit owner permission.
- External uptime monitor polling the protected scheduler GET (`OPS-01`) — workflow sudah ada, tetapi aktivasi produksi + bukti cron belum tersedia.
- Production deploy, production migration, real notification/webhook delivery, and live YouTube upload.
- Runbook dan dashboard sudah tersedia secara lokal, **belum** diverifikasi di staging/produksi.

`DEC-01` terkunci 2026-11-20 (Generic HTTPS, owner-only, in-app + webhook event, dry-run default + mutasi wajib approval, retention 60 hari). **`DEC-02` (2026-11-21)** menggantikan poin 3: **webhook event saja**; in-app dinonaktifkan, tombol acknowledge/snooze di dashboard dihapus, dan event `youtube.publishing.alert.created` ditambahkan saat alert aktif. Keputusan lain tetap.
