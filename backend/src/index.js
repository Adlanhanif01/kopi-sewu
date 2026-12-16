import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { startSpreadsheetSync } from "./lib/spreadsheetSync.js";

if (env.jwtSecret && env.jwtSecret.length < 32) {
  console.warn(
    "[karsa-backend] PERINGATAN: JWT_SECRET kurang dari 32 karakter. Pakai acak panjang: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
  );
}
if (!env.jwtSecret) {
  console.warn(
    "[karsa-backend] PERINGATAN: JWT_SECRET belum diisi di .env, login tidak akan berfungsi.",
  );
}

createApp().listen(env.port, (error) => {
  if (error) {
    const reason = error.code === "EADDRINUSE"
      ? `Port ${env.port} sudah digunakan. Hentikan backend lama sebelum menjalankan server lagi.`
      : error.message;
    console.error(`[karsa-backend] Gagal memulai server: ${reason}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `[karsa-backend] http://localhost:${env.port}/api/v1/health (mock=${env.useMockData})`,
  );
  startSpreadsheetSync();
});
