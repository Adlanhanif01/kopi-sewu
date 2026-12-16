# Audit Keamanan (tinjauan kode statis)

Cakupan: seluruh repo (backend, frontend, database, git). Metode: baca kode, pencarian pola, tes logika.
**Tidak** dilakukan: pentest langsung, `npm audit` (tanpa internet), uji di Postgres/Express asli.

## Perlu tindakan Anda (di luar kode)

| #   | Tingkat    | Temuan                                                                                                                                                                                  | Tindakan                                                                                                                                                |
| --- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Tinggi** | `backend/.env` yang dibagikan berisi `DATABASE_URL` Supabase **asli** (dengan password). File ini sudah dikirim lewat zip/chat. Di git TIDAK pernah ter-commit (baik).                  | **Ganti password database** di Supabase, lalu perbarui `.env` server.                                                                                   |
| 2   | **Tinggi** | `JWT_SECRET` lemah: 26 karakter, hanya huruf kecil+angka, diawali kata umum. Siapa pun yang menebaknya bisa memalsukan token **admin**.                                                 | Ganti dengan acak ≥48 byte: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Semua pengguna akan logout (wajar).             |
| 3   | Sedang     | Tidak ada pembatasan percobaan login (brute force).                                                                                                                                     | Pasang `express-rate-limit` pada `POST /auth/login` (mis. 10 percobaan/15 menit per IP). Atur `app.set('trust proxy', n)` sesuai hosting agar IP benar. |
| 4   | Sedang     | Role admin dibaca dari isi JWT saja, tanpa cek DB. Admin yang dinonaktifkan/diturunkan tetap berkuasa sampai token habis (8 jam). Rute staf baru sudah mengecek DB (`staffContext.js`). | Tambahkan cek `is_account_active`/`role` di `verifyToken` atau perpendek `JWT_EXPIRES_IN`.                                                              |
| 5   | Sedang     | Koneksi DB memakai `rejectUnauthorized:false` (sertifikat server tidak diverifikasi → rawan MITM).                                                                                      | Pakai CA Supabase dan `rejectUnauthorized:true`.                                                                                                        |
| 6   | Rendah     | Token disimpan di `sessionStorage` (terbaca bila ada XSS). Tidak ditemukan XSS di kode saat ini (tanpa `dangerouslySetInnerHTML`).                                                      | Pasang header CSP di hosting frontend.                                                                                                                  |
| 7   | Rendah     | `GET /health` publik membuka `mockData` dan status DB.                                                                                                                                  | Batasi ke info minimum saat produksi.                                                                                                                   |
| 8   | Rendah     | Akun admin tidak ada jalur lihat `transaction_audit_log`.                                                                                                                               | Buat endpoint baca khusus admin bila dibutuhkan.                                                                                                        |
| 9   | Info       | Belum bisa `npm audit`.                                                                                                                                                                 | Jalankan `npm audit` di `backend/` dan `frontend/`.                                                                                                     |
| 10  | Info       | Saat `/carts/active` (publik) dibuat: jangan kirim nama/alias staf atau koordinat GPS mentah staf.                                                                                      | —                                                                                                                                                       |

## Sudah diterapkan di versi ini (kecil, tidak mengubah perilaku normal)

- JWT dikunci ke `HS256` saat sign & verify (anti algorithm-confusion).
- Login selalu menjalankan bcrypt (hash tiruan) → waktu respons tidak membocorkan "username ada/tidak".
- Respons 500 tidak lagi membocorkan kode error Postgres (mis. `23505`).
- Peringatan saat start bila `JWT_SECRET` < 32 karakter.

## Yang diperiksa dan aman

- Semua query SQL berparameter; interpolasi `${}` hanya konstanta daftar kolom (bukan input pengguna).
- Mass-assignment: tambah staf selalu `role='staff'`; field lain dibuang.
- Rute `/dashboard`, `/admin/*` hanya admin; `/shifts`, `/transactions` hanya staf dan dibatasi ke gerobak miliknya (dibaca dari DB, bukan token). Admin & staf lain mendapat 403/404.
- Waktu transaksi dari server (klien tidak bisa memundurkan tanggal); harga/HPP dihitung server.
- HPP tidak pernah dikirim ke klien (`/menu`, riwayat).
- Auth memakai header Bearer (bukan cookie) → tidak rentan CSRF.
- `.env` ter-ignore dan tidak pernah ada di riwayat git; `?preview=1` staf hanya aktif di mode dev.
- Tautan `target="_blank"` sudah `rel="noreferrer"`; tidak ada `innerHTML`/`eval`.
