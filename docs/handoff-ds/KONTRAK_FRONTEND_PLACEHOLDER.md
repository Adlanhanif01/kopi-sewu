# Kontrak Frontend ↔ Backend/AI (bagian placeholder)

Frontend sudah selesai untuk bagian di bawah. Selama endpoint belum ada (HTTP **404/501**), layar memakai **data contoh** dan menampilkan lencana **"Data contoh"**. Begitu endpoint merespons **200**, layar otomatis memakai data asli — **tidak ada komponen yang perlu diubah**.

- Daftar path: `frontend/src/lib/endpoints.js` (satu-satunya tempat path ditulis)
- Data contoh: `lib/adminData.js` (admin), `lib/staffData.js` (staf), jawaban AI contoh di `lib/aiChat.js`
- Cek status langsung: jalankan `npm run dev`, login admin, buka **`/admin/integrasi`** (Live / Placeholder / Error)
- Semua request memakai header `Authorization: Bearer <JWT>`. Error 401 otomatis me-logout pengguna.
- Format error yang dibaca UI: `{ "error": "KODE", "message": "Pesan ramah untuk pengguna" }`

## Cara mengaktifkan satu endpoint (Backend)

1. Buat route di `backend/src/routes/`, daftarkan di `routes/index.js` dengan `authMw.verifyToken` + `authMw.requireRole(...)`.
2. Kembalikan JSON persis seperti contoh di bawah.
3. Buka `/admin/integrasi` → status berubah dari **Placeholder** ke **Live**. Selesai.

---

## A. Dibutuhkan Backend

### 1. `GET /api/v1/admin/fleet` — role: admin

Dipakai: Dasbor (KPI "Gerobak aktif", kontrol GPS) dan halaman Gerobak & Staf.
Sumber: `carts` (+ `is_active`, `current_location_id`), `users` (role=staff), `shifts` & `transactions` hari ini.

```json
{
  "carts": [
    {
      "cart_id": "CRT-01",
      "cart_name": "Gerobak Sewu 01",
      "staff_id": "STF-002",
      "staff_alias": "Rider A",
      "status": "aktif", // "aktif" | "offline" | "maintenance"
      "shift_label": "07:00–15:00", // null jika tidak bertugas
      "location_name": "Tiban Centre", // null jika belum ada
      "area": "Tiban, Sekupang",
      "gps_allowed": true,
      "cup_capacity": 80,
      "cups_sold_today": 54,
      "revenue_today_idr": 972000
    }
  ]
}
```

Gunakan alias staf (kamus data), bukan nama asli/nomor HP.

### 2. `GET /api/v1/admin/transactions/recent?limit=4` — role: admin

Dipakai: Dasbor, kartu "Transaksi terbaru" (+ Ekspor CSV).

```json
{
  "total_today": 128,
  "rows": [
    {
      "time": "16:42",
      "cart_id": "CRT-01",
      "staff_alias": "Rider A",
      "items": "3 cup · Kopi Aren, Americano",
      "payment_method": "Tunai", // "Tunai" | "QRIS"
      "total_idr": 54000,
      "status": "tersimpan"
    }
  ]
}
```

### 3. `PATCH /api/v1/admin/staff/:staff_id/gps` — role: admin

Body `{ "allowed": true }`. Dipakai toggle "Izin GPS". Balas 200 (isi bebas). Jika gagal selain 404/501, toggle dikembalikan dan tampil "Gagal menyimpan".

### 4. `GET /api/v1/menu` — role: staff/admin

Dipakai: Portal Staf (grid menu). Sumber: tabel `menu`.

```json
{
  "menu": [
    {
      "menu_id": "MNU-02",
      "menu_name": "Kopi Susu",
      "category": "Kopi", // "Kopi" | "Non Kopi" | "Botolan"
      "unit_type": "cup", // "cup" | "botol"
      "price": 15000,
      "image_url": null, // URL gambar langsung; null -> placeholder ilustrasi
      "is_available": true
    }
  ]
}
```

`image_gdrive_url` di CSV adalah tautan _view_, bukan gambar langsung. Ubah ke `https://drive.google.com/thumbnail?id=<FILE_ID>&sz=w480` atau simpan file ke storage sendiri.

### 5. `GET /api/v1/locations` — role: staff/admin

Data master lokasi untuk kebutuhan peta/administrasi dan referensi lokasi otomatis saat basis gerobak tidak tersedia. Portal staf tidak menampilkan pilihan lokasi; GPS menentukan titik master terdekat hanya untuk referensi internal shift.

```json
{
  "locations": [
    {
      "location_id": "LOC-02",
      "location_name": "Tiban Centre (Jl. Gajah Mada)",
      "area": "Tiban, Sekupang",
      "latitude": 1.1,
      "longitude": 103.9
    }
  ]
}
```

