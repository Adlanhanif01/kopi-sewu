import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "../db/pool.js";

// Kelola akun staf (khusus admin; pemasangan middleware ada di routes/index.js).
//   GET    /api/v1/admin/staff            daftar staf aktif
//   POST   /api/v1/admin/staff            daftarkan staf baru
//   PATCH  /api/v1/admin/staff/:user_id   pindah gerobak tugas dan/atau reset kata sandi
//   DELETE /api/v1/admin/staff/:user_id   hapus staf (atau nonaktifkan bila punya riwayat)
const router = Router();

const createSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(1, "Nama lengkap wajib diisi")
    .max(80, "Nama maksimal 80 karakter"),
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter")
    .max(40, "Username maksimal 40 karakter")
    .regex(
      /^[A-Za-z0-9._-]+$/,
      "Username hanya boleh huruf, angka, titik, garis bawah, dan strip",
    ),
  // bcrypt hanya membaca 72 byte pertama, jadi dibatasi 72.
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter")
    .refine(
      (v) => Buffer.byteLength(v) <= 72,
      "Kata sandi terlalu panjang (maks. 72 karakter)",
    ),
  assigned_cart_id: z
    .string()
    .trim()
    .min(1, "Pilih gerobak untuk staf ini")
    .max(10),
});

// ID berformat tetap STF-001, STF-002, ... (lanjut dari nomor terbesar yang ada)
async function nextStaffId() {
  const { rows } = await query(
    "SELECT user_id FROM users WHERE user_id LIKE 'STF-%'",
  );
  const max = rows.reduce(
    (m, r) => Math.max(m, parseInt(r.user_id.slice(4), 10) || 0),
    0,
  );
  return `STF-${String(max + 1).padStart(3, "0")}`;
}

const toStaff = (r) => ({
  user_id: r.user_id,
  full_name: r.full_name,
  username: r.username,
  assigned_cart_id: r.assigned_cart_id,
  cart_name: r.cart_name ?? null,
  is_account_active: r.is_account_active,
  created_at: r.created_at,
});

const SELECT_STAFF = `
  SELECT u.user_id, u.full_name, u.username, u.assigned_cart_id, c.cart_name, u.is_account_active, u.created_at
    FROM users u LEFT JOIN carts c ON c.cart_id = u.assigned_cart_id`;

router.get("/", async (req, res, next) => {
  try {
    const { rows } = await query(
      `${SELECT_STAFF} WHERE u.role = 'staff' AND u.is_account_active = TRUE ORDER BY u.created_at DESC, u.user_id`,
    );
    // Daftar gerobak asli dari DB, dipakai dropdown "Gerobak tugas" supaya selalu cocok dengan tabel carts.
    const carts = await query(
      "SELECT cart_id, cart_name FROM carts ORDER BY cart_id",
    );
    res.json({ staff: rows.map(toStaff), carts: carts.rows });
  } catch (e) {
    next(e);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0].message,
      });
    }
    const { full_name, username, password, assigned_cart_id } = parsed.data;

    const cart = await query("SELECT cart_id FROM carts WHERE cart_id = $1", [
      assigned_cart_id,
    ]);
    if (!cart.rows[0]) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Gerobak yang dipilih tidak ditemukan",
      });
    }
    const dup = await query("SELECT 1 FROM users WHERE username = $1", [
      username,
    ]);
    if (dup.rows[0]) {
      return res.status(409).json({
        error: "CONFLICT",
        message: "Username sudah dipakai. Gunakan username lain.",
      });
    }

    const hash = await bcrypt.hash(password, 10);
    let userId = null;
    for (let attempt = 0; attempt < 5 && !userId; attempt++) {
      const candidate = await nextStaffId();
      try {
        await query(
          `INSERT INTO users (user_id, full_name, username, password_hash, role, assigned_cart_id)
           VALUES ($1, $2, $3, $4, 'staff', $5)`,
          [candidate, full_name, username, hash, assigned_cart_id],
        );
        userId = candidate;
      } catch (e) {
        if (e.code !== "23505") throw e;
        // Bentrok: username kembar (409) atau nomor ID dipakai admin lain barusan (coba lagi)
        const again = await query("SELECT 1 FROM users WHERE username = $1", [
          username,
        ]);
        if (again.rows[0]) {
          return res.status(409).json({
            error: "CONFLICT",
            message: "Username sudah dipakai. Gunakan username lain.",
          });
        }
      }
    }
    if (!userId) throw new Error("Gagal membuat ID staf, coba lagi");
    const { rows } = await query(`${SELECT_STAFF} WHERE u.user_id = $1`, [
      userId,
    ]);
    res.status(201).json({ staff: toStaff(rows[0]) });
  } catch (e) {
    next(e);
  }
});

