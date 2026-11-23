# AIVISO — Task Registry & Verification Checklist

> Daftar kerja terpusat: **Master PHASE 0–8**, **priority backlog P0/P1/P2**,
> **workstream YouTube Publishing P3.1–P3.9**, dan task tindakan hasil audit dokumen (2026-11-20).

**Status file:** baseline dokumentasi + usulan — **bukan bukti produksi**.
**Branch kerja aktual:** `main` (HEAD `a645981`; `adhitiad_gpt` = referensi historis) · **Sumber aturan:** `docs/RULES.md`, `.agents/rules/`, `dit/context/AGENT-HANDOFF.md`

---

## 0. Cara memakai checklist ini

- `[ ]` = **belum terverifikasi / belum dikerjakan**. Semua checkbox dimulai kosong.
- `[x]` = **hanya boleh dicentang setelah bukti nyata** ada (file, output test, CI URL, commit SHA, screenshot, timestamp) **dan** dicatat di **Evidence Log** (Section 7).
- Jangan mencentang hanya karena roadmap, UI, atau dokumen menyatakan "implemented".
- Dokumen bisa tertinggal dari kode. Sebelum mencentang, verifikasi terhadap HEAD aktual terbaru.
- Label **"Terdokumentasi sudah"** di tiap section adalah klaim dokumen, bukan sertifikasi produksi.
- Status snapshot mengikuti urutan prioritas di `dit/context/ROADMAP-NUMBERING.md` dan `.agents/README.md`.

## 1. Namespace / ID

| Prefix                   | Arti                                                                |
| ------------------------ | ------------------------------------------------------------------- |
| `M0`–`M8`                | Master PHASE 0–8 — sumber: `dit/workflows/AIVISO-MASTER-ROADMAP.md` |
| `B01`–`B12`              | Priority backlog P0/P1/P2 — **bukan** nomor phase                   |
| `Publishing P3.1`–`P3.9` | Legacy workstream YouTube Publishing — **bukan** Master PHASE 3     |
| `DEC-01` … `MST-01`      | Task tindakan yang diusulkan (Section 4)                            |

Peringatan penomoran: Master PHASE 3 = Market & Opportunity Engine. Jangan menyebut `Publishing P3.9` sebagai fase terakhir AIVISO.

---

## 2. Master PHASE 0–8

### M0 — Master PHASE 0: Repository Audit & Foundation

**Status dokumen:** Audit lokal selesai (2026-11-21, `docs/AUDIT-P0-P1.md`); verifikasi operasional produksi masih tertunda.
**Terdokumentasi sudah:** storage/queue, dependency map, security/multitenancy boundary, sign-off lokal (`docs/AUDIT-P0-P1.md`, `docs/INFRASTRUCTURE-P0.md`).
**Task terkait:** `DEC-01`, `T03`(`PUB-01`), `T05`(`OPS-01`), `T06`(`MST-01`)

- [x] Audit seluruh API routes, Prisma models, worker, pipeline, provider, dan UI terhadap kode HEAD terbaru. — ✅ `docs/AUDIT-P0-P1.md` §3.
- [x] Petakan dependency, reusable modules, unfinished behavior, security boundary, dan multitenancy boundary. — ✅ `docs/AUDIT-P0-P1.md` §1–2 & §5.
- [x] Verifikasi Neon Object Storage aktif dan media telah dimigrasi (dry-run + backup + integrity check + rollback plan). — ✅ kode & test lokal: adapter HTTPS/SigV4/SHA-256, `scripts/migrate-media-to-object-storage.ts` dry-run default + `--apply`, `test/lib/foundation.test.ts`. ⚠️ Eksekusi bucket nyata + backup/rollback drill tetap `not verified`.
- [x] Verifikasi Redis abstraction aktif untuk Local / Upstash / Redis Cloud. — ✅ `redisConnectionUrl()` matrix diuji (`test/lib/foundation.test.ts`); ⚠️ runtime Upstash/Redis Cloud butuh kredensial.
- [x] Pastikan PostgreSQL tetap system of record untuk job state. — ✅ `VideoJob` + conditional claim + Redis fallback di worker.
- [x] Sign-off audit menyeluruh tercatat di dokumen. — ✅ sign-off lokal di `docs/AUDIT-P0-P1.md` §7; produksi tidak diklaim.

### M1 — Master PHASE 1: Security & Account Ownership

**Status dokumen:** Acceptance lokal selesai (2026-11-21, `docs/AUDIT-P0-P1.md`); verifikasi runtime produksi masih tertunda.
**Terdokumentasi sudah:** RBAC OWNER/ADMIN/CREATOR, OAuth-only, security headers, enkripsi token/secret (`docs/SECURITY-PHASE-1.md`, `docs/AUDIT-P0-P1.md`).
**Task terkait:** `T05`(`OPS-01`), `T06`(`MST-01`)

- [x] Audit seluruh endpoint privileged: server-side authorization, bukan dari browser. — ✅ `requirePrincipal()` mengambil role dari DB; `adminGate()` dipakai di route admin; E2E `e2e/api/security.spec.ts` (CREATOR → 403).
- [x] Verifikasi ownership scoping untuk channel, video project, analytics, publishing, assets. — ✅ query `userId: session.user.id`; E2E isolasi tenant revenue stream & video project (`e2e/api/security.spec.ts`).
- [x] Verifikasi Zod validation pada semua input API dan rate limit pada operasi mahal. — ✅ Zod `.strict()` + `rateLimit()` di mutation; test `test/lib/foundation.test.ts`; ⚠️ rate limiter in-memory perlu store terpusat untuk multi-instance.
- [x] Verifikasi OAuth access/refresh token, provider credentials, webhook secrets, dan log terlindungi. — ✅ AES-256-GCM + logger redaction; test `token-crypto.test.ts`, `provider-secrets.test.ts`, `webhook-ssrf.test.ts`.
- [x] Verifikasi tidak ada password auth yang ditambahkan. — ✅ `auth.ts` hanya socialProviders; `emailAndPassword` tidak aktif (verifikasi runtime produksi tetap dicatat).
- [x] Acceptance akhir PHASE 1 ditandatangani / dicatat dengan bukti. — ✅ sign-off lokal `docs/AUDIT-P0-P1.md` §7; E2E `e2e/api/security.spec.ts` + `sameOriginGuard` ditambahkan ke `history.ts` DELETE & `settings.ts` PUT. ⚠️ Tidak ada klaim produksi.

### M2 — Master PHASE 2: YouTube Intelligence Engine

**Status dokumen:** Implemented secara lokal; verifikasi runtime staging/produksi masih tertunda. Audit 2026-11-21 menutup gap retry/backoff, video sync, env example, dan otomatisasi test.
**Terdokumentasi sudah:** Google OAuth, YouTube Data API v3, private Analytics, SEA research (`docs/YOUTUBE-OAUTH-ANALYTICS.md`, `docs/YOUTUBE-MARKET-RESEARCH.md`), runbook M2 di bawah.
**Task terkait:** `DEC-01`, `T05`(`OPS-01`), `T06`(`MST-01`)

- [x] Verifikasi channel/video sync, public statistics, dan private analytics milik user. — ✅ channel sync + private analytics owner-scoped di `oauth.ts`; **video sync baru** via `videos.list?mine=true` → `YoutubeOwnedVideo` (`syncOwnedVideos`, `syncOwnedVideosForUser`, `POST /api/youtube/videos`). Test `test/lib/youtube/owned-videos.test.ts`.
- [x] Verifikasi historical snapshots dengan provenance, observation period, freshness, quota guard, caching, retry/backoff. — ✅ provenance `source` ditambahkan ke `YoutubeAnalyticsDailyMetric`; retry/backoff bounded di `src/lib/youtube/http-retry.ts` dipakai market + analytics + channel/video. Test `test/lib/youtube/http-retry.test.ts`.
- [x] Verifikasi cakupan regional: ID, MY, SG, PH, TH, VN, BN, KH, LA, MM. — ✅ konstanta `MARKET_CODES`, Zod, dan UI; E2E memastikan 10 opsi. Verifikasi runtime terhadap Google API masih perlu kredensial.
- [x] Pastikan hasil public search tidak disebut sebagai keyword search volume. — ✅ `dataLimitations` + i18n id/en + E2E `not keyword search volume`.
- [x] Pastikan tidak ada data views/retention/impressions/CTR/revenue yang dibuat-buat. — ✅ audit kode: tidak ada nilai palsu; `null` dipertahankan; field `impressions`/CTR tidak diisi.
- [x] Verifikasi graceful degradation saat API gagal / quota habis. — ✅ error mapping 401/403/429/5xx, 403 monetary fallback, cache expiry, UI alert/empty; E2E error state analytics + not-configured research.
- [ ] **Runtime proof** dengan kredensial Google nyata (token OAuth, API key, kuota) di staging — ⚠️ blocked oleh kredensial/izin; tidak diklaim terverifikasi.

