# Catatan Audit Fitur dan Responsif

Tanggal pemeriksaan: 11 Desember 2026

## Cakupan yang Diuji

- Halaman pelanggan: peta gerobak, filter status, katalog, dan pencarian menu.
- Portal staf mode pratinjau: kasir cepat, rekap batch, kategori menu, dan tata letak.
- Peta admin: pemilihan koordinat GPS/lokasi shift dan cakupan bounds peta melalui unit test.
- Ukuran viewport staf: 320, 360, 375, 390, 430, 768, dan 1280 px; halaman pelanggan juga diperiksa pada 320 dan 1440 px.
- Seluruh menu admin (`/admin`, `/admin/gerobak`, `/admin/menu`, `/admin/transaksi`, `/admin/laporan`, `/admin/integrasi`) pada 320, 390, dan 1280 px; cek overflow dan animasi saat scroll.

## Temuan dan Perbaikan

1. Pada viewport 320 dan 360 px, kolom grid portal staf mengikuti lebar minimum konten chip kategori yang dapat digulir. Akibatnya dokumen melebar dan navbar/isi tampak tidak sejajar dengan viewport. Kolom grid kini memakai `min-width: 0`; setelah perbaikan, lebar dokumen tidak melampaui viewport dan gutter navbar serta judul halaman sama.
2. Portal staf sebelumnya meminta pilihan titik jual dari daftar lokasi dan shift sempat diblokir bila `home_location_id` tidak tersedia. Gerobak keliling kini dapat memulai shift menggunakan titik basis atau GPS aktif (nearest master point hanya sebagai referensi internal); outlet tetap mengambil nama lokasi database secara read-only. Koordinat mentah dihilangkan dari kartu staf tetapi tetap dikirim ke peta. Otorisasi admin hanya mengatur visibilitas peta, tidak menghentikan shift atau GPS. Transaksi selalu memakai lokasi shift.
3. Peta admin sebelumnya mengandalkan pencocokan nama lokasi dari ranking historis dan hanya meng-fit pin lokasi. Endpoint armada kini mengirim koordinat lokasi shift; marker admin memprioritaskan GPS, lalu lokasi shift, lalu fallback ranking. Bounds peta mencakup posisi gerobak aktif tanpa terus mengubah zoom jika seluruh marker masih terlihat.
4. Uji viewport admin menemukan kontrol pager transaksi melebar pada 320 px. Pager kini menumpuk label jumlah data dan memakai kontrol ringkas di layar sempit.

## Hasil Verifikasi

- Build frontend berhasil. Build masih menampilkan peringatan chunk JavaScript >500 kB dan dynamic import yang tidak efektif; tidak disebabkan perubahan ini.
- 5 tes `backend/test/publicCarts.test.js` lulus.
- 3 tes `frontend/test/adminMap.test.js` lulus.
- Pemeriksaan sintaks backend berhasil.
- Interaksi filter peta dan pencarian menu pelanggan, serta tab mode/kategori portal staf berhasil diuji di browser. Tidak ada horizontal overflow pada ukuran yang dicantumkan.
- Build frontend berhasil. Browser menguji semua menu admin pada 320, 390, dan 1280 px; tidak ada horizontal overflow. Elemen reveal tampil saat digulir ke bawah dan muncul kembali saat digulir ke atas.
- 7 tes `backend/test/staffDaily.test.js` lulus, termasuk lokasi outlet tetap, pemilihan referensi lokasi otomatis saat basis kosong, dan bahwa otorisasi admin tidak menghentikan shift/GPS.
- Suite backend penuh: 41 lulus, 6 gagal, 8 dilewati dari 55 tes. Keenam kegagalan berada di `ai.test.js` saat `pg-mem` menolak konfigurasi presisi kolom `decimal(5,4)`; tes terkait lokasi dan shift lulus.

## Batas Audit dan Catatan Data

