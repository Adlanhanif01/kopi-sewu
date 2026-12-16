import { Router } from "express";
import { getSnapshot, frame, addClient, removeClient } from "../lib/cartHub.js";
import { now } from "../lib/clock.js";

// Peta publik (tanpa login):
//   GET /api/v1/carts/active   snapshot { generated_at, day_closed, carts[aktif], closed[tutup] }
//   GET /api/v1/carts/stream   SSE: event "carts" berisi snapshot yang sama setiap ada perubahan
const router = Router();

router.get("/active", async (req, res, next) => {
  try {
    const snap = await getSnapshot();
    res.set("Cache-Control", "no-store");
    res.json({ generated_at: now().toISOString(), ...snap });
  } catch (e) {
    next(e);
  }
});

router.get("/stream", async (req, res, next) => {
  try {
    const snap = await getSnapshot();
    if (!addClient(res)) {
      return res
        .status(503)
        .json({
          error: "BUSY",
          message: "Terlalu banyak koneksi. Muat ulang sebentar lagi.",
        });
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // nginx/Render: jangan menahan (buffer) aliran
    });
    res.write("retry: 5000\n\n");
    res.write(frame(snap));
    res.flushHeaders?.();
    req.on("close", () => removeClient(res));
  } catch (e) {
    next(e);
  }
});

export default router;