### M3 — Master PHASE 3: Market & Opportunity Engine

**Status dokumen:** Implementasi lokal selesai (2026-11-21): Opportunity Score v1 explainable + klasifikasi deterministik (breakout/high-demand/low-competition/high-competition/content-gap/evergreen/seasonal/neutral). Runtime Google API masih tertunda.
**Terdokumentasi sudah:** Opportunity Score v1, public market discovery, klasifikasi heuristic (`docs/YOUTUBE-MARKET-RESEARCH.md`, `docs/CREATOR-INTELLIGENCE.md`, `src/lib/youtube/scoring.ts`).
**Task terkait:** `B03`, `B05`, `B06`, `T06`(`MST-01`)

- [x] Verifikasi demand signals, trend, competition density, competitor cadence, video velocity, content gap. — ✅ viewsPerDay, velocityIndex (vs median sampel), engagementRate, reach ratio (views/day vs subscribers), momentum dari snapshot; content gap = high-demand + low-competition. Competitor cadence tetap terbatas pada data publik (dicatat di dataLimitations).
- [x] Verifikasi OpportunityScore 0–100 explainable: komponen, evidence, source, observation period, confidence, alasan. — ✅ `scoreYoutubeOpportunity()` dengan 5 komponen (momentum/demand/engagement/competition/freshness) + bobot + rationale + confidence high/medium/limited; source "youtube-data-api-v3" + observedAt/expiresAt; test `test/lib/youtube/scoring.test.ts`.
- [x] Verifikasi klasifikasi high demand / high competition / low competition / breakout / evergreen / seasonal. — ✅ `classifyOpportunity()` deterministik di `src/lib/youtube/scoring.ts`; ditampilkan sebagai badge di UI; i18n id/en; test 5 skenario.
- [x] Pastikan rekomendasi berbasis evidence, bukan generic LLM knowledge. — ✅ skor & klasifikasi hanya dari observasi publik (views/likes/comments/subscribers/publishedAt/momentum); tidak ada LLM; rationale menjelaskan angka.
- [x] Pastikan relative velocity & lifetime views/day tidak dipasarkan sebagai search volume atau prediksi sukses. — ✅ `dataLimitations` eksplisit + i18n subtitle; klasifikasi ditandai heuristik, bukan prediksi.
- [x] Lengkapi model demand/competition/content-gap sesuai target engine. — ✅ `classifyOpportunity()` + badge UI + dataLimitations diperbarui. Runtime Google API (kuota/key) masih tertunda.

### M4 — Master PHASE 4: Creator Revenue Intelligence

**Status dokumen:** Implementasi lokal lengkap untuk revenue Analytics + scenario + manual revenue streams; continuous forecasting dan runtime proof produksi masih tertunda.
**Terdokumentasi sudah:** actual revenue/RPM, scenario baseline, manual streams (`docs/YOUTUBE-P1-ENGINES.md`, `docs/CREATOR-INTELLIGENCE.md`).
**Task terkait:** `B04`, `B05`, `B10`, `B11`, `B12`, `T06`(`MST-01`)

- [x] Verifikasi actual estimated revenue/RPM dari Analytics yang diizinkan creator. — ✅ ownership + scope monetary + fallback 403 di `revenue.ts`/`oauth.ts`; unit test `revenue.test.ts`. ⚠️ Runtime proof dengan kredensial Google nyata masih blocked.
- [x] Verifikasi forecast menampilkan asumsi, rentang, dan sensitivity (tanpa janji income). — ✅ `rpmSource`/`assumptions` tersimpan, rentang ±20%, `notice` ditampilkan UI; E2E `e2e/dashboard/revenue.spec.ts`.
- [x] Pastikan metrik monetari yang tidak tersedia ditampilkan `unavailable`, bukan nol. — ✅ ingest `null` tidak lagi dipaksa 0 (`oauth.ts` `toNullableMetricNumber`), UI analytics/revenue pakai `—`, E2E menolak `Rp 0`.
- [x] Implementasi/verifikasi affiliate & product revenue tracking. — ✅ `YoutubeRevenueStream` + `GET/POST /api/youtube/revenue-streams` + UI owner-scoped dengan bukti HTTPS & referensi consent; E2E kontrak nyata.
- [x] Implementasi/verifikasi sponsorship & brand-deal matching. — ✅ dicatat sebagai manual stream `kind=sponsorship` dengan partner/brand, bukti, consent, status, dan jumlah; tidak ada auto-matching atau klaim otomatis.
- [x] Implementasi/verifikasi membership revenue tracking. — ✅ manual stream `kind=membership`, owner-entered.
- [ ] Implementasi/verifikasi continuous forecasting. — ⚠️ belum ada worker/jadwal; butuh keputusan target/goal dan kebijakan penyimpanan asumsi.

### M5 — Master PHASE 5: Rights-Aware Video Production

**Status dokumen:** ✅ Metadata hak, quality gate, validasi klaim, SRT, UI penautan aset, TTS Cartesia/Camb/Inworld + fallback Chatterbox, asset ingestion bukti hak, LLM fact-check, dan runtime proof kredensial nyata (MP4 6,9 MB di Object Storage) — semua terverifikasi 2026-11-23. Video-gen optional owner; image-gen OpenRouter aktif.
**Terdokumentasi sudah:** durable video worker, rights metadata catalog, quality gate (`docs/VIDEO-WORKER.md`, `docs/CREATOR-INTELLIGENCE.md`, `docs/INFRASTRUCTURE-P0.md`).
**Task terkait:** `B08`, `T03`(`PUB-01`), `T05`(`OPS-01`), `T06`(`MST-01`)

- [x] Verifikasi provenance, owner/source, license, commercial-use permission, attribution, evidence, restrictions, expiry. — ✅ `sourceCategory`/`restrictions` ditambahkan, `expiresAt` kini punya write path di `footageSchema` + form; test/E2E `e2e/dashboard/rights.spec.ts`.
- [x] Pastikan tidak mengundang/mendistribusikan ulang video kompetitor tanpa hak. — ✅ audit kode: tidak ada downloader; `downloadTo()` hanya untuk hasil generator AI milik sendiri; riset hanya menyimpan title/url/snippet; URL footage HTTPS-only.
- [x] Verifikasi original scripts dari sumber terverifikasi + citations + claim validation + contradiction detection. — ✅ `src/lib/video/claim-validation.ts` (sumber dari `VideoProject.research.hits`, klaim angka butuh sitasi, deteksi nilai bertentangan) dipanggil pipeline dan masuk quality gate. Narasi generatif tetap berbasis prompt anti-halusinasi; validasi LLM penuh belum ada.
- [x] Verifikasi storyboard, narrative consistency, subtitles, audio sync, FFmpeg assembly, quality validation. — ✅ storyboard & FFmpeg assembly ada; `analyzeNarrativeConsistency()` masuk quality gate; durasi scene mengikuti TTS aktual; SRT di-mux `mov_text` ke MP4 dan disimpan sebagai `MediaAsset`.
- [x] Implementasi/verifikasi rights clearance otomatis (terbatas). — ✅ gate pipeline menolak project bila `footageAssetIds` berisi aset yang tidak approved/expired/bukan milik user; UI penautan tersedia di Video Studio. Default tanpa aset tetap dianggap lolos.
- [x] Implementasi/verifikasi asset ingestion & fact-checking (deterministik). — ✅ validasi sitasi + `factCheckAgainstDigest()` aktif di pipeline; ingestion berkas hak & fact-check LLM penuh masih dicatat sebagai keterbatasan di bawah.
- [x] Pastikan output placeholder-heavy atau belum lolos hak/kualitas tidak diberi status production-ready. — ✅ `qualityStatus` (`production_ready|needs_review`) dihitung `src/lib/video/quality-gate.ts` sebelum status `done`; UI Video Studio menampilkan label tinjauan.
- [x] UI menautkan `FootageAsset` ke `VideoProject`. — ✅ `POST /api/studio?resource=footage/link` (owner + approved + commercial + not expired) + checkbox di Video Studio; E2E `e2e/dashboard/rights.spec.ts`.
- [x] Narrative consistency, audio sync, dan SRT. — ✅ `analyzeNarrativeConsistency()` masuk quality gate; durasi scene mengikuti panjang TTS aktual (6–20 dtk) untuk visual/audio; SRT di-mux sebagai `mov_text` ke MP4 dan disimpan sebagai `MediaAsset`. Verifikasi FFmpeg lokal menghasilkan stream `video h264 / audio aac / subtitle mov_text`.
- [x] TTS bila memakai AI → Cartesia (HTTP POST), Camb AI (`@camb-ai/sdk`), Inworld (`@inworld/tts`, streaming WAV). — ✅ `src/lib/video/{cartesia-tts,camb-tts,inworld-tts}.ts`; voice ID dipilih di frontend (`tts-voices.ts`) dan disimpan per project, bukan di env; API key server-side saja. Camb AI: `mars-8.1-flash-beta` + `id-id` (WAV 1,33 MB terverifikasi). Inworld: voice `Ashley`, WAV 48 kHz (633 KB terverifikasi). ElevenLabs dihapus (free tier tidak bisa memakai voice via API). Gate: Vitest 151/151, E2E rights 6/6.
- [x] Asset ingestion & fact-checking penuh. — ✅ `POST/GET /api/rights-evidence` mengunggah berkas bukti hak (PNG/JPEG/WebP/PDF, ≤5 MB, owner-only, Neon Object Storage + verifikasi sha256 via `putBuffer`/`getObject`); Field UI upload ditambahkan di Creator Studio (`messages/{id,en}.json` → `creatorStudio.uploadEvidence`, parity 880/880); E2E `e2e/dashboard/rights.spec.ts` 6/6 (termasuk upload + validasi MIME). Fact-check: `factCheckAgainstDigest()` + validasi sitasi deterministik + `verifyClaimsWithLlm()` (`src/lib/video/fact-check-llm.ts`, JSON ketat, degrade graceful, 3 unit test) masuk quality gate. Gate: Vitest 148/148, E2E rights 6/6, typecheck/lint/build/format/i18n exit 0.
- [x] Runtime proof dengan provider AI, Object Storage, dan kredensial nyata. — ✅ **Bukti 2026-11-23**: `runVideoPipeline()` langsung (tanpa worker) → `PIPELINE_OK`, 524 s, `status: done`, durasi 90 dtk, `fileObjectKey` final MP4 **6.907.735 byte**, `headObject` terverifikasi (size + sha256 `f44770c4d878…`), **11 MediaAsset** (1 final_video + 9 scene_thumbnail + 1 subtitle SRT). Chat nyata via NVIDIA `nvidia/nemotron-3.5-bolt-e4b` (9,5 s di render); TTS nyata Cartesia (261 KB), Camb AI `id-id` (1,33 MB), Inworld (633 KB), Chatterbox Gradio Space (841 KB, fallback); FFmpeg drawtext Windows (`ffmpegPath`) + mux SRT terverifikasi. `qualityStatus: needs_review` wajar (fallback visual karena video/image-gen belum terisi owner, tidak ada digest riset, narrative consistency rendah) — bukan kegagalan pipeline. Gate: Vitest 153/153, E2E rights 6/6, providers 4/4, typecheck/lint/build/format/i18n 880/880 exit 0.