- Tampilan admin diuji memakai sesi lokal dan data server pengembangan/mock; pengujian tersebut bukan verifikasi terhadap database produksi. UI staf belum diuji dengan akun staf aktif. Alur API shift/transaksi diuji dengan DB in-memory `pg-mem`.
- Data yang tampil pada peta publik saat pemeriksaan memiliki satu GPS gerobak aktif di luar Batam, walaupun patokannya tertulis di Tiban. Periksa sumber GPS/perangkat atau data uji; perilaku posisi terakhir yang stale tetap dipertahankan sesuai rancangan, dengan penanda GPS stale.

## Audit Tambahan — Dashboard Admin (11 Desember 2026)

### Ekspor transaksi ke spreadsheet utama — audit saja

- Tombol ekspor di dashboard mengambil `GET /admin/transactions/recent` dengan batas 8 transaksi, lalu membuat CSV lokal berisi 7 kolom. Ekspor halaman Transaksi menggunakan `GET /admin/transactions/export`, dengan 15 kolom dan batas query 50.000 baris (`frontend/src/pages/admin/Dashboard.jsx`, `frontend/src/pages/admin/Transactions.jsx`, `backend/src/routes/admin.js`).
- Kedua alur menghasilkan unduhan CSV; belum ada integrasi yang menulis ke spreadsheet tetap atau tautan master yang terus diperbarui. Karena itu ekspor dashboard saat ini tidak memenuhi kebutuhan arsip transaksi lintas waktu.
- Rekomendasi sebelum implementasi: tetapkan satu spreadsheet dan pemilik/aksesnya; sinkronkan dari backend menggunakan `transaction_id` sebagai kunci idempotensi; sediakan rekonsiliasi/perubahan untuk transaksi yang diedit atau dibatalkan; dan gunakan antrean/outbox dengan retry agar gangguan layanan spreadsheet tidak menghilangkan transaksi. Ekspor awal juga perlu dipaginasi/catch-up, bukan mengandalkan batas 50.000.
- Kredensial integrasi harus tetap di sisi server. Jangan menaruh token layanan di frontend atau menganggap file unduhan lokal sebagai salinan master. Belum ada kode ekspor/spreadsheet yang diubah pada tugas ini.

### Stok per menu saat membuka shift — audit saja

- Form mulai shift hanya mengirim jumlah agregat `cup_dibawa` dan `botol_dibawa`; backend menyimpannya pada baris shift. Belum ada catatan jumlah awal per menu/per shift (`frontend/src/components/staff/Shift.jsx`, `backend/src/routes/shifts.js`, `database/schema_postgresql_reference.sql`).
- Label “Habis” di halaman Menu berasal dari `menu.is_available`, yaitu sakelar ketersediaan menu global, bukan saldo stok gerobak. Mematikan menu karena satu gerobak kehabisan stok berisiko menyembunyikan menu tersebut dari semua gerobak (`frontend/src/pages/admin/MenuAdmin.jsx`, `backend/src/routes/admin.js`).
- Sebelum implementasi, tentukan inventaris per pasangan shift-menu: kuantitas dibawa, penjualan yang terhubung ke `menu_id`, sisa/penyesuaian, serta penutupan dan rekonsiliasi. Pengurangan stok harus atomik dan menolak penjualan melebihi saldo; ketersediaan per gerobak perlu ditampilkan terpisah dari status global katalog. Riwayat shift lama tidak memiliki rincian per menu sehingga stok awal historis tidak boleh ditebak.
- Tidak ada perubahan pada form mulai shift, endpoint shift/transaksi, skema inventaris, atau toggle “Habis” dalam tugas ini.

## Audit Uji Ulang — 11 Desember 2026

### Lingkungan dan cakupan

