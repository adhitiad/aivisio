# AI Providers — NVIDIA NIM & penyimpanan model di database (2026-11-23)

## NVIDIA NIM (selain OpenRouter)

Preset `nvidia` ditambahkan di `src/lib/ai/providers.ts` dengan:

- **Base URL**: `https://integrate.api.nvidia.com/v1` (OpenAI-compatible; `POST /chat/completions`)
- **Auth**: `Authorization: Bearer <NVIDIA_API_KEY>` (API key dari build.nvidia.com)
- **Model ID** (tersimpan di DB `AiProvider.availableModels`):
  - `nvidia/nemotron-3.5-super-vl-120b-a12b` — reasoning/vision-language, 120B total / 12B aktif, konteks 1M. Teks, gambar, video → teks.
  - `stepfun-ai/step-5-preview` — multimodal MoE 600B / 27B aktif, reasoning & tool calling, teks+gambar → teks.
  - `moonshotai/kimi-k3.1-pro` — 2.8T / 104B aktif, agentic coding & finance, teks+gambar+video → teks, konteks 1M.

Sumber: https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b ,
https://build.nvidia.com/stepfun-ai/step-5-preview ,
https://build.nvidia.com/moonshotai/kimi-k3_1-pro .

Semua model diakses lewat endpoint yang sama; beda hanya nilai `model` di body request.

## AI name/id tidak lagi di kode/publik

Sebelumnya nama/ID model (provider key, `model`, override chat/vision) berada di:

- `src/lib/ai/providers.ts` (preset hardcoded),
- `src/lib/ai/model-config.ts` (`MODEL_OVERRIDES`),
- `src/component/aiviso/ai-providers-dialog.tsx` (dialog di area publik).

Sekarang:

- Field baru di tabel `AiProvider`: `chatModel`, `visionModel`, `availableModels` (JSON string array).
- Override dibaca dari DB di `src/lib/ai/router.ts` (`chatModelFor`/`visionModelFor` lokal).
- Semua nama/ID model dikelola di halaman **`/dashboard/providers`** lewat
  `src/component/dashboard/provider-editor.tsx` — klik nama provider di tabel untuk membuka editor.
- Dialog publik `AiProvidersDialog` dan `model-config.ts` dihapus (disetujui owner).

`ensureProviderPresets()` di `src/lib/ai/provider-seed.ts` men-seed preset baru dan
memigrasi override lama (OpenRouter) ke kolom DB saat endpoint `/api/ai-providers` GET dipanggil.

## Catatan keamanan

- Hanya OWNER/ADMIN yang bisa GET/PUT `/api/ai-providers` (`adminGate`).
- API key dienkripsi (`encryptProviderApiKey`) dan hanya ditampilkan sebagai mask.
- Base URL divalidasi (`assertSafeProviderBaseUrl`) — tidak boleh hostname privat/SSRF.

## Verifikasi

- Seed runtime 2026-11-23: `nvidia` masuk DB dengan 3 model ID; OpenRouter ter-migrasi
  (`chatModel`/`visionModel` = `nvidia/nemotron-3.5-super-vl:free`).
- E2E: `e2e/dashboard/providers.spec.ts` (NVIDIA tampil + editor simpan + locale EN).