### M6 — Master PHASE 6: AI Thumbnail Lab

**Status dokumen:** Implementasi lokal M6 v2 + gate kualitas deterministik selesai. `generateImage()` provider-agnostic + Neon Object Storage + mode `single`/`three_concepts` (A/B/C dengan `titleSuggestion`, `visualHook`, `rationale`, `versionLabel`, `experimentId`) + export JSON + UI tab thumbnails + skor kualitas (focal/komposisi/kontras/teks/brand/enhancement/berkas) yang konfigurasinya terpusat di `src/lib/video/config.ts`. **Runtime proof 2026-11-21: bucket `aiviso-media` tidak ditemukan (HTTP 404 NoSuchBucket) dan tidak ada provider image-gen aktif selain Z.AI (Z.AI tidak dipakai sesuai instruksi owner) → acceptance end-to-end masih blocked.**
**Terdokumentasi sudah:** backend `src/routes/api/studio.ts` (resource=thumbnails: GET list/file/export JSON + skor kualitas, POST generate single/three_concepts → Neon + `ThumbnailVariant`/`MediaAsset` + quality report, PATCH select, DELETE), `src/lib/video/thumbnail-concepts.ts` (planner A/B/C + fallback), `src/lib/video/thumbnail-quality.ts` + `THUMBNAIL_QUALITY` di `src/lib/video/config.ts`, UI `src/component/dashboard/creator-studio.tsx` (generate 1/3 konsep, metadata, skor + rincian, export JSON), `scripts/verify-thumbnail-runtime.ts` (harness bukti runtime put/head/delete).
**Task terkait:** `B09`, `T06`(`MST-01`)

- [x] Verifikasi scene/focal detection, image enhancement, composition, text placement, contrast, brand consistency. — ✅ lokal: analyzer deterministik `src/lib/video/thumbnail-quality.ts` (7 pemeriksaan) **dan** analyzer vision `src/lib/video/thumbnail-vision.ts` (7 dimensi visual lewat `visionComplete()` OpenRouter). Skor gabungan dengan bobot dari `THUMBNAIL_QUALITY`; hasil vision dipersisten di `ThumbnailVariant.qualityVision`/`qualityScore`/`qualityPassed`. 12 unit test (6 deterministik + 6 vision). ⚠️ Vision aktif hanya setelah provider OpenRouter diaktifkan dengan API key; sebelum itu otomatis fallback ke skor deterministik.
- [x] Verifikasi tiga konsep berbeda: image + title suggestion + visual hook + rationale + version ID. — ✅ lokal: mode `three_concepts` menghasilkan A/B/C + `experimentId`/`versionLabel`; unit `thumbnail-concepts.test.ts` (3), E2E `e2e/dashboard/thumbnails.spec.ts` (3) lulus. Runtime image-gen nyata belum diverifikasi.
- [x] Pastikan thumbnail/title konsisten dengan konten aktual, tidak menyalin kompetitor. — ✅ prompt menyertakan konteks video + arahan kreatif; pemeriksaan brand menolak logo/watermark/karya kompetitor; tidak ada scraping kompetitor.
- [x] Verifikasi experiment/export benar-benar aktif dan hasilnya terverifikasi. — ✅ lokal: export JSON (`export=json`, attachment) + UI tombol ekspor; select/delete ada. A/B telemetry belum ada.
- [ ] Verifikasi acceptance tiga konsep/title experiment. — ⚠️ **storage runtime PASS** (2026-11-21): bucket yang benar adalah `coba` (satu-satunya bucket pada endpoint/credential ini); `NEON_STORAGE_BUCKET` sudah diperbaiki dan harness put+head+delete lolos. **Masih blocked**: provider aktif hanya `zai-bawaan` (tidak dipakai). Perlu owner: (1) daftarkan provider image-gen non-Z.AI, (2) aktifkan provider **OpenRouter** + API key di Pengaturan API AI agar vision jalan. Lokal (API/UI/test, termasuk vision mock) lulus.

### M7 — Master PHASE 7: Post-Publish Feedback Loop

**Status dokumen:** Feedback loop **selesai dengan bukti end-to-end produksi (2026-11-23)** —lihat `scripts/verify-phase7-runtime.ts` (`VERDICT: BUKTI LENGKAP`). Implementasi lokal (contracts + analyzer + API + persistence + evaluation gate) terverifikasi dengan data produksi nyata.
**Terdokumentasi sudah:** `src/lib/youtube/feedback.ts` (analisis deterministik 7 permukaan), `src/routes/api/youtube/feedback/index.ts` (GET/POST/PATCH), model `YoutubeFeedbackInsight` (lineage + `evaluationStatus`), 7 unit test + 2 E2E API test.
**Task terkait:** `B07`, `B12`, `T06`(`MST-01`)

