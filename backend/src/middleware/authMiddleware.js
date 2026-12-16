import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

// Token kosong/tidak valid/kedaluwarsa -> 401 (frontend otomatis logout).
// Role tidak cukup -> 403.
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "UNAUTHENTICATED", message: "Token tidak ditemukan" });
  }

  try {
    const token = authHeader.split(" ")[1];
    req.user = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] }); // berisi { user_id, role, assigned_cart_id }
    next();
  } catch (err) {
    return res.status(401).json({
      error: "TOKEN_INVALID",
      message: "Token tidak valid atau kedaluwarsa",
    });
  }
};

const requireRole =
  (...allowedRoles) =>
  (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "FORBIDDEN", message: "Akses ditolak untuk role ini" });
    }
    next();
  };

export default { verifyToken, requireRole };
