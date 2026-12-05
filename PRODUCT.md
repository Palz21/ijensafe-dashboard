Disusun dari brief pengguna; asumsi ditandai [ASUMSI].

# IjenSafe: Konteks Produk

## Ringkasan
IjenSafe adalah sistem peringatan dini gas beracun (SO2, H2S, CO2) untuk kawasan Kawah Ijen berbasis node sensor IoT LoRa bertenaga surya dengan sirene dan lampu peringatan otomatis serta distribusi notifikasi Telegram. Dashboard web ini menjadi layar pemantauan operasional dan kendali uji/pereda sirene bagi petugas dan mitra kawasan.

## Pengguna Utama
1. **Petugas Pos Pengamatan Gunung Ijen (PVMBG):** memantau tren gas 24 jam di ruang kontrol (sering pada malam dan dini hari), memeriksa keandalan tautan LoRa, dan mengonfirmasi peringatan.
2. **Petugas BKSDA & BPBD:** memantau status bahaya kawasan dan rekomendasi akses wisata di lapangan maupun pos koordinasi melalui desktop dan ponsel.
3. **Pengelola Wisata & Penambang Belerang:** mengecek apakah dasar kawah dan jalur pendakian aman diakses atau harus ditutup sementara.
4. **Warga Permukiman Sekitar:** memantau status zona evakuasi dan menerima peringatan Telegram bila terjadi semburan gas.

## Pekerjaan Utama yang Diselesaikan Layar Ini
Dalam waktu 2 detik setelah membuka layar, pengguna harus bisa menjawab:
1. Apakah kawasan aman atau sedang bahaya (AMAN / WASPADA / SIAGA / AWAS)?
2. Titik mana yang terdampak dan gas apa yang memicunya?
3. Apa rekomendasi akses saat ini (buka normal, pembatasan dasar kawah, atau tutup pendakian) serta apakah sirene dan Telegram sudah aktif?

## Konteks Penggunaan
- **Mode Ruang Kontrol (Dini Hari / Malam):** petugas memantau berjam-jam di pos gelap menjelang pendakian dini hari, sehingga dibutuhkan mode gelap netral yang tidak menyilaukan.
- **Mode Lapangan (Siang Hari):** petugas di Paltuding atau jalur pendakian melihat layar ponsel di bawah cahaya matahari langsung, sehingga dibutuhkan mode terang ber-kontras tinggi dengan angka besar dan target sentuh minimal 44x44 px.
- [ASUMSI] Koneksi internet di pos lapangan bisa melambat, sehingga ukuran aset dijaga ringan dan font di-host lokal melalui paket npm.

## Prinsip Produk
1. **Data kedaluwarsa tidak pernah tampak aman:** bila koneksi gateway terputus atau node berhenti mengirim paket, sistem menampilkan status `DATA TERPUTUS` atau `Offline`, bukan `AMAN`.
2. **Rekomendasi sistem bersifat pendamping:** dashboard memberi rekomendasi akses berdasarkan ambang gas terukur, sedangkan keputusan resmi penutupan jalur tetap berada di otoritas berwenang (Pos Pengamatan, BKSDA, BPBD).
3. **Kejujuran sumber data:** sebelum perangkat keras terhubung, seluruh angka bertanda jelas sebagai data simulasi (`MockTelemetryAdapter`).
4. **Ambang batas terverifikasi:** nilai ambang awal mengikuti rujukan paparan kerja dan pedoman kesehatan udara serta wajib disahkan bersama mitra sebelum operasi lapangan.
