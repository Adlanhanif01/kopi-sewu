# 04. Kontrak Data & Daftar Serah Terima (Handoff) untuk Tim FS dan Tim AE

**Proyek:** Capstone Project Asah 2026 — Tim A26-CS267 (Karsa)  
**Versi Kontrak:** `v2.0` (Diselaraskan menuju integrasi 10 Desember 2026 — Skema 4 Kelas Intent AE & Kontrak `/chat` Aktual)  
**Penanggung Jawab:** Divisi Data Science (Dwiyan Achmad Assidiqie & Noval Berauh)

Dokumen ini menjelaskan secara rinci **apa saja yang diserahkan Tim Data Science (DS)** kepada **Tim AI Full-Stack Developer (FS)** dan **Tim Next-Gen AI Engineer (AE)**, kapan diserahkan, formatnya, serta aturan penggunaannya agar integrasi akhir Minggu ke-3 berjalan mulus tanpa ketidakcocokan skema.

---

## 1. Handoff untuk Tim Full-Stack (FS) — Grivin & Adlan

### 1.1 Daftar Aset yang Diberikan DS → FS

| No    | Aset / File                                                                                                                                           | Waktu Serah Terima                                   | Kegunaan bagi Tim FS                                                                                                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Skema Database & Kamus Data** ([02_kamus_data.md](02_kamus_data.md) & [schema_postgresql_reference.sql](../config/schema_postgresql_reference.sql)) | **Minggu 1 (Siap sekarang)**                         | Acuan langsung pembuatan tabel PostgreSQL di Supabase/Neon serta validasi input Joi/Zod di Express.js.                                                                                                                              |
| **2** | **Master Data Seeding** (`menu_gt.csv`, `locations_gt.csv`, `carts_gt.csv` — atau versi clean Minggu 2)                                               | **Minggu 1 (Master siap) / Minggu 2 (Clean final)**  | Mengisi data awal katalog 14 menu ASLI Kopi Sewu (termasuk link gambar Google Drive), 6 titik koordinat Leaflet.js (Tiban–Sekupang–Batam Centre), dan 5 unit armada.                                                                |
| **3** | **Data Historis Clean untuk Seeding DB** (`shifts_clean.csv` & `transactions_clean.csv` — 92 hari)                                                    | **Minggu 2 (setelah Data Wrangling selesai)**        | Mengisi database staging/production agar dasbor pemilik langsung menampilkan data realistis saat demo ke Kak Olivia.                                                                                                                |
| **4** | **Kontrak Format JSON Output Analitik** (Bagian 1.2 di bawah) + **File JSON/SQL Agregasi Tervalidasi**                                                | **Minggu 1 (Kontrak) & Minggu 2 (Data tervalidasi)** | Format baku respon endpoint dasbor Express (`/api/v1/dashboard/...`) agar Frontend React bisa langsung merender KPI card, grafik tren, _peak-hours heatmap_, dan tabel rekonsiliasi (bahkan memakai mock JSON dulu sejak Minggu 1). |
| **5** | **Aturan Validasi Input Bisnis** (Bagian 1.3 di bawah)                                                                                                | **Minggu 1 (Siap sekarang)**                         | Menjaga agar form input staf gerobak di Frontend & Joi Express tidak memasukkan data korup baru (mis. `qty <= 0`, harga salah ketik, atau lokasi kosong).                                                                           |
| **6** | **Ringkasan Insight & Prediksi Stok Cup** _(Side Quest DS #3)_                                                                                        | **Minggu 2–3**                                       | Kartu rekomendasi operasional & perkiraan kebutuhan stok cup harian untuk ditampilkan di Dasbor Pemilik.                                                                                                                            |

### 1.2 Kontrak JSON Endpoint Dasbor Pemilik (DS ↔ FS)

Tim FS dapat langsung merancang komponen grafik React dan endpoint Express dengan kontrak JSON berikut _(angka di bawah merupakan ilustrasi struktur payload; data aktual hasil agregasi clean diserahkan pada Minggu ke-2)_:

#### A. `GET /api/v1/dashboard/summary?start_date=2026-10-01&end_date=2026-10-31&cart_id=ALL`

```json
{
  "meta": {
    "start_date": "2026-10-01",
    "end_date": "2026-10-31",
    "cart_id": "ALL",
    "data_label": "DATA SINTETIS (SIMULASI CAPSTONE)"
  },
  "kpi": {
    "total_revenue_idr": 178500000,
    "estimated_gross_profit_idr": 96200000,
    "gross_margin_pct": 53.9,
    "total_transactions": 6610,
    "total_cups_sold": 9740,
    "total_bottles_sold": 245,
    "avg_order_value_idr": 27004,
    "qris_share_pct": 56.4,
    "cash_share_pct": 43.6,
    "shifts_with_cup_discrepancy": 36,
    "total_unrecorded_cups": 84
  },
  "daily_trend": [
    {
      "date": "2026-10-01",
      "revenue_idr": 5420000,
      "cups_sold": 298,
      "bottles_sold": 7,
      "transactions": 201,
      "weather": "Cerah"
    }
  ]
}
```

#### B. `GET /api/v1/dashboard/locations-and-carts?start_date=...&end_date=...`

```json
{
  "location_ranking": [
    {
      "location_id": "LOC-05",
      "location_name": "Alun-Alun Engku Putri Batam Centre",
      "zone_type": "perkantoran_ruang_publik",
      "latitude": 1.1303,
      "longitude": 104.0535,
      "total_shifts": 98,
      "total_active_hours": 820.5,
      "total_revenue_idr": 134449000,
      "revenue_per_hour_idr": 163862,
      "cups_per_hour": 8.9
    }
  ],
  "cart_comparison": [
    {
      "cart_id": "CRT-01",
      "cart_name": "Gerobak Sewu 01",
      "default_mode": "mangkal",
      "total_shifts": 89,
      "total_revenue_idr": 90600000,
      "total_cups_sold": 5103,
      "avg_revenue_per_hour_idr": 95200,
      "reconciliation_accuracy_pct": 83.1
    }
  ]
}
```

#### C. `GET /api/v1/dashboard/peak-hours`

```json
{
  "heatmap": [
    {
      "zone_type": "kampus",
      "day_type": "weekday",
      "hour": 12,
      "avg_transactions_per_shift_hour": 5.4,
      "avg_cups_per_shift_hour": 8.1
    }
  ]
}
```

#### D. `GET /api/v1/dashboard/top-menus?category=ALL`

```json
{
  "menus": [
    {
      "menu_id": "MNU-07",
      "menu_name": "Kopi Aren",
      "category": "Kopi",
      "unit_type": "cup",
      "price": 18000,
      "qty_sold": 4771,
      "total_revenue_idr": 85878000,
      "estimated_profit_idr": 47710000,
      "revenue_share_pct": 16.3
    }
  ]
}
```

#### E. `GET /api/v1/dashboard/reconciliation?start_date=...&end_date=...`

```json
{
  "summary": {
    "total_shifts": 612,
    "matched_shifts": 490,
    "discrepancy_shifts": 112,
    "incomplete_shifts": 10,
    "total_cup_diff": 258,
    "total_cash_diff_idr": 1850000
  },
  "shift_details": [
    {
      "shift_id": "SHF-20261015-0512",
      "shift_date": "2026-10-15",
      "cart_id": "CRT-02",
      "location_name": "Kawasan Kampus UIB (Baloi - Sei Ladi)",
      "cup_dibawa": 80,
      "cup_sisa": 24,
      "cup_terpakai_fisik": 56,
      "cup_tercatat_sistem": 53,
      "selisih_cup": 3,
      "setoran_tunai_fisik": 420000,
      "expected_tunai_sistem": 366000,
      "selisih_tunai_idr": 54000,
      "selisih_qris_idr": 0,
      "reconciliation_status": "selisih_tinggi"
    }
  ]
}
```

_Aturan status rekonsiliasi:_

- `data_tidak_lengkap` jika `cup_sisa IS NULL`
- `cocok` jika `selisih_cup == 0` dan `ABS(selisih_tunai_idr) <= 5000`
- `perlu_cek` jika `ABS(selisih_cup) BETWEEN 1 AND 2` atau `ABS(selisih_tunai_idr) BETWEEN 5001 AND 30000`
- `selisih_tinggi` jika `ABS(selisih_cup) >= 3` atau `ABS(selisih_tunai_idr) > 30000`

### 1.3 Aturan Validasi Input untuk Form Staf & Joi/Zod Express

Agar data operasional baru yang masuk melalui web tidak mengulangi kotoran yang ditemukan di dataset mentah:

1. `menu_id` wajib dipilih dari dropdown/tombol cepat master menu; `unit_price`, `category`, `unit_type`, dan `total_price` **WAJIB dihitung di server (Express)** dari tabel `menu`, bukan diketik manual oleh staf.
2. `qty` bertipe integer, wajib `>= 1` dan `<= 100` (jika `>= 15`, otomatis tandai `order_type = 'bulk_order'`).
3. `payment_method` wajib enum ketat: `'Tunai'` atau `'QRIS'`.
4. `location_id` wajib terisi ketika status gerobak diubah menjadi `aktif` (menggunakan pilihan dropdown 6 titik reguler atau koordinat aktif yang dipetakan ke titik terdekat).
5. Saat tutup shift, `cup_sisa` wajib integer `>= 0` dan `<= cup_dibawa`, serta `end_time > start_time`.

---

## 2. Handoff untuk Tim Next-Gen AI Engineer (AE) — Irfan & Alifia

### 2.1 Mengapa Tim DS Menyiapkan Dataset Khusus untuk Tim AE?

Berdasarkan _Checklist Tech Stack Gen AI (Main Quest)_:

- Tim AE **DILARANG** hanya memanggil Gemini API / ChatGPT API secara langsung sebagai pengganti model AI yang dibangun sendiri.
- Tim AE **WAJIB** membangun & melatih model AI sendiri menggunakan data yang disediakan Tim DS, menerapkan preprocessing, membandingkan minimal 2 model/konfigurasi dengan metrik yang sama, dan men-serve modelnya lewat FastAPI.
- Gemini API digunakan sebagai **komponen generatif pelengkap** (merangkai jawaban bahasa alami berbasis data/RAG setelah intent diklasifikasikan oleh model buatan tim sendiri).

Oleh karena itu, arsitektur kolaborasi DS → AE dirancang sebagai **Intent-Routed Analytics Assistant**:

```mermaid
flowchart LR
    Q["Pertanyaan Pemilik<br/>(Bahasa Alami)"] --> M["Model AI Buatan Tim AE<br/>(Klasifikasi 4 Intent v2)<br/>Dilatih dari Dataset DS"]
    M -->|"intent == di_luar_konteks"| G["Guardrail:<br/>Tolak Sopan Tanpa Query DB"]
    M -->|"3 Intent Bisnis"| R["Ambil Data Agregasi / RAG<br/>(ai_context_summary.json & RAG-01..11)"]
    R --> L["Gemini API (Generatif)<br/>Susun Jawaban Faktual + Gaya Bahasa Kopi Sewu"]
```

### 2.2 Daftar Aset yang Diberikan DS → AE

| No     | Aset / File                                                                                       | Lokasi                                                                                                                                                    | Waktu Serah Terima      | Kegunaan bagi Tim AE                                                                                                                                                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1**  | **Development Pool Klasifikasi Intent `v2` (4 Kelas: `train` / `val` / `val2`, Bebas Leakage)**   | `data-science/data/ai_handoff/` (`intent_train.csv` [460], `intent_val.csv` [107], `intent_val2.csv` [53 eks-test `v1`], `intent_dataset_full.csv` [620]) | **Diperbarui (`v2.0`)** | Melatih, melakukan 5-fold CV, membandingkan minimal 2 model, _tuning_, & kalibrasi _threshold_ pada 4 kelas tegas (`180/180/140/120`, rasio `1,50x`). `intent_test.csv` lama resmi menjadi `intent_val2.csv` dan dikeluarkan dari paket dev agar tidak terjalankan duluan.                                                                                         |
| **1b** | **Blind Test Set Murni `v2` (100 Baris — Disimpan di Brankas Tim DS)**                            | `data-science/data/blind_test_ds_only/` _(tidak ikut ZIP dev AE; dibuka 1× saat evaluasi final)_                                                          | **Tersimpan di DS**     | Evaluasi akhir _hold-out blind test_ objektif (`BLD-001`–`BLD-100`, 4 kelas `28/28/22/22`) melalui `evaluate_blind_test.py` tepat 1× setelah model final Tim AE dikunci.                                                                                                                                                                                           |
| **2**  | **Dataset Uji Guardrails Di Luar Konteks (15 Kueri Jebakan)**                                     | `data-science/data/ai_handoff/guardrail_out_of_context_eval_15.csv`                                                                                       | **Siap (Terkunci)**     | Memenuhi Side Quest AE & Rencana Pengujian Minggu 4 (_"uji minimal 10 pertanyaan di luar konteks dan tulis hasilnya di README"_). Mencakup jebakan _near-domain_ (resep kopi, kompetitor, wisata Batam) dan _prompt injection_.                                                                                                                                    |
| **3**  | **Context Knowledge Base JSON & 11 RAG Documents (Hasil Agregasi Tervalidasi)**                   | `data-science/data/ai_handoff/ai_context_summary.json` (+ `demand_forecast.json`)                                                                         | **Diperbarui (`v2.0`)** | Dokumen fakta terstruktur (`facts_omzet_penjualan`, `facts_menu_produk`, `facts_performa_gerobak_lokasi`, `facts_rekonsiliasi_setoran`, `facts_rekomendasi_operasional`, `facts_prediksi_stok_cup`), `meta.metric_definitions`, `top_menus_by_location`, serta **11 `rag_documents` (`RAG-01`–`RAG-11`)** siap _embedding_ agar Gemini **tidak halusinasi angka**. |
| **4**  | **Data Operasional Clean (`transactions_clean.csv`, `shifts_clean.csv`, `menu_clean.csv`, dll.)** | `data-science/data/processed/`                                                                                                                            | **Siap**                | Referensi tambahan apabila pada fase lanjut FastAPI mendukung filter rentang tanggal dinamis (_dynamic query_).                                                                                                                                                                                                                                                    |
| **5**  | **Kamus Data & Panduan Disambiguasi Intent 4 Kelas**                                              | [02_kamus_data.md](02_kamus_data.md) & [05_panduan_disambiguasi_intent_ds_ae.md](05_panduan_disambiguasi_intent_ds_ae.md)                                 | **Diperbarui (`v2.0`)** | Dokumentasi kolom, peta migrasi 6 → 4 kelas, aturan batas label (+ contoh positif/negatif), & protokol evaluasi Blind Test.                                                                                                                                                                                                                                        |

### 2.3 Panduan Penggunaan Split Dataset untuk Tim AE (Anti Data Leakage & Protokol Blind Test)

1. **Hanya `fit()` pada `intent_train.csv` (atau di dalam tiap fold CV):** Seluruh _vectorizer_ (TF-IDF, tokenizer, `class_weight`) **WAJIB** di-`fit()` hanya pada data latih (`intent_train.csv` [460] atau fold latih CV), lalu di-`transform()` pada `intent_val.csv` (107) & `intent_val2.csv` (53).
2. **Pemilihan Model, Tuning, & Kalibrasi Threshold:** Tim AE bebas menggunakan seluruh Development Pool (`train`, `val`, `val2`, atau 5-fold Stratified CV pada `intent_dataset_full.csv` [620]) untuk membandingkan Model A vs Model B, menyetel hyperparameter, menganalisis kesalahan, dan mengkalibrasi _confidence threshold_.
3. **Evaluasi Akhir Sekali Jalan pada Blind Test Murni (100 Baris):** Setelah model final AE dikunci, Tim DS akan menyerahkan `intent_test_blind_v2_unlabeled.csv` (100 baris tanpa label) untuk diprediksi 1× oleh model final AE, lalu dievaluasi bersama menggunakan `evaluate_blind_test.py` untuk mendapatkan metrik final resmi (Accuracy, Macro F1-Score, Per-Class F1, & Confusion Matrix) yang belum pernah tersentuh saat tuning.
4. **Pengujian Guardrail:** Jalankan seluruh 15 kueri pada `guardrail_out_of_context_eval_15.csv` melalui endpoint FastAPI akhir (`POST /chat` atau `POST /predict-intent`) dan dokumentasikan tingkat keberhasilan penolakannya di `README.md`.

### 2.4 Kontrak Request/Response Layanan FastAPI (AE ↔ FS — Sinkron Integrasi 10 Des)

Untuk integrasi MVP **10 Desember 2026**, endpoint `POST /chat` berjalan berbasis **basis fakta agregat statis** (`ai_context_summary.json` + `demand_forecast.json`, periode `1 Agustus – 31 Oktober 2026` + prakiraan `1–7 November 2026`), sedangkan parameter `date_range` bersifat **opsional / fase lanjut**:

- **`GET /health`** → `{ "status": "ok", "intent_model": "<nama_model>", "intent_schema": "v2_4class", "rag_docs_loaded": 11 }`

- **`POST /predict-intent`** _(Menunjukkan model AI buatan sendiri — sesuai contoh Side Quest AE)_
  - Request: `{ "text": "Jam berapa paling ramai di Tiban Centre?" }`
  - Response: `{ "intent": "tanya_operasional_dan_strategi", "confidence": 0.92, "model_version": "tfidf-logreg-4class-v2" }`

- **`POST /chat`** _(Dipanggil dari Backend Express `POST /api/v1/ai/chat`, bukan langsung dari Frontend)_
  - Request:
    ```json
    {
      "session_id": "sess-001",
      "question": "Berapa total omzet Kopi Sewu dan menu apa yang paling laris?",
      "history": [
        { "role": "user", "content": "Ringkas performa penjualan Kopi Sewu." },
        { "role": "assistant", "content": "Omzet pada periode tersebut mencapai Rp 537.951.000." }
      ]
    }
    ```
    `history` bersifat opsional dan berisi maksimal enam pesan sebelumnya (`role`: `user` atau `assistant`),
    dalam urutan lama ke baru. Backend Express menyusunnya dari log sesi yang sama.
    _(Catatan: `date_range` bersifat opsional/fase lanjut; untuk MVP 10 Des, pertanyaan waktu relatif seperti "hari ini/minggu lalu" dijawab merujuk periode data simulasi Agt–Okt 2026 secara transparan)._
  - Response:
    ```json
    {
      "intent": "tanya_penjualan_dan_menu",
      "confidence": 0.94,
      "is_out_of_context": false,
      "answer": "Berdasarkan data simulasi periode 1 Agustus–31 Oktober 2026, total omzet Kopi Sewu mencapai Rp 537.951.000 dengan menu terlaris Kopi Aren (Rp 92.304.000 / 5.128 cup)...",
      "sources_used": ["RAG-01", "RAG-06"],
      "fact_blocks_used": ["facts_omzet_penjualan", "facts_menu_produk"],
      "fallback_used": false
    }
    ```
    _(Kunci `sources_used` merujuk langsung ke ID dokumen `RAG-01`–`RAG-11`, sedangkan `fact_blocks_used` [opsional] merujuk ke kunci blok aktual `intent_routing_map` pada `ai_context_summary.json`: `facts_omzet_penjualan`, `facts_menu_produk`, `facts_performa_gerobak_lokasi`, `facts_rekonsiliasi_setoran`, `facts_rekomendasi_operasional`, `facts_prediksi_stok_cup`)._

---

## 3. Jadwal Sinkronisasi Lintas Tim

| Minggu                      | Deliverables DS yang Diserahkan                                                                                                                                                                   | Penerima    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Minggu 1 (20–26 Nov)**    | Dokumen 01–04, skema SQL referensi, master data menu & lokasi, dataset raw & ground truth, **dataset klasifikasi intent (train/val/test) + 15 kueri guardrails**.                                 | FS & AE     |
| **Minggu 2 (27 Nov–3 Des)** | Notebook Data Wrangling & EDA lengkap, dataset `processed/*_clean.csv`, modul agregasi Python/SQL, `ai_context_summary.json` (RAG knowledge base), & temuan/rekomendasi bisnis.                   | FS & AE     |
| **Minggu 3 (4–10 Des)**     | Model prediksi kebutuhan cup harian (_Side Quest DS #3_), integrasi penuh dasbor + seeding data ke PostgreSQL produksi, & validasi ketepatan angka dasbor serta jawaban AI terhadap ground truth. | FS & AE     |
| **Minggu 4 (11–22 Des)**    | Pengujian edge cases data (missing/kosong/tanggal tanpa transaksi), dukungan sesi demo ke Kak Olivia, dan finalisasi dokumentasi README divisi DS.                                                | Seluruh Tim |
