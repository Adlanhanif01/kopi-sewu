import { Router } from "express";
import health from "./health.js";
import auth from "./auth.js";
import dashboard from "./dashboard.js";
import staff from "./staff.js";
import admin from "./admin.js";
import menu from "./menu.js";
import ai from "./ai.js";
import locations from "./locations.js";
import carts from "./carts.js";
import shifts from "./shifts.js";
import transactions from "./transactions.js";
import authMw from "../middleware/authMiddleware.js";
import { loadStaff } from "../middleware/staffContext.js";

const router = Router();
router.use("/health", health); // publik
router.use("/menu", menu); // publik (katalog menu dari DB)
router.use("/carts", carts); // publik (peta live: /active + /stream SSE)
router.use("/auth", auth); // publik (login) + /me (token)
router.use(
  "/dashboard",
  authMw.verifyToken,
  authMw.requireRole("admin"),
  dashboard,
); // khusus admin
router.use(
  "/admin/staff",
  authMw.verifyToken,
  authMw.requireRole("admin"),
  staff,
); // kelola akun staf (admin)
router.use("/ai", authMw.verifyToken, authMw.requireRole("admin"), ai); // Express -> FastAPI Tim AE (POST /ai/chat)
router.use("/admin", authMw.verifyToken, authMw.requireRole("admin"), admin); // armada, transaksi, menu (admin)

// Portal staf: lokasi (staf & admin) + shift + transaksi harian (khusus staf).
router.use(
  "/locations",
  authMw.verifyToken,
  authMw.requireRole("staff", "admin"),
  locations,
);
const staffOnly = [authMw.verifyToken, authMw.requireRole("staff"), loadStaff];
router.use("/shifts", ...staffOnly, shifts);
router.use("/transactions", ...staffOnly, transactions);
// Berikutnya (lihat docs/KONTRAK_API.md): /export

export default router;
