# Agent Handoff — Read Before Coding

## What are we building?

AIVISO is an AI Creator Growth & Revenue Studio for YouTube creators across Southeast Asia. The product master roadmap runs from **Master PHASE 0 through Master PHASE 8**.

The current repository also contains a separate YouTube Publishing Reliability & Operations workstream. Its historical labels P3.1–P3.9 are not the same as Master PHASE 3.

## Mandatory reading order

1. Read `docs/RULES.md`.
2. Read `.agents/README.md` and all applicable `.agents/rules/*.md`.
3. Read `dit/README.md` and `dit/context/ROADMAP-NUMBERING.md`.
4. Read `dit/workflows/AIVISO-MASTER-ROADMAP.md`.
5. Read `dit/context/PROJECT-STATE.md`.
6. Read the specific domain workflow and assigned task.
7. Inspect current code, tests, and latest CI on the latest HEAD of the active branch (saat ini `main`).

## Roadmap boundaries

- Master product scope: PHASE 0–PHASE 8.
- Feature priority classes: Priority P0/P1/P2.
- YouTube Publishing legacy workstream: Publishing P3.1–P3.9.
- Never refer to Publishing P3.9 as the last phase of AIVISO.
- Master PHASE 3 means Market & Opportunity Engine, not YouTube Publishing.
- Gate lokal terbaru (2026-11-21): Vitest **146/146**, Playwright **44/44**, typecheck/lint/build/format:check exit 0.
- OpenRouter aktif dipakai untuk **image-gen** (`recraft/...:free`). Karena model itu mengembalikan `content: null` pada `/chat/completions`, teks & vision dialihkan ke `nvidia/nemotron-3.5-super-vl:free` lewat `src/lib/ai/model-config.ts`. Terbukti live: `chatComplete()` → "OK"; `analyzeThumbnailVision()` → `status ok`, 7 checks. `gpt-4o-mini` tidak dipakai karena akun OpenRouter tanpa credit (402). `M0`, `M1`, `M2`, `M3`, `M4`, `M5`, `M6` v2 + quality gate + vision, `M7` feedback loop lokal, `PUB-02`, `DEC-02`, dan `OPS-01` artefak selesai secara lokal; runtime proof produksi tetap `not verified`.
- M7: insight feedback default `pending`; owner harus mengevaluasi (`PATCH /api/youtube/feedback/`) sebelum rekomendasi memengaruhi keputusan. PHASE 7 **tidak ditutup** tanpa bukti end-to-end produksi.
- Vision thumbnail memakai **OpenRouter** (`THUMBNAIL_QUALITY.vision`, `visionComplete()`), hasil dipersisten di `ThumbnailVariant.quality{Vision,Score,Passed}`; Z.AI tidak dipakai. Owner harus mengaktifkan provider OpenRouter + API key di Pengaturan API AI agar analisis visual berjalan; tanpa itu otomatis fallback ke skor deterministik. Izin mengirim gambar ke penyedia eksternal sudah diberikan owner.
- M6 runtime proof 2026-11-21: storage **PASS** — bucket yang benar `coba` (via S3 ListBuckets), `NEON_STORAGE_BUCKET` sudah diperbaiki; harness put+head+delete OK. Yang masih blocked: hanya provider `zai-bawaan` aktif (Z.AI tidak dipakai). Acceptance 3 konsep menunggu provider image-gen non-Z.AI + provider OpenRouter aktif untuk vision.
- Publishing P3.9 implemented locally. `DEC-01` terkunci 2026-11-20 (generic HTTPS, owner-only, dry-run default + approval, retention 60 hari); `DEC-02` terkunci 2026-11-21 menggantikan poin 3: **webhook saja**, in-app dimatikan. `PUB-02`: runbook + dashboard delivery/escalation read-only + i18n id/en. Jangan klaim produksi/diverifikasi tanpa bukti.
- **T06/MST-01 sedang difinalisasi:** status Master PHASE 0–8 dirapikan dari bukti lokal/CI. PHASE 7 tetap "belum ada bukti"; semua item produksi `not verified`.
- Do not restart Publishing P3.1–P3.8 or rewrite existing working features without a concrete defect.

## Current next-agent behavior

1. Confirm the owner-assigned master phase/workstream.
2. Read its roadmap/task and inspect implementation before coding.
3. Map existing behavior, ownership boundaries, database schema, route registration, UI, tests, and failure modes.
4. Produce a minimal-diff plan with migration, security, test, rollback, and documentation impact.
5. Ask for approval when task scope, provider, production action, or task open decisions require owner input.
6. Implement only the assigned scope; do not automatically advance to the next milestone.
7. Run the applicable checks and report exact evidence.

## What must not happen?

- Do not treat a roadmap proposal as authorization to begin.
- Do not claim production deployment, production migration, live YouTube upload, external monitor, or end-to-end notification delivery has been verified without evidence.
- Do not send ambiguous upload retry without checking YouTube Studio/session reconciliation.
- Do not change `main`, force-push, or bypass explicit commit/push permission.
- Do not delete or reorganize existing `skills/`, docs, generated files, or scaffolding.
- Do not create `skils/` as a duplicate of `skills/`.
- Do not fabricate search volume, analytics, audience retention, CTR, views, or revenue.

## Branch and workflow

Branch aktual saat ini adalah `main` (HEAD `a645981`); referensi lama `adhitiad_gpt` bersifat historis. Konfirmasi dengan owner sebelum commit/push. Fetch latest branch first. Make minimal diffs, run tests, and report exact evidence. Ask before commit/push unless the owner explicitly authorizes those actions.

## Reporting template

At task completion, report:

- Master phase and workstream/task ID.
- Scope completed / not completed.
- Files changed.
- Schema/API changes and migration impact.
- Tests actually run and results.
- CI URL and commit SHA if available.
- Security/operational risks.
- Production steps still outstanding.
- Next recommended task, without starting it automatically.
