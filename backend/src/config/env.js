import "dotenv/config";

const bool = (v, d = false) =>
  v === undefined ? d : String(v).toLowerCase() === "true";

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL ?? "",
  databaseSsl: bool(process.env.DATABASE_SSL, true),
  useMockData: bool(process.env.USE_MOCK_DATA, true),
  jwtSecret: process.env.JWT_SECRET ?? "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "8h",
  // Jam closing (WIB, "HH:MM"). Lewat jam ini staf tidak bisa mengubah/menambah transaksi hari itu.
  staffClosingTime: process.env.STAFF_CLOSING_TIME ?? "22:00",
  aiServiceUrl: process.env.AI_SERVICE_URL ?? "http://localhost:8000",
  aiTimeoutMs: Number(process.env.AI_SERVICE_TIMEOUT_MS ?? 15000),
  // Nama tempat dari koordinat GPS gerobak. Tanpa kunci Google memakai OpenStreetMap Nominatim.
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? "",
  // Mati otomatis saat `node --test` supaya tes tidak memanggil jaringan.
  reverseGeocode: bool(
    process.env.REVERSE_GEOCODE,
    !process.env.NODE_TEST_CONTEXT,
  ),
  spreadsheetUrl: process.env.SPREADSHEET_URL ?? "",
  spreadsheetWebhookUrl: process.env.SPREADSHEET_WEBHOOK_URL ?? "",
  spreadsheetWebhookToken: process.env.SPREADSHEET_WEBHOOK_TOKEN ?? "",
  spreadsheetSyncIntervalMs: Number(
    process.env.SPREADSHEET_SYNC_INTERVAL_MS ?? 10000,
  ),
};