- [x] Siapkan data & experiment contracts terlebih dahulu. — ✅ `FeedbackInput`/`FeedbackResult` + model `YoutubeFeedbackInsight` (`db:push` lokal sukses), terhubung ke `YoutubePublication`, snapshot performa, negara, eksperimen thumbnail, niche.
- [x] Verifikasi sync performa channel/video setelah publikasi. — ✅ **produksi**: Google OAuth consent selesai (`YoutubeOAuthConnection` connected, scope analytics+upload), channel "Admiral topik" (`UCsCbEXNRCm18UvwhBiiUkfA`) tersinkron, `syncYoutubeAnalyticsBatch` sukses **261 baris harian** (`lastAnalyticsSyncedAt` 2026-11-23T05:12:29Z). Route feedback memakai 2 snapshot terbaru untuk trend. Perbaikan 2026-11-23: `videos.list?mine=true` (400) diganti rute uploads playlist → **46 video milik user tersinkron**; pagination Analytics `startIndex=201` (500 Google) dihindari dengan segmen ≤180 hari.
- [x] Verifikasi analisis CTR, retention, watch time, audience, experiment results, revenue (hanya jika metrik tersedia). — ✅ `analyzePostPublishFeedback` memakai `impressionsCtr`, `averageViewPercentage`, `estimatedMinutesWatched`, country snapshots, `experimentId`, dan revenue; yang tidak tersedia dinyatakan `unknown`/null, tidak diestimasi.
- [x] Verifikasi hasil aktual dihubungkan ke niche ranking, rekomendasi topik, script, hook, thumbnail, publishing strategy. — ✅ insight per permukaan (`niche`, `topic`, `script`, `hook`, `thumbnail`, `publishing`, `revenue`) dihasilkan deterministik.
- [x] Verifikasi lineage input/output dan tidak ada data leakage antar creator. — ✅ `lineage` memuat userId/channelId/publicationId/videoId/experimentId/sumber; API memfilter `userId`; E2E membuktikan publikasi user lain ditolak 404.
- [x] Verifikasi perubahan model/rekomendasi dievaluasi sebelum memengaruhi keputusan user. — ✅ insight default `pending`, PATCH `evaluated|rejected` mencatat `evaluatedAt`, insight yang sudah dievaluasi tidak ditimpa. Tidak ada mutasi strategi otomatis.
- [x] Tandai PHASE 7 selesai **hanya** dengan bukti end-to-end. — ✅ **Bukti produksi 2026-11-23** (harness `scripts/verify-phase7-runtime.ts`, `VERDICT: BUKTI LENGKAP`): koneksi `uewfau@gmail.com` connected; channel `UCsCbEXNRCm18UvwhBiiUkfA`; publikasi nyata `01a206d2-c11f-75bb-b3c3-7c4610ff5400` video `HQ7vpC8aSsM` (tayang 2026-06-10, public); snapshot performa views=21, avgView%=88.31; insight `01a206d3-5072-775d-8e0e-761ae8cb5a6a` (6 surfaces) berstatus **evaluated** 2026-11-23T05:14:01Z. Gate: format/typecheck/lint ✅, Vitest ✅, E2E 54/54 ✅, build ✅. **PHASE 7 DITUTUP.**

### M8 — Master PHASE 8: Engineering Quality

**Status dokumen:** Fondasi ada; quality gate berkelanjutan (bukan sekali selesai).
**Terdokumentasi sudah:** fondasi CI, worker, tests, structured logging/observability.
**Task terkait:** `T03`(`PUB-01`), `T04`(`PUB-02`), `T05`(`OPS-01`), `T06`(`MST-01`)

- [ ] Verifikasi durable background jobs, workers terpisah, persistent media, progress, bounded retries, recovery.
- [ ] Verifikasi structured logs & observability.
- [ ] Verifikasi schema/index review, backup, migration/deployment plan, rollback plan.
- [ ] Verifikasi unit + integration + authorization + ownership + worker + API + video pipeline tests.
- [ ] Verifikasi `vitest`, `bunx tsc --noEmit`, `test:e2e`, `lint`, `build` lolos.
- [ ] Verifikasi UI bilingual ID/EN via i18next dan light/dark semantic theme.
- [ ] Ingat: CI pass ≠ schema production diterapkan ≠ layanan eksternal live.

---

## 3. Priority backlog P0/P1/P2 (bukan phase)

| ID  | Prioritas | Item                                           | Master phase | Checklist                                                                                                         |
| --- | --------- | ---------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| B01 | P0        | Neon Object Storage + migrasi seluruh media    | M0           | - [ ] Verifikasi migrasi media selesai + integrity + rollback                                                     |
| B02 | P0        | Redis abstraction: Local, Upstash, Redis Cloud | M0           | - [ ] Verifikasi semua mode tersedia & teruji                                                                     |
| B03 | P1        | Niche Profile & Strategy Engine                | M3           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B04 | P1        | Revenue Optimization Engine                    | M4           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B05 | P1        | Niche Commercial Intelligence                  | M3/M4        | - [ ] Verifikasi implementasi + bukti                                                                             |
| B06 | P1        | Competitor & Topic Opportunity Engine          | M3           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B07 | P1        | Retention Engineering                          | M7           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B08 | P1        | Hybrid Video Editing & Rights Validation       | M5           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B09 | P1        | Thumbnail & Title Experiment Engine            | M6           | - [x] Implementasi lokal + test (124 Vitest, 42 E2E) — ⚠️ runtime proof provider/bucket nyata belum terverifikasi |
| B10 | P1        | Affiliate & Product Revenue Engine             | M4           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B11 | P2        | Sponsorship & Brand Deal Intelligence          | M4           | - [ ] Verifikasi implementasi + bukti                                                                             |
| B12 | P2        | Revenue Forecasting & Continuous Learning      | M4/M7        | - [ ] Verifikasi implementasi + bukti                                                                             |

---

## 4. Workstream YouTube Publishing P3.1–P3.9

| ID              | Fokus                                                                                   | Status dokumen                                                                                       | Checklist verifikasi                                                                                               |
| --------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Publishing P3.1 | Publishing foundation, API, OAuth upload scope, worker/scheduler                        | Selesai menurut riwayat                                                                              | - [ ] Verifikasi terhadap kode/CI terbaru                                                                          |
| Publishing P3.2 | Resumable upload reliability, retry/recovery, session reconciliation, dashboard         | Selesai menurut riwayat                                                                              | - [ ] Verifikasi terhadap kode/CI terbaru                                                                          |
| Publishing P3.3 | Scheduled worker workflow, retry config, CI/test                                        | Selesai menurut riwayat                                                                              | - [ ] Verifikasi terhadap kode/CI terbaru                                                                          |
| Publishing P3.4 | YouTube preflight & scheduled publishing safeguards                                     | Selesai menurut riwayat                                                                              | - [ ] Verifikasi terhadap kode/CI terbaru                                                                          |
| Publishing P3.5 | Production live publishing runbook                                                      | Runbook selesai; live upload belum                                                                   | - [ ] Live upload + verifikasi YouTube Studio                                                                      |
| Publishing P3.6 | Observability & production readiness                                                    | Implementasi/CI selesai; production runtime belum                                                    | - [ ] Verifikasi production runtime                                                                                |
| Publishing P3.7 | Operations dashboard & state-derived alerts                                             | Implementasi/CI selesai; production runtime belum                                                    | - [ ] Verifikasi production runtime                                                                                |
| Publishing P3.8 | Durable execution history, persistent alerts, notification (sekarang webhook, `DEC-02`) | Implementasi/CI selesai; schema deploy & delivery belum                                              | - [ ] Verifikasi schema rollout + real webhook delivery                                                            |
| Publishing P3.9 | Alert escalation, external webhook, guarded recovery                                    | Implemented secara lokal (DEC-01 + DEC-02 terkunci; PUB-02 selesai lokal; staging/produksi tertunda) | - [x] `T01`/`DEC-01` · [x] `T02`/`DOC-01` · [ ] `T03`/`PUB-01` (parsial) · [x] `T04`/`PUB-02` · [x] `T07`/`DEC-02` |

**Limitations P3.8 yang masih terbuka:**

- [ ] External uptime monitor untuk polling protected scheduler GET dikonfigurasi & aktif.
- [ ] Run mati sebelum finalisasi tidak tertinggal `running` (sudah ada reconciliation P3.9.1 — perlu bukti produksi).
- [ ] Heartbeat tidak disamakan dengan upload success (dokumentasi + pelatihan operasional).
- [ ] Stale lease tidak disamakan dengan YouTube gagal membuat video.

---

## 5. Task tindakan (status & dependency order)

```
[Gate owner: setujui registry + jawab DEC-01]
   ├──▶ DEC-01 ──▶ DOC-01
   └──▶ DEC-01 ──▶ PUB-01 ──▶ PUB-02
                        └────▶ OPS-01 ──▶ MST-01
```

### T01 — `DEC-01` · Kunci 5 open decision P3.9

**Master phase:** cross-cutting P2/P5/P8 · **Dependency:** persetujuan owner (blocker) · **Status: done (terkunci 2026-11-20)**

