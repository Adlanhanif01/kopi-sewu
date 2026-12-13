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
| `frontend/src/lib/aiChat.js`                  | Panggilan API, label intent, saran pertanyaan per halaman                |
| `frontend/src/layouts/AdminLayout.jsx`        | Memasang widget sekali untuk semua halaman admin                         |
| `backend/src/routes/ai.js`                    | Proxy Express ke FastAPI + log (tidak diubah)                            |