const patchSchema = z
  .object({
    assigned_cart_id: z
      .string()
      .trim()
      .min(1, "Pilih gerobak untuk staf ini")
      .max(10),
    password: z
      .string()
      .min(8, "Kata sandi minimal 8 karakter")
      .refine(
        (v) => Buffer.byteLength(v) <= 72,
        "Kata sandi terlalu panjang (maks. 72 karakter)",
      ),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Tidak ada perubahan yang dikirim");

router.patch("/:user_id", async (req, res, next) => {
  try {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({
          error: "VALIDATION_ERROR",
          message: parsed.error.issues[0].message,
        });
    }
    const { assigned_cart_id, password } = parsed.data;
    const found = await query(
      "SELECT user_id FROM users WHERE user_id = $1 AND role = 'staff'",
      [req.params.user_id],
    );
    if (!found.rows[0])
      return res
        .status(404)
        .json({ error: "NOT_FOUND", message: "Akun staf tidak ditemukan" });
    if (assigned_cart_id) {
      const cart = await query("SELECT 1 FROM carts WHERE cart_id = $1", [
        assigned_cart_id,
      ]);
      if (!cart.rows[0])
        return res
          .status(400)
          .json({
            error: "VALIDATION_ERROR",
            message: "Gerobak yang dipilih tidak ditemukan",
          });
    }
    const hash = password ? await bcrypt.hash(password, 10) : null;
    await query(
      `UPDATE users SET assigned_cart_id = COALESCE($2, assigned_cart_id), password_hash = COALESCE($3, password_hash)
        WHERE user_id = $1`,
      [req.params.user_id, assigned_cart_id ?? null, hash],
    );
    const { rows } = await query(`${SELECT_STAFF} WHERE u.user_id = $1`, [
      req.params.user_id,
    ]);
    res.json({ staff: toStaff(rows[0]), password_changed: Boolean(password) });
  } catch (e) {
    next(e);
  }
});

router.delete("/:user_id", async (req, res, next) => {
  try {
    const { user_id } = req.params;
    // Hanya akun role 'staff'. Akun admin tidak bisa dihapus lewat rute ini.
    const found = await query(
      "SELECT user_id FROM users WHERE user_id = $1 AND role = 'staff'",
      [user_id],
    );
    if (!found.rows[0]) {
      return res
        .status(404)
        .json({ error: "NOT_FOUND", message: "Akun staf tidak ditemukan" });
    }

    // Staf yang pernah mencatat shift/transaksi TIDAK dihapus permanen agar riwayat & rekonsiliasi tetap utuh.
    const used = await query(
      `SELECT 1 FROM shifts WHERE staff_user_id = $1
       UNION ALL SELECT 1 FROM transactions WHERE staff_user_id = $1 LIMIT 1`,
      [user_id],
    );
    if (used.rows[0]) {
      await query(
        "UPDATE users SET is_account_active = FALSE WHERE user_id = $1",
        [user_id],
      );
      return res.json({
        user_id,
        mode: "deactivated",
        message:
          "Staf memiliki riwayat penjualan, akun dinonaktifkan dan tidak bisa login lagi.",
      });
    }
    await query("DELETE FROM users WHERE user_id = $1", [user_id]);
    res.json({ user_id, mode: "deleted", message: "Akun staf dihapus." });
  } catch (e) {
    next(e);
  }
});

export default router;