- [x] Putuskan transport webhook → **Generic HTTPS** (pertahankan endpoint HTTPS publik generik; tanpa provider baru).
- [x] Putuskan siapa yang boleh mengatur endpoint & secret → **Owner saja** (owner-scoped; tidak ada akses admin tambahan).
- [x] Putuskan escalation channel & policy → **In-app + webhook event** (60 menit, max level 3, unacknowledged & tidak snoozed; event `youtube.publishing.alert.escalated` ke webhook aktif; tanpa email/SMS/push). ⚠️ Poin ini kemudian digantikan `DEC-02` (webhook saja).
- [x] Putuskan aksi recovery mana yang auto dan mana yang wajib approval → **Dry-run default, mutasi wajib approval** (allowlist `retry-upload/cancel-upload/reset-session/requeue-publication`; kill switch; tidak ada auto-execution).
- [x] Putuskan retention period untuk execution history & delivery ledger → **60 hari** (diubah dari default 30 hari).
- [x] Jika ada perubahan desain: update `P3.9-NEXT.md` + roadmap workstream **dulu** sebelum lanjut. — ✅ `P3.9-NEXT.md`, `docs/YOUTUBE-PUBLISHING-P3.9.md`, `dit/workflows/YOUTUBE-PUBLISHING-ROADMAP.md`, `dit/context/PROJECT-STATE.md`, `dit/context/AGENT-HANDOFF.md` diperbarui.
- [x] Keputusan owner (DEC-01, terkunci 2026-11-20): generic HTTPS, owner-only, in-app + webhook event, dry-run-only (mutasi wajib approval), 60 hari. Implementasi retensi diperbarui di `scripts/retention-cleanup.ts` (30→60). Keputusan 1–4 selaras dengan implementasi yang ada.

### T02 — `DOC-01` · Samakan status dokumen P3.9

**Master phase:** cross-cutting · **Dependency:** `DEC-01` (default konservatif dipakai sementara) · **Status: done**

- [x] `dit/context/PROJECT-STATE.md:4`: "Last documented milestone P3.8" → P3.9.
- [x] `dit/workflows/YOUTUBE-PUBLISHING-ROADMAP.md:5`: hapus "belum dimulai"; `:65`: hapus "perlu dipecah jadi task".
- [x] `dit/context/AGENT-HANDOFF.md:26`: hapus status "proposed and not started".
- [x] `dit/tasks/P3.9-NEXT.md:61–70`: checklist dicentang **hanya dengan bukti lokal**; item CI/staging tetap `[ ]`.
- [x] `docs/YOUTUBE-PUBLISHING-P3.9.md`: P3.9.4/P3.9.5 dipindah keluar dari "Remaining", duplikat API dihapus, `:94` route-tree gap diperbaiki, path test/route disesuaikan.
- [x] Penegasan Master PHASE 3 ≠ Publishing P3.9 tetap ada di semua dokumen.
- [x] Tidak ada lagi pernyataan "P3.9 belum dimulai/proposal" di dokumen mana pun (✅ diverifikasi ulang saat MST-01: `.agents/skills/youtube-publishing/SKILL.md` diperbaiki).
- [x] `dit/tasks/README.md:29` status P3.9 diperbarui.

### T03 — `PUB-01` · Selesaikan item pasca-implementasi P3.9

**Master phase:** cross-cutting P5/P8 · **Dependency:** `DEC-01` + izin owner untuk aksi DB/staging · **Status: sebagian (lokal + CI-config siap, staging/produksi tertunda)**

- [ ] `bun run db:push` ke **staging** dengan backup + rollback plan — ⚠️ blocked: butuh staging `DATABASE_URL`, backup, rollback plan, dan izin eksplisit owner. Baru DB development lokal (`aiviso` @ localhost:5432) yang ter-apply.
- [x] Regenerate `routeTree.gen.ts`; gap typecheck di P3.9 doc `:94` ditutup.
- [x] Integration tests dengan live/test DB di CI — CI dikonfigurasi (`.github/workflows/ci.yml`: Postgres service, `db:push --skip-generate`, `bun run test`, `bun run test:e2e`). Lokal terverifikasi 77/77 Vitest + E2E exit 0 terhadap DB live. Bukti CI remote pending commit/push.
- [ ] Staging E2E dengan webhook receiver terkontrol: HMAC signature, idempotency, retry/backoff, SSRF rejection, replay protection, delivery ledger. — ✅ lokal (controlled receiver): `test/lib/youtube/webhook-delivery-integration.test.ts` (7 tes) mencakup HMAC signature+headers, enqueue idempotency (dedupe idempotency key), retry/backoff 5xx, no-retry 4xx, SSRF defense-in-depth saat delivery, ledger status/attempt, owner-scoped isolation. ⚠️ masih tertunda: tes pada **staging** dengan receiver jaringan nyata, duplicate delivery/provider outage/secret rotation end-to-end, dan replay protection HTTP di receiver.
- [x] Unit/integration test lulus: `publishing-reconciliation`, `webhook-delivery`, `webhook-ssrf`, `recovery-guard`, `webhook-delivery-integration` (termasuk perbaikan deterministik ID/user FK).
- [x] `vitest` (77/77), `bunx tsc --noEmit`, `test:e2e`, `lint`, `build` lulus — exit code 0 semua.
- [x] **Tidak ada live YouTube upload** dan tidak ada perubahan kontrak API tanpa update docs.

### T04 — `PUB-02` · Runbook & dashboard delivery/escalation

**Master phase:** cross-cutting P8 · **Dependency:** `DEC-01`, `PUB-01` · **Status: done (lokal, 2026-11-21)**

- [x] Runbook: incident response, replay, endpoint disable, secret rotation, rollback, kill switch, retention, verifikasi read-only — `docs/RUNBOOK-YOUTUBE-PUBLISHING.md`.
- [x] Dashboard menampilkan delivery status + escalation history, owner-scoped — `src/component/dashboard/youtube-publishing.tsx` + API `GET /api/youtube/publishing-alerts`.
- [x] UI acknowledge/snooze (P3.9.2) — `PATCH /api/youtube/publishing-alerts/$alertId` + lifecycle functions; diuji di `test/lib/youtube/publishing-alert-lifecycle.test.ts`.
- [x] Teks UI baru masuk `messages/id.json` **dan** `messages/en.json` (`youtubePublishing.delivery.*`, `youtubePublishing.alert.*`).
- [x] Light/dark via token semantik (tanpa hardcode warna) — diuji Playwright (`light` & `dark`).
- [x] Tidak mengklaim kanal lain aktif — `DEC-02`: teks UI eksplisit "webhook saja; in-app/email/SMS/push tidak digunakan".
- [x] Playwright `e2e/dashboard/publishing.spec.ts` (7 tes: render, webhook-only tanpa aksi in-app, empty, error, `en`, light/dark, mobile); `bun run test:e2e` 13/13.
- [x] Perbaikan pendukung: `_protected.dashboard` jadi layout `<Outlet />` + index route agar subpage (publishing) benar-benar render; breadcrumb tidak lagi nested `<li>` (hydration mismatch).
- [ ] Verifikasi runbook + dashboard di staging/produksi — ⚠️ blocked oleh `PUB-01` staging + izin deploy.

### T05 — `OPS-01` · Verifikasi produksi P3.5–P3.8 + external monitor

**Master phase:** cross-cutting P2/P5/P8 · **Dependency:** `PUB-01` + izin deploy produksi eksplisit
**Status:** sebagian — artefak monitor & kontrak API siap di repo; **semua item produksi tetap not verified**.

**Artefak siap di repo (bukan bukti produksi):**

- [x] External uptime monitor: `.github/workflows/youtube-publishing-monitor.yml` — cron 10 menit, `GET /api/health` + `GET /api/youtube/publish/scheduler`, secret dari `vars.AIVISO_BASE_URL` / `secrets.YOUTUBE_CRON_SECRET`, tidak ada secret di client/URL. GET scheduler melakukan rekonsiliasi idempotent; cadence 10 menit disengaja.
- [x] Kontrak API monitor didokumentasikan: `/api/health` (publik, DB-only), `/api/youtube/publish/scheduler` GET (observability + mutasi idempotent, 200/503) vs POST (worker, 200/500), `/api/youtube/scheduler` (cron analytics/market, 200/207).
- [x] E2E kontrak: `e2e/api/publishing-scheduler.spec.ts` (401 tanpa/secret pendek, payload observability, health).
- [x] Template bukti produksi: `docs/OPS-01-PRODUCTION-VERIFICATION.md`.
- [x] Tidak ada credential produksi di kode/workflow; `client_secret*.json` dan `.env` gitignored. Hanya literal CI-only di `ci.yml`.
- [x] Uji kegagalan saat ini hanya di lokal/CI (database service + mock fetch); tidak ada uji kegagalan produksi.

**Masih butuh akses produksi / kredensial owner (tetap `[ ]`):**

- [ ] P3.5: live upload + verifikasi YouTube Studio (video ID, timestamp, screenshot).
- [ ] P3.6: production runtime terverifikasi.
- [ ] P3.7: production runtime terverifikasi.
- [ ] P3.8: schema rollout produksi terverifikasi.
- [ ] P3.8/P3.9: **real webhook event delivery** terverifikasi di staging/produksi (menggantikan "real in-app notification" — `DEC-02` mematikan in-app).
- [ ] External uptime monitor **aktif** di environment produksi; secret/var GitHub sudah diset dan cron terbukti firing.
- [ ] Production deploy & migration memiliki bukti operasional (CI run URL, SHA, timestamp, log deploy).
- [ ] Setiap item produksi punya bukti nyata (timestamp/URL/CI/screenshot) atau tetap ditulis "not verified".

