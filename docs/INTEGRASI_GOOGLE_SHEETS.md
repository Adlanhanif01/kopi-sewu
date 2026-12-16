# Integrasi Google Sheets

Dashboard admin membuka satu spreadsheet utama. Transaksi baru dan perubahan/hapus transaksi staf disinkronkan backend melalui outbox agar gangguan Google Sheets tidak membatalkan transaksi di POS. Worker akan mencoba ulang sinkronisasi yang tertunda.

## Konfigurasi

1. Terapkan `database/add_transaction_spreadsheet_sync.sql` pada database yang sudah berjalan. Untuk database baru, skema tabel sudah tersedia di `database/schema_postgresql_reference.sql`.
2. Buat Apps Script dengan isi [google-sheets-webhook.gs](./google-sheets-webhook.gs), lalu set Script Properties:
   - `SPREADSHEET_ID`: ID dari tautan Google Sheets utama.
   - `SPREADSHEET_SYNC_TOKEN`: token acak minimal 32 karakter; gunakan nilai yang sama di backend.
   - `SHEET_NAME`: opsional, nama tab transaksi (default `Transaksi`). Tab tersebut khusus untuk data transaksi dan kolom yang dimiliki integrasi.
3. Deploy Apps Script sebagai Web app yang dijalankan oleh pemilik spreadsheet. URL deployment `/exec` hanya digunakan backend; permintaan dilindungi token bersama dan token tidak dikirim ke browser.
4. Isi variabel berikut pada `backend/.env`, lalu restart backend:

   ```dotenv
   SPREADSHEET_URL=https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit
   SPREADSHEET_WEBHOOK_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
   SPREADSHEET_WEBHOOK_TOKEN=token-acak-minimal-32-karakter
   SPREADSHEET_SYNC_INTERVAL_MS=10000
   ```

5. Pastikan akun Google admin memiliki akses ke spreadsheet. Tautan dashboard baru aktif setelah `SPREADSHEET_URL` valid.

Migration akan memasukkan transaksi lama ke antrean catch-up; transaksi baru, edit, dan hapus akan memperbarui antrean dalam transaksi database yang sama. `transaction_id` menjadi kunci idempotensi sehingga retry tidak membuat baris ganda. Status tertunda/kesalahan sinkronisasi terlihat pada kartu transaksi terbaru di dashboard.

## Validasi operasional

- Input satu transaksi staf, lalu pastikan satu baris per menu muncul pada tab `Transaksi`.
- Ulangi request webhook dengan data sama: tidak boleh membuat duplikat.
- Edit/hapus transaksi staf yang masih dapat diubah; pastikan sheet ikut diperbarui/dihapus.
- Hentikan sementara deployment Apps Script, catat transaksi, lalu pulihkan endpoint. Antrean harus tersinkron tanpa input ulang.

## Pemecahan masalah

- Jika log menampilkan respons `text/html` atau bukan JSON, pastikan `SPREADSHEET_WEBHOOK_URL` memakai URL deployment `/exec`, deployment aktif dan menggunakan versi kode terbaru, serta akses web app mengizinkan backend memanggilnya. Halaman login/izin Google biasanya berarti deployment tidak bisa diakses sesuai konfigurasi.
- Jika Apps Script merespons `unauthorized`, cocokkan Script Property `SPREADSHEET_SYNC_TOKEN` dengan `SPREADSHEET_WEBHOOK_TOKEN` di backend; jangan kirim token ke browser atau chat.
- Jika log database menampilkan `ECONNRESET`, itu koneksi PostgreSQL yang terputus dan berbeda dari respons Apps Script. Backend akan membuang koneksi yang rusak dan tetap hidup; periksa konektivitas/health database jika error berulang.
- Setelah mengubah `.env` atau versi Apps Script, restart backend dan perbarui deployment web app. Antrean tertunda akan dicoba ulang otomatis.
