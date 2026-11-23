# AIVISO — arah desain (disetujui pemilik, 2026-11-22)

> **Catatan (R-37):** dokumen ini awalnya ditulis oleh agen sebagai draft. Pemilik telah mengonfirmasi dokumen ini sebagai arah desain final proyek pada 2026-11-22, termasuk palet, tipografi, dan dial. Konfirmasi ini tidak menghapus kewajiban menjalankan filter antislop pada pekerjaan UI berikutnya.

## Identitas

AIVISO adalah studio pertumbuhan YouTube berbahasa Indonesia: riset pasar, strategi niche, skrip/hook, produksi video, dan analitik pasca-publikasi. Antarmukanya adalah **alat kerja Kreator**, bukan toko dan bukan dashboard generik. Satu keputusan yang paling sering diambil pengguna di layar: "apa yang harus saya buat/ubah berikutnya berdasarkan data ini?"

## Kepribadian

Tenang, tajam, ringkas. Tidak berteriak, tidak "ramai", tidak menjanjikan hasil viral. Data ditampilkan apa adanya; yang tidak tersedia ditulis tidak tersedia.

## Mood

Ruang kerja siang hari: terang, rapi, sedikit hangat. Bukan neon, bukan gelap-untuk-terlihat-teknologi.

## Palet (2 core + 1 netral + 1 aksen, R-29)

| Peran  | Warna     | Alasan satu baris                                                             |
| ------ | --------- | ----------------------------------------------------------------------------- |
| Tinta  | `#14161B` | Teks dan struktur; kontras tinggi untuk tabel metrik yang padat.              |
| Kertas | `#F7F5F1` | Latar kerja hangat supaya sesi panjang tidak terasa steril.                   |
| Abu    | `#5B6470` | Teks sekunder dan label; masih memenuhi kontras AA di atas kertas.            |
| Aksen  | `#D97706` | Satu-satunya warna aksen, dipakai hanya pada sinyal pertumbuhan/status aktif. |

Aturan aksen: maksimal satu elemen aksen per layar. Tidak dipakai di semua tombol, ikon, badge, garis, dan glow sekaligus.

## Tipografi (R-06)

- Sans: **Geist Variable** (sudah terpasang di proyek). Alasan: sudah jadi dependensi dan cukup netral untuk tabel analitik yang rapat; bukan pilihan karena "font AI default".
- Mono: **Geist Mono Variable**. Alasan: angka dan ID memerlukan perataan tabular di tabel metrik.
- Tidak ada uppercase dengan tracking lebar, tidak ada monospace sebagai estetika heading.

## Motif identitas

Satu garis horizontal tipis (2px) yang menandai transisi bagian dan status aktif, mengambil bentuk garis dasar grafik. Alasan: mengikat seluruh produk ke ide "garis data", bukan dekorasi acak.

## Dials (Part 3)

- **ENERGY 2** (Seimbang): alat kerja profesional, bukan landing page agresif.
- **RHYTHM 2** (Seimbang dengan beberapa jeda): sebagian besar konsisten, ada beberapa perubahan komposisi di area yang memang berbeda fungsinya.
- **MOTION 1** (Calm): hover state dan transisi ringan saja. Tidak ada pulse tanpa henti, tidak ada parallax.

## Design Read

> Reading this as: alat kerja kreator YouTube berbahasa Indonesia, untuk Kreator yang membaca data dan mengambil keputusan, dengan bahasa visual ruang kerja yang tenang dan tajam, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Yang tidak boleh dipakai default

Gradien ungu-biru, glassmorphism di semua permukaan, pill di semua elemen, glow di semua komponen, grid latar, ikon generik (sparkle/robot/AI orb), emoji dekoratif, angka tanpa sumber, dan CTA generik ("Mulai", "Pelajari lebih lanjut").

---

Status: **disetujui pemilik** (R-37), 2026-11-22. UI yang ada kini berada di bawah arah ini, bukan lagi draft tanpa konfirmasi. Palet, tipografi, dan dial di atas mengikat; perubahan perlu persetujuan pemilik.

Catatan audit 2026-11-21: perbaikan nomor 4 dan 6 dari `anti-slop/audit-001-2026-11-21.md` menyelaraskan warna ke arah ini (satu aksen solid, tanpa gradien). Temuan `anti-slop/audit-002-2026-11-22.md` nomor 2 dan 3 telah diselesaikan pada 2026-11-22 (lihat `anti-slop/fix-003-2026-11-22.md`): logo infinity satu warna solid, tanpa animasi tanpa henti, drift foto dihapus, entrance finite sekali saat masuk dipertahankan.