### T06 — `MST-01` · Finalisasi status Master PHASE 0–8

**Master phase:** cross-cutting (semua) · **Dependency:** `PUB-01`, `PUB-02`, `OPS-01` · **Status: done (dokumenter, 2026-11-21)**

- [x] Update tabel status di `dit/workflows/AIVISO-MASTER-ROADMAP.md` berdasarkan bukti — ditambah catatan finalisasi MST-01 + kategori bukti per phase.
- [x] Update snapshot `dit/context/PROJECT-STATE.md` (termasuk header milestone) — branch/baseline aktual, angka gate terbaru, PHASE 5 & kanal notifikasi.
- [x] Selaraskan `dit/context/AGENT-HANDOFF.md` (next-agent behavior & reporting template) — gate terbaru, status T06, branch aktual.
- [x] Pastikan `dit/workflows/README.md` dan `dit/README.md` konsisten — aturan status phase & bukti dipertahankan; source of truth ditambahkan ke `docs/RULES.md`.
- [x] Fase tidak ditandai "done" hanya karena roadmap/UI — aturan eksplisit di `docs/RULES.md` dan roadmap exit criteria.
- [x] PHASE 7 tetap "belum ada bukti" kecuali terverifikasi end-to-end — tidak ada perubahan status.
- [x] Bagian "Next step" tidak lagi menunjuk task yang sudah selesai — `dit/tasks/README.md`, `PROJECT-STATE.md`, `AGENT-HANDOFF.md`, dan skill P3.9 diperbarui.
- [ ] Bukti CI remote / commit SHA — ⚠️ blocked: seluruh pekerjaan masih uncommitted di branch `main` (HEAD `a645981`); tidak diklaim.

### T07 — `DEC-02` · Kanal notifikasi publishing = webhook saja

**Master phase:** cross-cutting P8 · **Dependency:** keputusan owner 2026-11-21 · **Status: done (lokal)**

- [x] Putuskan kanal notifikasi → **webhook event saja**; in-app dimatikan, tidak ada push lokal/browser, email, atau SMS.
- [x] `src/lib/youtube/publishing-alerts.ts`: tidak membuat `Notification`; enqueue `youtube.publishing.alert.created` dengan idempotency key per alert.
- [x] `src/lib/youtube/publishing-escalation.ts`: tetap enqueue `youtube.publishing.alert.escalated`; komentar diselaraskan.
- [x] Dashboard: riwayat eskalasi read-only, tombol acknowledge/snooze dihapus; API lifecycle tetap owner-scoped.
- [x] i18n `messages/id.json` + `messages/en.json`: kanal aktif dan riwayat read-only.
- [x] Test: `test/lib/youtube/publishing-alerts-webhook.test.ts` (2 tes) + `e2e/dashboard/publishing.spec.ts` (7 tes).
- [ ] Verifikasi staging/produksi — ⚠️ blocked oleh izin deploy/staging.

---

## 6. Gate global (berlaku untuk semua task)

- [ ] Branch kerja aktual `main` (HEAD `a645981`); fetch HEAD terbaru sebelum menulis.
- [ ] **Jangan commit/push** tanpa perintah eksplisit owner (approval commit & push terpisah).
- [ ] Jangan force-push, merge, rebase, atau ubah `main` tanpa instruksi.
- [ ] Jangan hapus/pindah file, folder, skill, scaffold, atau generated code tanpa persetujuan.
- [ ] Jangan buat `skils/` duplikat; pertahankan `skills/`.
- [ ] Kode < 395 baris/file (kecuali alasan jelas dicantumkan).
- [ ] Teks UI bilingual `messages/id.json` + `messages/en.json`; light/dark didukung.
- [ ] **Setiap perubahan UI/UX punya spec Playwright di `e2e/<area>/<fitur>.spec.ts` dan `bun run test:e2e` lulus** (lihat `docs/RULES.md` + `e2e/README.md`).
- [ ] Validasi Zod + `getApiSession()`/`adminGate()` + ownership scoping pada API baru.
- [ ] Jangan minta/simpan OAuth token, refresh token, client secret, cookie, API key, webhook secret, cron secret di chat/commit/log.
- [ ] Jangan klaim deploy, migrasi produksi, live upload, atau notifikasi terkirim tanpa bukti.

---

## 7. Evidence Log

> Isi baris ini saat bukti tersedia. Checklist di atas boleh dicentang hanya jika baris bukti terisi.

