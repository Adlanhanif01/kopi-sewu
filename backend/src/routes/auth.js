import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import auth from "../middleware/authMiddleware.js";

const router = Router();

// Hash tiruan: dipakai membandingkan sandi saat username tidak ada, supaya waktu respons
// "user tidak ada" sama lambatnya dengan "sandi salah" (anti user-enumeration lewat timing).
const DUMMY_HASH = bcrypt.hashSync("tidak-dipakai-untuk-login", 10);

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi").max(40),
  password: z.string().min(1, "Kata sandi wajib diisi").max(200),
});

const publicUser = (u) => ({
  user_id: u.user_id,
  full_name: u.full_name,
  username: u.username,
  role: u.role,
  assigned_cart_id: u.assigned_cart_id,
  avatar: u.avatar ?? null,
});

// POST /api/v1/auth/login
router.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0].message,
      });
    }
    if (!env.jwtSecret) {
      return res.status(500).json({
        error: "INTERNAL_ERROR",
        message: "Server belum dikonfigurasi (JWT_SECRET)",
      });
    }
    const { username, password } = parsed.data;

    const { rows } = await query(
      `SELECT user_id, full_name, username, password_hash, role, assigned_cart_id, is_account_active,
              to_jsonb(users)->>'avatar' AS avatar
         FROM users WHERE username = $1`,
      [username],
    );
    const u = rows[0];
    // Pesan sengaja sama untuk "user tidak ada" dan "sandi salah" (anti user-enumeration).
    const match = await bcrypt.compare(
      password,
      u?.password_hash ?? DUMMY_HASH,
    );
    const ok = !!u && match;
    if (!ok) {
      return res.status(401).json({
        error: "INVALID_CREDENTIALS",
        message: "Username atau kata sandi salah.",
      });
    }
    if (!u.is_account_active) {
      return res.status(403).json({
        error: "ACCOUNT_DISABLED",
        message: "Akun dinonaktifkan. Hubungi admin Kopi Sewu.",
      });
    }

    const token = jwt.sign(
      {
        user_id: u.user_id,
        role: u.role,
        assigned_cart_id: u.assigned_cart_id,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn, algorithm: "HS256" },
    );
    res.json({ token, user: publicUser(u) });
  } catch (e) {
    next(e);
  }
});

// GET /api/v1/auth/me  (memvalidasi token & mengambil profil terkini)
router.get("/me", auth.verifyToken, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT user_id, full_name, username, role, assigned_cart_id, is_account_active,
              to_jsonb(users)->>'avatar' AS avatar
         FROM users WHERE user_id = $1`,
      [req.user.user_id],
    );
    if (!rows[0] || !rows[0].is_account_active) {
      return res.status(401).json({
        error: "TOKEN_INVALID",
        message: "Akun tidak ditemukan atau nonaktif",
      });
    }
    res.json({ user: publicUser(rows[0]) });
  } catch (e) {
    next(e);
  }
});

const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Nama wajib diisi").max(80),
  avatar: z
    .string()
    .max(200000, "Ukuran foto terlalu besar")
    .regex(
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/,
      "Format foto tidak didukung",
    )
    .nullable(),
});

// PATCH /api/v1/auth/me  (admin mengubah nama & fotonya sendiri)
router.patch(
  "/me",
  auth.verifyToken,
  auth.requireRole("admin"),
  async (req, res, next) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({
          error: "VALIDATION_ERROR",
          message: parsed.error.issues[0].message,
        });
    }
    try {
      const { rows } = await query(
        `UPDATE users SET full_name = $2, avatar = $3
        WHERE user_id = $1 AND is_account_active
        RETURNING user_id, full_name, username, role, assigned_cart_id, avatar`,
        [req.user.user_id, parsed.data.full_name, parsed.data.avatar],
      );
      if (!rows[0]) {
        return res
          .status(401)
          .json({
            error: "TOKEN_INVALID",
            message: "Akun tidak ditemukan atau nonaktif",
          });
      }
      res.json({ user: publicUser(rows[0]) });
    } catch (e) {
      next(e);
    }
  },
);

export default router;
