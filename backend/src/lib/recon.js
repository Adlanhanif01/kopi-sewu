// Aturan rekonsiliasi shift (docs/handoff-ds/04_kontrak..., bagian 3 poin 1,2,4):
//  - cup_tercatat_sistem HANYA dari transaksi unit_type = 'cup' (botol tidak mengurangi stok cup)
//  - cup_sisa NULL  -> data_tidak_lengkap (NULL YGY BUKAN NOL)
//  - selisih_tinggi : |selisih_cup| >= 3  ATAU |selisih_tunai| > 30.000
//  - perlu_cek      : |selisih_cup| 1..2  ATAU |selisih_tunai| 5.001..30.000
//  - cocok          : selisih_cup = 0 dan |selisih_tunai| <= 5.000
//  - shift yang masih 'aktif' (belum ditutup) -> 'berjalan', tidak dihitung sebagai selisih
// Dipakai sebagai CTE `recon` ($1 start, $2 end, $3 cart).

export const RECON_CTE = `
tx_by_shift AS (
  SELECT t.shift_id,
         COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type = 'cup'), 0)::int                    AS cup_sys,
         COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type = 'botol'), 0)::int                  AS botol_sys,
         COALESCE(SUM(t.total_price) FILTER (WHERE t.payment_method = 'Tunai'), 0)::float8  AS tunai_sys,
         COALESCE(SUM(t.total_price) FILTER (WHERE t.payment_method = 'QRIS'), 0)::float8   AS qris_sys,
         COALESCE(SUM(t.total_price) FILTER (WHERE t.payment_method = 'Tidak Diketahui'), 0)::float8 AS unk_sys
    FROM transactions t GROUP BY t.shift_id
),
recon AS (
  SELECT s.shift_id,
         to_char(s.shift_date,'YYYY-MM-DD') AS shift_date,
         s.cart_id, c.cart_name, s.location_id, l.location_name, s.mode_operasi, s.weather, s.status AS shift_status,
         to_char(s.start_time,'HH24:MI') AS start_hm, to_char(s.end_time,'HH24:MI') AS end_hm,
         s.cup_dibawa, s.cup_sisa,
         (s.cup_dibawa - s.cup_sisa)                           AS cup_terpakai_fisik,
         COALESCE(x.cup_sys,0)                                 AS cup_tercatat_sistem,
         COALESCE(x.botol_sys,0)                               AS botol_tercatat_sistem,
         (s.cup_dibawa - s.cup_sisa) - COALESCE(x.cup_sys,0)   AS selisih_cup,
         s.setoran_tunai_fisik,
         COALESCE(x.tunai_sys,0)                               AS expected_tunai_sistem,
         s.setoran_tunai_fisik - COALESCE(x.tunai_sys,0)       AS selisih_tunai_idr,
         s.mutasi_qris_aktual,
         COALESCE(x.qris_sys,0)                                AS expected_qris_sistem,
         s.mutasi_qris_aktual - COALESCE(x.qris_sys,0)         AS selisih_qris_idr,
         COALESCE(x.unk_sys,0)                                 AS nominal_metode_tidak_diketahui,
         CASE
           WHEN s.status = 'aktif'    THEN 'berjalan'
           WHEN s.cup_sisa IS NULL    THEN 'data_tidak_lengkap'
           WHEN ABS((s.cup_dibawa - s.cup_sisa) - COALESCE(x.cup_sys,0)) >= 3
             OR ABS(s.setoran_tunai_fisik - COALESCE(x.tunai_sys,0)) > 30000 THEN 'selisih_tinggi'
           WHEN ABS((s.cup_dibawa - s.cup_sisa) - COALESCE(x.cup_sys,0)) BETWEEN 1 AND 2
             OR ABS(s.setoran_tunai_fisik - COALESCE(x.tunai_sys,0)) BETWEEN 5001 AND 30000 THEN 'perlu_cek'
           ELSE 'cocok'
         END AS reconciliation_status
    FROM shifts s
    JOIN carts c ON c.cart_id = s.cart_id
    JOIN locations l ON l.location_id = s.location_id
    LEFT JOIN tx_by_shift x ON x.shift_id = s.shift_id
   WHERE s.shift_date BETWEEN $1::date AND $2::date AND ($3::text = 'ALL' OR s.cart_id = $3::text)
)`;

export const RECON_STATUSES = [
  "cocok",
  "perlu_cek",
  "selisih_tinggi",
  "data_tidak_lengkap",
  "berjalan",
];