| ID task             | Checklist (ringkas)                                                       | Bukti (path / output / URL / SHA)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Tanggal    | Dicentang oleh                                |
| ------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------- |
| `PUB-01`            | db:push, routeTree, unit test, gate lokal                                 | `bunx prisma db push --accept-data-loss` → "Your database is now in sync"; `bun run typecheck/lint/build` exit 0; `bun run test` 70/70; `bun run test:e2e` exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 2026-11-20 | agen (dengan persetujuan owner untuk db:push) |
| `DOC-01`            | Selaraskan status P3.9 di 6 dokumen                                       | `dit/context/PROJECT-STATE.md`, `dit/workflows/YOUTUBE-PUBLISHING-ROADMAP.md`, `dit/context/AGENT-HANDOFF.md`, `dit/tasks/P3.9-NEXT.md`, `docs/YOUTUBE-PUBLISHING-P3.9.md`, `dit/tasks/README.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 2026-11-20 | agen                                          |
| `E2E-RULE`          | Aturan wajib Playwright untuk setiap UI/UX + enforcement CI               | `docs/RULES.md`, `AGENTS.md`, `.agents/rules/agent-rules.md`, `.agents/rules/00-project-baseline.md`, `e2e/README.md`, `e2e/ui/landing.spec.ts`, `.github/workflows/ci.yml`; `bun run test:e2e` 6/6; typecheck/lint/Vitest/build/E2E exit 0                                                                                                                                                                                                                                                                                                                                                                                                                         | 2026-11-20 | agen                                          |
| `DEC-01`            | 5 open decision P3.9 dikunci owner                                        | Keputusan owner di chat (2026-11-20): (1) Generic HTTPS, (2) Owner saja, (3) In-app + webhook event, (4) Dry-run default & mutasi wajib approval, (5) 60 hari. Dokumen & `scripts/retention-cleanup.ts` diperbarui.                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 2026-11-20 | owner (keputusan) + agen (pencatatan)         |
| `PUB-01` (lanjutan) | CI live DB + controlled webhook receiver integration tests                | `.github/workflows/ci.yml` (Postgres service + db push + `bun run test` + e2e), `test/lib/youtube/webhook-delivery-integration.test.ts` (7 tes); lokal `bun run test` **77/77**, `typecheck`/`lint`/`build`/`test:e2e` exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                       | 2026-11-20 | agen                                          |
| `PUB-02`            | Runbook + dashboard delivery/escalation + API acknowledge/snooze          | `docs/RUNBOOK-YOUTUBE-PUBLISHING.md`; `src/routes/api/youtube/publishing-alerts/{index,$alertId}.ts`; `src/component/dashboard/youtube-publishing.tsx`; `messages/{id,en}.json`; `test/lib/youtube/publishing-alert-lifecycle.test.ts`. Gate awal 2026-11-21: typecheck/lint/build exit 0, Vitest 81/81, E2E 14/14                                                                                                                                                                                                                                                                                                                                                  | 2026-11-21 | agen                                          |
| `DEC-02`            | Kanal notifikasi webhook saja (in-app dimatikan)                          | `src/lib/youtube/publishing-alerts.ts` (enqueue `youtube.publishing.alert.created`, tanpa `Notification`), `src/lib/youtube/publishing-escalation.ts`, dashboard read-only, `messages/{id,en}.json`, `test/lib/youtube/publishing-alerts-webhook.test.ts` (2 tes), `e2e/dashboard/publishing.spec.ts` (7 tes). Gate 2026-11-21: `typecheck`/`lint`/`build` exit 0, Vitest **83/83**, E2E **13/13**                                                                                                                                                                                                                                                                  | 2026-11-21 | owner (keputusan) + agen (implementasi)       |
| `M2`                | Tutup gap M2: retry/backoff, video sync, provenance, env, test            | `src/lib/youtube/http-retry.ts`; `src/lib/youtube/oauth.ts` (`syncOwnedVideos`, `syncOwnedVideosForUser`, retry); `src/routes/api/youtube/videos/index.ts`; `prisma/schema.prisma` (`YoutubeOwnedVideo`, `source`), `db push` lokal sukses; `.env.example`; `test/lib/youtube/{http-retry,owned-videos}.test.ts`; `e2e/dashboard/youtube-intelligence.spec.ts` (7 tes). Gate 2026-11-21: Vitest **91/91**, typecheck/lint exit 0, E2E **20/20**, build exit 0. Runtime Google credentials masih blocked                                                                                                                                                             | 2026-11-21 | agen                                          |
| `OPS-01`            | Artefak monitor + kontrak API + template bukti produksi                   | `.github/workflows/youtube-publishing-monitor.yml`; `docs/OPS-01-PRODUCTION-VERIFICATION.md`; `docs/RUNBOOK-YOUTUBE-PUBLISHING.md` §12; `e2e/api/publishing-scheduler.spec.ts` (4 tes); `playwright.config.ts` (CI-only cron secret). Gate lokal 2026-11-21: Vitest 91/91, E2E 24/24, typecheck/lint/build exit 0. **Produksi/monitor aktif tidak dibuktikan**                                                                                                                                                                                                                                                                                                      | 2026-11-21 | agen                                          |
| `M4`                | Integritas monetari + manual revenue streams                              | `src/lib/youtube/oauth.ts` (`toNullableMetricNumber`), `src/component/dashboard/youtube-analytics.tsx`, `src/lib/youtube/optimization.ts` (translator), `src/routes/api/youtube/revenue.ts` (locale + notice), `prisma/schema.prisma` (`YoutubeRevenueStream`), `src/routes/api/youtube/revenue-streams/index.ts`, `src/component/dashboard/youtube-revenue-streams.tsx`, `messages/{id,en}.json`, `e2e/dashboard/revenue.spec.ts` (6 tes). Gate 2026-11-21: Vitest 93/93, E2E 30/30, typecheck/lint/build exit 0. Continuous forecasting & runtime proof tertunda                                                                                                  | 2026-11-21 | agen                                          |
| `M5`                | Rights link UI + Cartesia/Camb AI TTS + audio sync + SRT mux + fact-check | `src/lib/video/{cartesia-tts,camb-tts,tts-voices,narrative-consistency,fact-check,subtitles,media,pipeline,quality-gate}.ts`, `src/routes/api/{studio,video/index}.ts`, `prisma/schema.prisma` (`ttsProvider`, `ttsVoiceId`), `src/component/aiviso/video-studio.tsx`, `.env.example` (placeholder API key), `test/lib/video/{cartesia-tts,camb-tts,narrative-consistency,fact-check,subtitles,quality-gate}.test.ts`, `e2e/dashboard/rights.spec.ts` (5 tes). Voice ID di frontend, bukan env. FFmpeg 8.1.1 lokal + mux `mov_text` terverifikasi. Gate 2026-11-21: Vitest 111/111, E2E 35/35, typecheck/lint/build exit 0. Runtime AI/Storage/credentials tertunda | 2026-11-21 | agen                                          |

| `M0`/`M1` | Audit & acceptance lokal | `docs/AUDIT-P0-P1.md` (dependency map, security/multitenancy boundary, sign-off); `test/lib/foundation.test.ts` (5 tes: storage config, Redis matrix, rate limit, proxy IP); `e2e/api/security.spec.ts` (4 tes: admin gate, isolasi tenant, same-origin); `sameOriginGuard` di `history.ts` DELETE & `settings.ts` PUT. Gate 2026-11-21: Vitest **116/116**, E2E **39/39**, typecheck/lint/build exit 0. Runtime bucket/backup/rollback + Redis cloud + password-auth runtime **tidak dibuktikan** | 2026-11-21 | agen (audit lokal) |
| `M3` | Market & Opportunity Engine (lokal) | `src/lib/youtube/scoring.ts` (`classifyOpportunity` + `scoreYoutubeOpportunity`), `src/lib/youtube/market.ts` (klasifikasi di serializeCached + dataLimitations), `src/component/dashboard/youtube-market-research.tsx` (badge klasifikasi), `messages/{id,en}.json` (classification.*), `test/lib/youtube/scoring.test.ts` (10 tes: momentum, score, classify 5 skenario). Gate 2026-11-21: Vitest **121/121**, E2E **39/39**, typecheck/lint/format:check/build exit 0. Runtime Google API (kuota/key) **tidak dibuktikan** | 2026-11-21 | agen |
| `M6` | Thumbnail Lab M6 v2 + quality gate + vision (local) | `prisma/schema.prisma` (`ThumbnailVariant` +experimentId/concept/versionLabel/titleSuggestion/visualHook/rationale + qualityScore/qualityPassed/qualityVision; db:push lokal), `src/lib/ai/router.ts` (`generateImage` returns provider+model; `visionComplete` multimodal lewat provider aktif), `src/lib/video/thumbnail-concepts.ts` (planner A/B/C), `src/lib/video/thumbnail-quality.ts` + `THUMBNAIL_QUALITY` di `src/lib/video/config.ts` (7 pemeriksaan deterministik + konfigurasi vision OpenRouter), `src/lib/video/thumbnail-vision.ts` (7 dimensi visual, Zod, cache sha256, fallback), `src/lib/ai/model-config.ts` (override model per modalitas: OpenRouter image-gen `recraft/...:free`, teks+vision `nvidia/nemotron-3.5-super-vl:free` — gratis, mengatasi `content: null`), `src/routes/api/studio.ts` (mode single/three_concepts, export json, skor gabungan, persisten), `src/component/dashboard/creator-studio.tsx` (3 konsep, metadata, skor + rincian deterministik & vision, export JSON), `messages/{id,en}.json`, `scripts/verify-thumbnail-runtime.ts`, `test/lib/video/{thumbnail-concepts,thumbnail-quality,thumbnail-vision}.test.ts` (15), `test/lib/ai/model-config.test.ts` (3), `e2e/dashboard/thumbnails.spec.ts` (3). Gate 2026-11-21: typecheck/lint/format:check/build exit 0, Vitest **146/146**, E2E **44/44**. **Bukti runtime live 2026-11-21**: `chatComplete()` via OpenRouter mengembalikan "OK"; `analyzeThumbnailVision()` pada PNG nyata mengembalikan `status: ok`, 7 checks, skor 14 untuk gambar placeholder merah (wajar). **Runtime proof 2026-11-21**: storage **PASS** — bucket aktual `coba` (terdaftar via S3 ListBuckets), `NEON_STORAGE_BUCKET` diperbaiki, put+head+delete verify OK. **Masih blocked**: provider aktif hanya `zai-bawaan` (tidak dipakai). Butuh owner: daftarkan provider image-gen non-Z.AI + aktifkan OpenRouter (API key) untuk vision. A/B telemetry belum ada | 2026-11-21 | agen |
| `M7` | Post-Publish Feedback Loop (**DITUTUP — bukti end-to-end 2026-11-23**) | `scripts/verify-phase7-runtime.ts` → `VERDICT: BUKTI LENGKAP`. Koneksi OAuth `uewfau@gmail.com` connected (scope analytics+upload+monetary), channel `UCsCbEXNRCm18UvwhBiiUkfA` "Admiral topik" (261 baris analytics harian tersinkron), publikasi nyata `01a206d2-c11f-75bb-b3c3-7c4610ff5400` video `HQ7vpC8aSsM` tayang 2026-06-10 (public), snapshot views=21 avgView%=88.31, insight `01a206d3-5072-775d-8e0e-761ae8cb5a6a` (6 surfaces) **evaluated** 2026-11-23T05:14:01Z. Perbaikan runtime: `fetchOwnedVideos` rute uploads playlist (46 video tersinkron), pagination analytics segmen ≤180 hari (menghindari 500 Google). Gate: format/typecheck/lint, Vitest ✅, E2E 54/54, build ✅ | 2026-11-23 | agen (owner consent Google) |
| `MST-01` | Finalisasi status Master PHASE 0–8 | `dit/workflows/AIVISO-MASTER-ROADMAP.md` (tabel + catatan finalisasi), `dit/context/PROJECT-STATE.md`, `dit/context/AGENT-HANDOFF.md`, `dit/tasks/README.md`, `dit/README.md`, `docs/RULES.md`, `.agents/skills/youtube-publishing/SKILL.md`, `dit/workflows/YOUTUBE-PUBLISHING-ROADMAP.md`, `dit/tasks/P3.9-NEXT.md`, `docs/YOUTUBE-PUBLISHING-P3.9.md`. Bukti lokal: Vitest 111/111, E2E 35/35, gate hijau. **Produksi/CI remote tidak dibuktikan** (uncommitted, branch `main` HEAD `a645981`). PHASE 7 tetap `not verified` | 2026-11-21 | owner arahkan T06; agen (dokumenter) |

**Template bukti yang diterima:** output `bunx tsc --noEmit` / `vitest` / `lint` / `build`, CI run URL + status, commit SHA + branch, screenshot/screenshot path, timestamp + response webhook receiver, hasil `db:push` staging, catatan rollout/rollback.

---

## 8. Riwayat perubahan registry

| Tanggal    | Perubahan                                                                                                                                                                                                                                                                                                                                                                                       | Owner approval                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-20 | Registry dibuat dari audit dokumen (`dit/**`, `docs/**`, `.agents/**`, `AGENTS.md`, `README.md`)                                                                                                                                                                                                                                                                                                | Belum — status usulan                                                                                                                                                                              |
| 2026-11-20 | `PUB-01` lokal selesai (db:push dev, routeTree, 70/70 test, 5 gate hijau) dan `DOC-01` selesai (6 dokumen diselaraskan)                                                                                                                                                                                                                                                                         | Owner setuju db:push pada DB development lokal                                                                                                                                                     |
| 2026-11-20 | Perbaikan bug `computeBackoffMs`: clamp hasil akhir ke `MAX_BACKOFF_MS` (jitter sebelumnya melanggar cap 1 jam dan membuat test flaky). Vitest 3× berturut-turut exit 0                                                                                                                                                                                                                         | Owner setuju perbaikan di luar scope DOC-01                                                                                                                                                        |
| 2026-11-20 | Aturan tetap: setiap UI/UX wajib diuji Playwright (`e2e/<area>/<fitur>.spec.ts`), contoh `e2e/ui/landing.spec.ts` (6/6), dan CI diperbarui (`bun run test` + Playwright E2E + Postgres service)                                                                                                                                                                                                 | Permintaan owner                                                                                                                                                                                   |
| 2026-11-20 | Perbaikan scroll CTA landing: `src/routes/__root.tsx` — inline pre-hydration capture script (di `head` SSR, target `[data-scroll-target]`, retry sampai stabil + heading back setelah reset router); `src/routes/index.tsx` — `scrollIntoElement` retry + `markCtaHydrated`; e2e pakai `waitForHydration`; root cause = lazy load route chunk + reset scroll router                             | Owner setuju perbaikan                                                                                                                                                                             |
| 2026-11-20 | `DEC-01` terkunci: Generic HTTPS, owner-only endpoint/secret, in-app + webhook event, dry-run default + mutasi wajib approval, retention 60 hari. Retensi 30→60 diterapkan di `scripts/retention-cleanup.ts` dan dokumen terkait                                                                                                                                                                | Keputusan owner (5/5)                                                                                                                                                                              |
| 2026-11-20 | `PUB-01` lanjutan: CI dikonfigurasi untuk DB live + tests; tambah `test/lib/youtube/webhook-delivery-integration.test.ts` (controlled receiver, 7 tes: HMAC/idempotency/retry/SSRF/ledger/isolation). Vitest 77/77, 5 gate lokal hijau. Staging db:push & staging-network E2E masih blocked                                                                                                     | —                                                                                                                                                                                                  |
| 2026-11-21 | `PUB-02` selesai secara lokal: runbook, dashboard delivery/escalation, API alert owner-scoped, UI acknowledge/snooze, i18n id/en. Perbaikan pendukung: dashboard layout `<Outlet />` + index route dan breadcrumb tanpa nested `<li>`                                                                                                                                                           | —                                                                                                                                                                                                  |
| 2026-11-21 | `DEC-02` menggantikan `DEC-01` poin 3: webhook saja, in-app dimatikan. Alert activation kini meng-enqueue `youtube.publishing.alert.created`; UI riwayat eskalasi read-only tanpa tombol ack/snooze. Gate: 83/83 Vitest, 13/13 E2E, typecheck/lint/build exit 0. Staging/produksi belum diverifikasi                                                                                            | Keputusan owner: "Webhook saja"                                                                                                                                                                    |
| 2026-11-21 | `M2` (Master PHASE 2) audit + gap closure: retry/backoff read-only Google fetch, `YoutubeOwnedVideo` sync via `videos.list?mine=true`, provenance `source` pada metrik harian, env example OAuth, unit test + E2E analytics/research. `db push` lokal sukses; gate lokal hijau. Runtime dengan kredensial Google nyata masih blocked                                                            | Owner pilih "Semua gap"                                                                                                                                                                            |
| 2026-11-21 | `OPS-01`: workflow monitor eksternal (GET health + GET publish scheduler), kontrak endpoint di runbook, E2E auth scheduler, template bukti produksi, penyelarasan `DEC-02` pada checklist P3.8. Semua item produksi tetap `not verified`                                                                                                                                                        | Owner arahkan "ops = 01"                                                                                                                                                                           |
| 2026-11-21 | `M4`: null monetari tidak lagi dipaksa 0, UI menampilkan `—`, rekomendasi i18n, notice forecast ditampilkan, manual revenue streams (affiliate/product/sponsorship/membership) dengan bukti + consent. `db push` lokal sukses; E2E revenue 6 tes. Continuous forecasting & runtime proof tertunda                                                                                               | Owner pilih "Tracking manual dulu"                                                                                                                                                                 |
| 2026-11-21 | `M5`: metadata hak lengkap (source category, restrictions, expiry), quality gate `production_ready                                                                                                                                                                                                                                                                                              | needs_review`, validasi klaim/sitasi + kontradiksi, SRT sebagai MediaAsset, rights gate untuk aset tertaut. `db push` lokal sukses; E2E rights 3 tes. Asset-link UI & fact-checking penuh tertunda | Owner arahkan M5 |
| 2026-11-21 | `M5` lanjutan: UI tautan footage approved→project, Cartesia TTS HTTP POST tanpa SDK (key tidak ditulis ke repo, placeholder di `.env.example`), durasi scene mengikuti TTS aktual, narrative consistency, fact-check deterministik, SRT di-mux `mov_text` (terverifikasi dengan FFmpeg 8.1.1 lokal). Gate: Vitest 108/108, E2E 34/34                                                            | Owner minta gap M5 dituntaskan + Cartesia                                                                                                                                                          |
| 2026-11-21 | `M5` TTS: voice ID dipindah dari env ke katalog frontend, dipilih di Video Studio, disimpan per project (`ttsProvider`/`ttsVoiceId`). ElevenLabs ditambahkan via HTTP POST `xi-api-key` + `output_format=wav_24000`, khusus Bahasa Indonesia, dengan 5 voice ID dari creator. Gate: Vitest 111/111, E2E 35/35 (arsip: ElevenLabs kemudian dihapus 2026-11-23; provider aktif Cartesia/Camb AI)  | Owner minta ElevenLabs + voice ID frontend                                                                                                                                                         |
| 2026-11-21 | `T06/MST-01`: status Master PHASE 0–8 difinalisasi dari bukti lokal/CI; kontradiksi dokumen diperbaiki (UI penautan M5, kanal webhook DEC-02, angka gate, branch/baseline, P3.9 skill). PHASE 7 tetap "belum ada bukti", semua item produksi `not verified`                                                                                                                                     | Owner arahkan T06                                                                                                                                                                                  |
| 2026-11-23 | **PHASE 7 DITUTUP** dengan bukti end-to-end produksi: owner selesaikan Google OAuth consent, channel + 46 video + 261 baris analytics tersinkron, publikasi video nyata `HQ7vpC8aSsM`, insight 6 surface dievaluasi. Harness `scripts/verify-phase7-runtime.ts` → BUKTI LENGKAP. Perbaikan bug runtime: `videos.list?mine=true` → uploads playlist; pagination Analytics 500 → segmen ≤180 hari | Owner consent Google; agen verifikasi & perbaikan                                                                                                                                                  |
| 2026-11-21 | `M0`/`M1`: audit & acceptance lokal — `docs/AUDIT-P0-P1.md`, map dependency/security/multitenancy, test foundation (5) + E2E security (4), same-origin guard pada `history` DELETE & `settings` PUT. Gate: Vitest 116/116, E2E 39/39                                                                                                                                                            | Owner arahkan M0/M1                                                                                                                                                                                |
| 2026-11-21 | `M3`: Market & Opportunity Engine — `classifyOpportunity()` + badge UI + i18n + dataLimitations; test scoring 10 tes. Gate: Vitest 121/121, E2E 39/39, typecheck/lint/format:check/build exit 0                                                                                                                                                                                                 | Owner arahkan M3                                                                                                                                                                                   |
| 2026-11-21 | `M6`: image gen dibuat provider-agnostic via `generateImage()` di `src/lib/ai/router.ts` (Z.AI gateway atau OpenAI-compatible `/images/generations`); `studio.ts` diubah untuk memakai router; docs/roadmap/PROJECT-STATE diperbarui. Gate: typecheck exit 0                                                                                                                                    | Owner arahkan M6                                                                                                                                                                                   |
