# Asisten AI (ikon chat di semua halaman admin)

Ikon chat tampil di Ringkasan, Gerobak & Staf, Menu, Transaksi, dan Laporan (desktop dan HP).
Percakapan tersimpan per akun di `sessionStorage`, jadi tidak hilang saat pindah halaman.

## Alur data

```
Browser (admin login)
  -> POST /api/v1/ai/chat            Express: cek token + role admin, validasi, catat ke ai_chat_logs
  -> POST {AI_SERVICE_URL}/chat      FastAPI Tim AE di Railway
```

Frontend tidak pernah memanggil Railway langsung. Alasannya: token admin tetap dicek, riwayat tercatat
di `ai_chat_logs`, tidak ada masalah CORS, dan bila AI mati Express membalas `fallback_used: true`
sehingga UI menampilkan "Mode cadangan" dengan tombol "Coba lagi".

Sebelum meneruskan pertanyaan ke FastAPI, backend mengambil maksimal tiga giliran percakapan
(enam pesan user/assistant) dari `ai_chat_logs`, dibatasi berdasarkan akun admin dan `session_id`.
Pesan dikirim berurutan dari yang lama ke terbaru dalam field opsional `history`. Jawaban AI tetap
disertakan jika memiliki intent, termasuk saat ditandai `fallback_used`; hanya fallback teknis backend
tanpa intent yang dikecualikan.

## Grafik (`chart_data`)

Bila respons FastAPI memuat `chart_data`, Express meneruskannya (objek JSON, maks. 20 KB) dan frontend
menggambarnya di bawah jawaban lewat `AiChart.jsx` (Recharts: batang, garis, atau pie/donat).
Bentuk yang dikenali ada di `frontend/src/lib/aiChart.js`, antara lain:

```json
{
  "type": "bar",
  "title": "Omzet Agustus vs Oktober 2026",
  "labels": ["Agustus", "Oktober"],
  "datasets": [{ "label": "Omzet", "data": [173071000, 183802000] }]
}
```

atau `{ "type": "bar", "data": [{ "label": "Agustus", "value": 173071000 }, ...] }`.
Bila bentuknya tidak dikenali, grafik tidak tampil dan jawaban teks tetap muncul normal.
Field `items` boleh berisi `{label, value}` (satu seri) atau `{label, Cerah, Hujan, ...}` (banyak seri).
Field opsional `unit` ("Rp", "cup", "%") menentukan format angka; `source` tampil sebagai keterangan sumber.

### Grafik cadangan dari backend

Bila AE **tidak** mengirim `chart_data` padahal pertanyaan meminta grafik (kata: grafik, chart, bandingkan,
tren, ...), Express membuatnya sendiri dari data dasbor lewat `backend/src/lib/aiChartFallback.js`:
omzet/untung/transaksi bulanan (hanya bulan yang disebut), omzet harian, omzet per hari dalam seminggu,
omzet per gerobak, 5 menu teratas, porsi QRIS vs tunai, rata-rata cup per jam, dan prediksi cup 7 hari
(Cerah vs Hujan). `chart_data` dari AE selalu diutamakan. Grafik cadangan berlabel "Sumber grafik: Data
dasbor Kopi Sewu" dan memakai seluruh rentang data (bukan filter tanggal halaman). Uji: `backend/test/aiChartFallback.test.js`.

## Pengaturan (backend/.env, juga di environment hosting backend)

```
AI_SERVICE_URL=https://kopi-sewu-ops-ai-production.up.railway.app
AI_SERVICE_TIMEOUT_MS=30000
```

Timeout dinaikkan dari 15000 ke 30000 ms karena layanan di Railway bisa lambat saat pertama dipanggil.
Tidak perlu mengubah `frontend/.env`. Setelah mengubah env di hosting, deploy ulang backend.

## Cek cepat

- `GET https://kopi-sewu-ops-ai-production.up.railway.app/health` harus menjawab `{"status":"ok", ...}`.
- Swagger: `.../docs`.
- Di aplikasi (mode `npm run dev`), halaman **Status Integrasi** punya tombol uji untuk `/ai/chat`.

## Batasan yang perlu diketahui

- Jawaban AI berasal dari rekap statis data simulasi **1 Agustus - 31 Oktober 2026**. Filter tanggal di
  halaman tidak mengubah jawaban (`date_range` dikirim tetapi belum diteruskan Express ke FastAPI).
  Panel chat sudah menjelaskan hal ini kepada admin.
- Panjang pertanyaan maksimal 1000 karakter (sama dengan validasi backend).

## File terkait

| File                                          | Fungsi                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| `frontend/src/components/ai/AiChatWidget.jsx` | Ikon + panel chat (panel melayang di desktop, layar penuh di HP)         |
| `frontend/src/components/ai/RichText.jsx`     | Menampilkan **tebal** dan daftar dari jawaban AI, aman tanpa `innerHTML` |
| `frontend/src/components/ai/AiChart.jsx`      | Menggambar `chart_data` (batang/garis/pie) di bawah jawaban AI           |
| `frontend/src/lib/aiChart.js`                 | Menyeragamkan berbagai bentuk `chart_data` sebelum digambar              |
| `frontend/src/lib/aiChat.js`                  | Panggilan API, label intent, saran pertanyaan per halaman                |
| `frontend/src/layouts/AdminLayout.jsx`        | Memasang widget sekali untuk semua halaman admin                         |
| `backend/src/routes/ai.js`                    | Proxy Express ke FastAPI + log; meneruskan `chart_data`                  |
| `backend/src/lib/aiChartFallback.js`          | Membuat `chart_data` dari data dasbor bila AE tidak mengirimnya          |
