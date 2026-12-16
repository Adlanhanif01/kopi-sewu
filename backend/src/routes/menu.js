import { Router } from "express";
import { query } from "../db/pool.js";

// Katalog menu PUBLIK.
//   GET /api/v1/menu
//   -> { menu: [{ menu_id, menu_name, category, unit_type, price, image_url|null, is_available }] }
const router = Router();

/** Tautan Google Drive (.../file/d/<ID>/view atau ?id=<ID>) -> URL thumbnail yang bisa dipakai <img>. */
export function driveImageUrl(url, size = 800) {
  if (!url) return null;
  const id =
    url.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1] ??
    url.match(/[?&]id=([A-Za-z0-9_-]+)/)?.[1];
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w${size}` : null;
}

router.get("/", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT menu_id, menu_name, category, unit_type, price, image_gdrive_url, is_available
         FROM menu
        ORDER BY menu_id`,
    );
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json({
      menu: rows.map((r) => ({
        menu_id: r.menu_id,
        menu_name: r.menu_name,
        category: r.category,
        unit_type: r.unit_type,
        price: r.price,
        image_url: driveImageUrl(r.image_gdrive_url),
        is_available: r.is_available,
      })),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