- Frontend yang diuji berjalan di `http://localhost:5173`; backend di port `4000`. Health check merespons `status: ok`, database `up`, tetapi `mockData: true`.
- Port `5174` tidak sedang mendengarkan. Tab browser lama di port tersebut mencatat `ERR_CONNECTION_REFUSED`; hasil audit di bawah memakai port `5173`.
- Halaman pelanggan diuji untuk peta/filter, pencarian dan kategori menu, modal detail, serta lebar 320 dan 1440 px.
- Enam route admin (`/admin`, `/admin/gerobak`, `/admin/menu`, `/admin/transaksi`, `/admin/laporan`, `/admin/integrasi`) diuji pada 320, 390, dan 1280 px. Portal staf diuji melalui `?preview=1` pada 320 px; form/perilaku server diuji lewat suite backend.
- Login diuji tanpa mengirim kredensial. Tidak ada perubahan menu, transaksi, izin armada, atau data server yang disimpan dari browser.

### Hasil pengujian

- Pelanggan: semua filter peta menampilkan 1 gerobak mangkal dan 4 unit tutup; pencarian `250 ml` menghasilkan satu menu, kategori Botolan dua menu, modal detail dapat dibuka dan ditutup dengan Escape. Tidak ditemukan horizontal overflow.
- Staf preview: tidak ada dropdown lokasi atau koordinat mentah; switch status, pilihan QRIS, dan kasir cepat dapat diuji. Struk diberi keterangan “Tersimpan di layar ini (server belum tersambung)”, sesuai mode preview. Tidak ditemukan horizontal overflow.
- Admin: semua route tidak menunjukkan horizontal overflow pada viewport yang diuji. Filter armada menghasilkan 5/1/4 unit (Semua/Aktif/Tidak aktif), detail kartu terbuka, validasi menu menolak HPP di atas harga dan menerima input valid tanpa menyimpan, serta halaman integrasi melaporkan 17 live, 0 placeholder, 0 error. Animasi reveal teramati saat scroll turun dan kembali ke atas.
- Login: bantuan, tab peran, dan tombol tampil/sembunyikan kata sandi berfungsi.
- API publik: menu mengembalikan 14 item; snapshot peta memiliki 1 unit aktif dan 4 unit tutup. Koneksi real-time ditandai tersambung di halaman pelanggan.
- Frontend otomatis: `node --test` lulus 3/3; build produksi berhasil. Build tetap memberi peringatan bundle JS >500 kB dan dynamic import yang tidak efektif.
- Backend otomatis: `node --test` menghasilkan 41 lulus, 6 gagal, dan 8 dilewati dari 55 tes. Keenam kegagalan berada di `ai.test.js`: hook pembuatan tabel gagal karena `pg-mem` tidak mendukung presisi `decimal(5,4)` pada `intent_confidence`. Ini memblokir pengujian AI dan bukan bukti bahwa endpoint AI gagal di PostgreSQL sungguhan.

### Temuan dan potensi bug

1. **GPS live belum dapat disertifikasi dari runtime ini.** Health check menunjukkan `mockData: true`. Unit aktif pada snapshot publik memakai `position_source: "lokasi"`, `live: false`, dan `updated_at: null`, sehingga posisi yang tampak adalah titik lokasi referensi, bukan bukti koordinat GPS terkini. Jika kondisi yang sama muncul pada deployment non-mock, periksa izin geolokasi browser, pengiriman `/shifts/location`, dan waktu pembaruan sebelum menyatakan sinkronisasi GPS berhasil.
2. **Indikator login berpotensi menyesatkan.** Halaman login selalu menampilkan “Semua sistem normal”; teks tersebut statis dan tidak memeriksa endpoint health. Saat backend mati, pesan tetap dapat terlihat normal.
3. **Pengujian ujung-ke-ujung staf terbatas pada preview.** Tidak tersedia akun staf aktif dan perangkat/lokasi GPS nyata untuk menguji autentikasi, izin lokasi, mulai/akhiri shift, serta gerakan GPS secara penuh di browser. Jalur shift/transaksi mendapat cakupan dari tes backend, bukan dari transaksi terhadap data produksi.
4. **Basemap bergantung pada OpenStreetMap.** Beberapa request tile ter-abort saat halaman/viewport berganti; marker, daftar gerobak, dan filter tetap dapat digunakan. Kegagalan tile yang menetap perlu diuji pada koneksi deployment yang stabil.
5. **Cakupan AI otomatis belum memadai.** Perbaiki fixture agar memakai PostgreSQL untuk tes integrasi atau tipe yang didukung `pg-mem`, lalu jalankan ulang keenam skenario AI yang saat ini gagal pada setup.
6. **Fitur arsip spreadsheet utama dan stok per menu saat mulai shift tetap belum diimplementasikan**, sesuai batas audit sebelumnya; lihat bagian audit fitur di atas.

