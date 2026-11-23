# AI Capabilities — semua AI name/id di protected (2026-11-23)

## Prinsip

Setiap fungsi AI mengambil **provider + model + tool** dari tabel `AiCapability`
yang dikelola di **`/dashboard/providers`** (OWNER/ADMIN). Tidak ada AI yang
tersimpan di area publik, tidak ada fallback diam-diam ke Z.AI.

Fungsi: `chat` (teks), `vision`, `image`, `video`, `tts`, `research`.

## Z.AI dihapus

- `src/lib/zai.ts` dihapus; dependency `z-ai-web-dev-sdk` dihapus dari `package.json`.
- Preset `zai-bawaan` dihapus dari DB & kode.
- Pipeline video tidak lagi memanggil `zai.video/audio/images`; semua lewat
  endpoint OpenAI-compatible dari capability yang dipilih.
- TTS default `custom` (bukan `zai`); bila TTS belum dikonfigurasi, error jelas.

## Input manual

Di editor tiap fungsi, pilih **"Input manual (AI name/id bebas)"**, lalu isi:

- Model / AI name/id
- Tool AI (nama bebas, mis. `nvidia`, `cartesia`, atau nama tool lain)
- Base URL OpenAI-compatible
- API key (terenkripsi di DB, hanya tampil sebagai mask)

Bila tidak ada provider terpilih / tidak ada yang aktif, fungsi terkait mengembalikan
error: `Kapabilitas AI "<nama>" belum dikonfigurasi. Buka /dashboard/providers …`

## Seed awal (tanpa Z.AI)

| Fungsi   | Provider   | Model                                     |
| -------- | ---------- | ----------------------------------------- |
| chat     | openrouter | `nvidia/nemotron-3.5-super-vl:free`       |
| vision   | nvidia     | `nvidia/nemotron-3.5-super-vl-120b-a12b`  |
| image    | nvidia     | `nvidia/nemotron-3.5-super-vl-120b-a12b`  |
| video    | video-ai   | (kosong — diisi owner di tabel provider)  |
| research | nvidia     | `stepfun-ai/step-5-preview`               |
| tts      | cartesia   | `sonic-3.6` (key dari env, disalin ke DB) |

## Tempat meng-update API key (UI)

`/dashboard/providers` → klik **nama provider di tabel** → field **API Key** → ketik → **Simpan**.
Tombol **Hapus key** tersedia bila key sudah ada. Key tersimpan terenkripsi di
`AiProvider.apiKey`, hanya tampil sebagai mask. Tidak ada key di `.env`/kode.

Semua capability menunjuk ke provider (`providerKey`), jadi **satu key per provider**
dipakai banyak fungsi — tidak diisi berulang per fungsi.

## API

- `GET /api/ai-capabilities` — daftar capability + provider (admin).
- `PUT /api/ai-capabilities` — simpan pilihan / input manual (admin, same-origin).

## Catatan video-gen

Sora 2 / Videos API OpenAI sudah di-shutdown (24 Sep 2026) — tidak ada endpoint
video generik standar. Capability `video` sengaja **dikosongkan** dan menunggu
input owner: tool + model + base URL yang benar-benar menyediakan
`POST /videos`, `GET /videos/{id}`, `GET /videos/{id}/content` (atau pola
`/videos/generations` bila provider lain). Pipeline mengikuti pola Sora dan
mengembalikan error jelas bila belum dikonfigurasi — tidak pakai model NVIDIA
vision-language sebagai pengganti video-gen.

## Verifikasi

- Seed: 6 baris AiCapability; `zai-bawaan` = false di DB.
- Semua capability → provider: chat/image/research/vision → NVIDIA NIM, tts → Cartesia, video → Video AI.
- NVIDIA NIM: key masih kosong — owner wajib mengisi di UI tabel provider (source 401).
- Cartesia TTS: key terisi, aktif.
- Video AI: base URL + model + key masih kosong — owner wajib mengisi di UI tabel provider.
- E2E: `e2e/dashboard/capabilities.spec.ts` (2 tes) + `providers.spec.ts` (3 tes).
- Gate: format/check, typecheck, lint, Vitest 144/144, E2E 59/59, build — exit 0.
