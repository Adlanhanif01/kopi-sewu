import { query } from "../db/pool.js";

// Dipasang SETELAH verifyToken + requireRole("staff").
// Membaca akun dari DB (bukan dari isi JWT) supaya staf yang dinonaktifkan/dipindah gerobak
// langsung berlaku tanpa menunggu token kedaluwarsa.
export async function loadStaff(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT user_id, full_name, assigned_cart_id, is_account_active
         FROM users WHERE user_id = $1 AND role = 'staff'`,
      [req.user.user_id],
    );
    const u = rows[0];
    if (!u || !u.is_account_active) {
      return res.status(401).json({
        error: "TOKEN_INVALID",
        message: "Akun tidak ditemukan atau nonaktif",
      });
    }
    if (!u.assigned_cart_id) {
      return res.status(403).json({
        error: "NO_CART_ASSIGNED",
        message: "Akun Anda belum ditugaskan ke gerobak. Hubungi admin.",
      });
    }
    req.staff = {
      user_id: u.user_id,
      full_name: u.full_name,
      cart_id: u.assigned_cart_id,
    };
    next();
  } catch (e) {
    next(e);
  }
}
