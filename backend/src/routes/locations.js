import { Router } from "express";
import { query } from "../db/pool.js";

// GET /api/v1/locations -> { locations: [{ location_id, location_name, area, latitude, longitude }] }  (staf & admin)
// (Katalog menu ada di routes/menu.js dan bersifat publik.)
const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT location_id, location_name, area, latitude, longitude
         FROM locations ORDER BY location_id`,
    );
    res.json({ locations: rows });
  } catch (e) {
    next(e);
  }
});

export default router;