### 6. `POST /api/v1/transactions` — role: staff

Dipakai: tombol "Simpan Transaksi" (Kasir Cepat dan Rekap Batch).

```json
// request
{ "mode": "satuan",                  // "satuan" | "batch"
  "payment_method": "Tunai",         // WAJIB "Tunai" | "QRIS"
  "items": [{ "menu_id": "MNU-02", "qty": 2 }, { "menu_id": "MNU-03", "qty": 1 }] }
// response 201
{ "transaction_id": "KS-201126-048", "total_qty": 3, "total_price": 45000 }
```

Aturan (dari panduan DS): `unit_price`, `category`, `unit_type`, `total_price`, `hpp_asumsi_total` **dihitung backend**, jangan percaya angka dari frontend. `qty` 1–100 per item; `qty >= 15` → `order_type = 'bulk_order'`. `location_id` diambil dari shift aktif dan tidak diterima dari klien. Satu request = beberapa baris `transactions`.
Frontend belum memakai `total_price` dari server kecuali ada; bila ada, itu yang tampil di struk.

### 7. (Sudah ada, masih mock) `GET /api/v1/dashboard/*`

`summary`, `locations-and-carts`, `peak-hours`, `top-menus`, `reconciliation` — bentuk JSON mengikuti file di `backend/src/mock/`. Saat mengganti ke SQL, **pertahankan nama field**.

---

## B. Dibutuhkan Tim AI (via Express)

### `POST /api/v1/ai/chat` — role: admin

Express meneruskan ke FastAPI `POST /chat`. Frontend **tidak pernah** memanggil AI langsung.

```json
// request
{ "session_id": "sess-ab12cd34", "question": "Menu terlaris periode ini",
  "date_range": { "start": "2026-08-01", "end": "2026-10-31" } }   // date_range opsional/fase lanjut (tidak diteruskan ke AE)
// response 200
{ "answer": "Berdasarkan data simulasi ... ",   // WAJIB
  "fallback_used": false,                        // true -> UI tampil "Mode cadangan"
  "is_out_of_context": false,                    // true -> badge "Di luar konteks"
  "intent": "tanya_penjualan_dan_menu",          // opsional; 4 kelas v2 (lihat kontrak 04), maks 40 karakter
  "confidence": 0.94,                            // opsional
  "sources_used": ["RAG-01", "RAG-06"] }          // opsional, tampil sebagai "Sumber"
```

- Field opsional boleh dihilangkan; UI menampilkannya hanya jika ada.
- Timeout/rate limit: balas 5xx atau `fallback_used: true`. UI menampilkan pesan ramah dan tabel rekap statis tetap tersedia.
- 404/501 → UI menampilkan "Jawaban contoh" (placeholder).
- File yang perlu disentuh tim AI di frontend: **hanya** `lib/aiChat.js` (kontrak) dan `components/AiPanel.jsx` (tampilan chat) bila ingin menambah fitur.

## Kelola akun staf (admin)

Semua butuh `Authorization: Bearer <token>` role `admin`. Implementasi usulan: `backend/src/routes/staff.js`.

| Method | Path                           | Body                                                  | Respons sukses                                                                                                                                                                                               |
| ------ | ------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/v1/admin/staff`          | -                                                     | `200 { staff: [{ user_id, full_name, username, assigned_cart_id, cart_name, is_account_active, created_at }], carts: [{ cart_id, cart_name }] }` (hanya staf aktif; `carts` dari tabel carts untuk dropdown) |
| POST   | `/api/v1/admin/staff`          | `{ full_name, username, password, assigned_cart_id }` | `201 { staff }`                                                                                                                                                                                              |
| DELETE | `/api/v1/admin/staff/:user_id` | -                                                     | `200 { user_id, mode: "deleted" \| "deactivated", message }`                                                                                                                                                 |

Error: `400 VALIDATION_ERROR` (nama kosong, username 3–40 karakter `A-Za-z0-9._-`, sandi 8–72 karakter, gerobak tidak ada), `409 CONFLICT` (username dipakai), `404 NOT_FOUND` (bukan akun staf), `401/403` seperti biasa. Respons tidak pernah memuat `password_hash`.

ID staf baru berformat tetap `STF-001`, `STF-002`, … (lanjut dari nomor terbesar). Akun lama (mis. `USR-…`) tetap apa adanya.

Aturan hapus: staf tanpa riwayat shift/transaksi dihapus permanen; yang punya riwayat hanya dinonaktifkan (`is_account_active = false`) supaya data penjualan tetap utuh. Login akun nonaktif sudah ditolak 403 oleh `/auth/login`.
