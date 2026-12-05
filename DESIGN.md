# IjenSafe: Arah Desain (DESIGN.md)

Reading this as: operational life-safety dashboard (Operate mode) for volcano observatory and disaster officers plus tour operators, in a field-instrument language, dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## Alasan Keputusan Utama (R-31)
- **Mengapa bahasa visual field-instrument (instrumen lapangan):** pengguna mengambil keputusan keselamatan di pos pengamatan dan jalur pendakian, sehingga keterbacaan angka, status bahaya, dan kondisi perangkat lebih utama daripada dekorasi.
- **Mengapa palet abu-abu andesit + biru-hijau air kawah (bukan tema default biru-ungu atau slate-neon):** abu-abu batu andesit memberi latar netral agar warna status gunung api terbaca tanpa bias, sementara biru-hijau air kawah dipakai khusus sebagai aksen interaksi (fokus, elemen terpilih, tombol utama).
- **Mengapa dua mode penuh (Siang & Malam):** operasional Ijen berlangsung 24 jam, mulai dari ruang pos gelap saat pendakian dini hari hingga layar ponsel di bawah sinar matahari siang.
- **Mengapa menonaktifkan template ui-ux-pro-max (`#0F172A` OLED + Fira Code):** kombinasi tersebut adalah gaya generik dark-tech tanpa hubungan dengan konteks vulkanologi dan menyulitkan pemantauan siang hari.
- **Mengapa memakai Lucide Icons:** pengguna secara eksplisit meminta Lucide Icons dalam spesifikasi proyek; seluruh ikon memakai ketebalan garis tunggal (`strokeWidth={2}`) pada ukuran konsisten (16 px / 20 px) tanpa emoji dekoratif.
- **Mengapa Atkinson Hyperlegible Next & Atkinson Hyperlegible Mono:** keluarga huruf ini dirancang khusus untuk membedakan karakter mirip (`0`/`O`, `1`/`l`/`I`) di kondisi cahaya ekstrem, dan versi mono menyediakan angka `tabular-nums` yang rata kolom.
- **Mengapa skema penampang jalur Kawah Ijen sebagai *signature move*:** petugas memahami risiko berdasarkan elevasi (permukiman, Paltuding, Pos Bunder, bibir kawah, dasar kawah) dan arah relay LoRa, bukan sekadar daftar kartu seragam.
- **Mengapa *LevelLadder* 4 segmen sebagai motif identitas:** status bahaya selalu dipasangkan dengan jumlah segmen terisi (1 hingga 4), ikon, dan kata status agar tetap jelas bagi pengguna buta warna maupun di layar redup.

## Sistem Token Warna (Terverifikasi WCAG AA >= 4.5:1 teks, >= 3:1 non-teks)

### Light Mode (Mode Lapangan / Siang)
- Latar utama (`--bg`): `#ECEEEC` (abu-abu batu terang, mengurangi silau putih penuh di luar ruangan)
- Permukaan panel (`--surface`): `#FFFFFF` | Permukaan sekunder (`--surface-2`): `#F5F6F4`
- Garis batas (`--line`): `#C9CDC8` | Garis kuat (`--line-strong`): `#8A918A`
- Teks utama (`--ink`): `#121614` | Sekunder (`--ink-muted`): `#4A524C` | Halus (`--ink-subtle`): `#5F6761`
- Header shell (`--shell`): `#1D2422` | Teks shell (`--on-shell`): `#EEF1EF` | Sekunder (`--on-shell-muted`): `#B9C2BD`
- Aksen interaksi (`--accent`): `#00727A` | Teks di atas aksen (`--on-accent`): `#FFFFFF` | Tint (`--accent-tint`): `#DDF0F0` | Ring fokus (`--focus`): `#00727A`
- Status bahaya (fill / on-fill / fg-on-surface / tint):
  - Aman: `#1E7A3C` / `#FFFFFF` / `#17692F` / `#E3F1E6`
  - Waspada: `#B38900` / `#141000` / `#7A5B00` / `#FDF4CC`
  - Siaga: `#E26A00` / `#1A0B00` / `#A34700` / `#FCE6D3`
  - Awas: `#C21E1E` / `#FFFFFF` / `#B01A1A` / `#FBE1E0`
  - Tanpa data / Offline: `#6B726D` / `#FFFFFF` / `#4A524C` / `#E6E8E6`

