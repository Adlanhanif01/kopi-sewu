# Dasbor Admin — terhubung ke database

Semua halaman admin membaca/menulis PostgreSQL lewat Express (tanpa JSON mock, tanpa data contoh).

| Halaman        | Rute                                                       | Endpoint (semua khusus role admin)                                                                                                                                                     |
| -------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ringkasan      | `/admin`                                                   | `GET /dashboard/{range,summary,locations-and-carts,peak-hours,top-menus,reconciliation}`, `GET /admin/fleet`, `GET /admin/transactions/recent`, `PATCH /admin/carts/:id/authorization` |
| Gerobak & Staf | `/admin/gerobak`                                           | `GET /admin/fleet?date=`, `PATCH /admin/carts/:id/authorization`, `GET/POST/PATCH/DELETE /admin/staff`                                                                                 |
| Menu           | `/admin/menu`                                              | `GET /admin/menu`, `PATCH /admin/menu/:menu_id` (harga, HPP, ketersediaan)                                                                                                             |
| Transaksi      | `/admin/transaksi`                                         | `GET /admin/transactions` (filter+paginasi), `GET /admin/transactions/export` (CSV)                                                                                                    |
| Laporan        | `/admin/laporan?tab=penjualan\|lokasi\|rekonsiliasi\|stok` | `GET /dashboard/*`, `GET /dashboard/stock-advice`                                                                                                                                      |

Filter bersama: `?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&cart_id=ALL|CRT-xx` (default = seluruh rentang data di DB).

## Aturan bisnis yang diterapkan di SQL

Rekonsiliasi (`backend/src/lib/recon.js`): cup sistem hanya `unit_type='cup'`; `cup_sisa IS NULL` → `data_tidak_lengkap`; ambang `selisih_tinggi` (≥3 cup / >Rp30.000), `perlu_cek` (1–2 cup / Rp5.001–30.000); shift berstatus `aktif` → `berjalan` (tidak dihitung selisih).

## Catatan

- `carts.is_authorized` = izin gerobak tampil di peta publik; mencabutnya otomatis menonaktifkan `is_active`.
- `GET /dashboard/forecast` tetap menyajikan keluaran model ML tim DS (artefak, bukan agregasi DB).
- "Hari ini" memakai zona Asia/Jakarta. Kolom `timestamp` (tanpa zona) harus ditulis dalam WIB oleh POS agar cocok.
- Tes integrasi: `TEST_DATABASE_URL=postgres://… npm --prefix backend test` (memverifikasi angka acuan DS: Rp 537.951.000, 19.886 transaksi, 418/94/75/15 shift).