## Uji Regresi — Toggle Visibilitas dan GPS Gerobak (11 Desember 2026)

- Toggle otorisasi admin kini hanya mengubah `is_authorized`; status aktif shift dan koordinat GPS terakhir tidak dihapus atau diubah.
- Shift aktif menjadi sumber status operasional peta. Karena itu heartbeat GPS tetap diterima selama shift aktif walau `is_active` tertinggal `false`, dan ketika visibilitas diaktifkan kembali peta memakai koordinat GPS terakhir, bukan titik asal.
- Query peta menggunakan lokasi asal secara opsional agar gerobak tanpa `home_location_id` tetap muncul berdasarkan lokasi shift/GPS. Gerobak yang izinnya dicabut tetap tidak ditampilkan.
- Verifikasi otomatis: `backend/test/publicCarts.test.js` dan `backend/test/staffDaily.test.js` lulus 13/13; `frontend/test/adminMap.test.js` lulus 3/3; pemeriksaan sintaks backend dan `git diff --check` berhasil.
- Suite backend penuh: 42 lulus, 6 gagal, 8 dilewati dari 56 tes. Keenam kegagalan tetap berada di `ai.test.js` karena `pg-mem` tidak mendukung `decimal(5,4)` pada fixture `ai_chat_logs`; tes regresi lokasi/shift lulus.
- Batas verifikasi: ini membuktikan alur backend dengan `pg-mem` dan prioritas koordinat di helper peta admin, bukan GPS perangkat nyata. Setelah backend diperbarui/restart, staf dengan shift aktif akan mengirim heartbeat berikutnya tanpa perlu memuat ulang halaman; bila koordinat sempat terhapus oleh versi lama, heartbeat itulah yang mengisinya kembali.

## Implementasi Spreadsheet Utama — 12 Desember 2026

- Tombol ekspor CSV pada kartu transaksi terbaru dashboard tetap tersedia dan berdampingan dengan tautan ke satu Google Sheets utama. Dashboard juga menampilkan status antrean dan kesalahan sinkronisasi.
- Transaksi baru, edit, dan hapus membuat/memperbarui antrean outbox dalam transaksi database yang sama. Worker backend mengirim perubahan ke Apps Script dengan retry; migration juga memasukkan transaksi lama untuk catch-up. ID transaksi dan versi mencegah duplikasi saat retry.
- Integrasi memerlukan penerapan `database/add_transaction_spreadsheet_sync.sql`, URL spreadsheet, URL deployment Apps Script, dan token bersama. URL dan token aktual belum diberikan/dikonfigurasi, sehingga penulisan ke Google Sheets live dan tautan tombol belum dapat diverifikasi.
- Panduan konfigurasi dan Apps Script ada di `docs/INTEGRASI_GOOGLE_SHEETS.md` serta `docs/google-sheets-webhook.gs`.
- Verifikasi otomatis: alur staff/outbox dan endpoint admin lulus 7/7; tes frontend lulus 3/3; build produksi berhasil. Peringatan ukuran chunk besar dan dynamic import masih muncul seperti sebelumnya.