### Night Mode (Mode Ruang Kontrol / Dini Hari)
- Latar utama (`--bg`): `#141917` (gelap netral tenang, menghindari `#000000` agar tidak menyilaukan mata di ruang kontrol)
- Permukaan panel (`--surface`): `#1B2120` | Permukaan sekunder (`--surface-2`): `#232A28`
- Garis batas (`--line`): `#333C39` | Garis kuat (`--line-strong`): `#67726D`
- Teks utama (`--ink`): `#E6EAE7` | Sekunder (`--ink-muted`): `#A9B2AD` | Halus (`--ink-subtle`): `#8D9792`
- Header shell (`--shell`): `#0F1312` | Teks shell (`--on-shell`): `#E6EAE7` | Sekunder (`--on-shell-muted`): `#A9B2AD`
- Aksen interaksi (`--accent`): `#4FC3C9` | Teks di atas aksen (`--on-accent`): `#0B1A1B` | Tint (`--accent-tint`): `#163234` | Ring fokus (`--focus`): `#7FD8DC`
- Status bahaya (fill / on-fill / fg-on-surface / tint):
  - Aman: `#2E9E52` / `#06140B` / `#5CCB7E` / `#17301F`
  - Waspada: `#E9C02A` / `#1A1500` / `#F0CD4A` / `#332B0E`
  - Siaga: `#F08A2C` / `#1A0B00` / `#F6A25A` / `#3A2412`
  - Awas: `#C7323A` / `#FFFFFF` / `#FF7A7A` / `#3B1717`
  - Tanpa data / Offline: `#666F6B` / `#FFFFFF` / `#A9B2AD` / `#262D2B`

## Tipografi, Spasi, Radius, dan Elevasi
- **Font UI:** `Atkinson Hyperlegible Next Variable`, fallback `system-ui, sans-serif`.
- **Font angka & waktu:** `Atkinson Hyperlegible Mono Variable`, fallback `ui-monospace, monospace` dengan `font-variant-numeric: tabular-nums`.
- **Skala ukuran:** 12 px (meta sekunder), 14 px (label padat & tabel), 16 px (teks utama), 18-20 px (judul panel), 28-36 px (angka sensor utama), `clamp(2rem, 5vw, 3.5rem)` (kata status global).
- **Radius:** panel `12px`, tombol dan input `8px`, chip status kecil `6px` (tidak membuat semua elemen berbentuk kapsul).
- **Elevasi:** panel duduk rata dengan batas 1 px `--line` tanpa bayangan; bayangan lembut hanya dipakai pada banner darurat dan dialog/drawer konfirmasi agar hierarki tumpukan jelas.
- **Spasi:** kelipatan 4 px (`16px` padding panel mobile, `20px` desktop, `16px-20px` jarak antar panel; bar status global mendapat padding lebih lega sebagai titik fokus utama).

## Gerak (MOTION 2)
Seluruh transisi memakai kurva ease-out dengan durasi maksimal 300 ms, tidak ada loop tak terbatas, dan seluruh animasi non-esensial berhenti di bawah `prefers-reduced-motion: reduce)`:
- **Detak paket LoRa:** garis pendek bergerak satu kali sepanjang jalur link (600 ms ease-out) setiap paket masuk, dan label waktu terakhir terlihat berkedip warna singkat (200 ms) untuk memberi umpan balik telemetri hidup tanpa kebisingan visual.
- **Ekspansi banner darurat:** transisi `grid-template-rows` 0fr ke 1fr (220 ms) agar kemunculan peringatan terasa terstruktur.
- **Transisi warna status & tema:** crossfade warna 200-300 ms saat berpindah mode atau status kawasan.
- **Dialog & panel simulasi:** masuk cepat dengan translasi ringan (200 ms ease-out).
- **Umpan balik tekan:** `active:scale-[0.98]` pada tombol agar interaksi sentuh di ponsel terasa responsif.
