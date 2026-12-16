// Uji katalog menu publik (DB in-memory via pg-mem)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";

process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.USE_MOCK_DATA = "true";
process.env.NODE_ENV = "test";

let server, base;

before(async () => {
  const { setPool } = await import("../src/db/pool.js");
  const { createApp } = await import("../src/app.js");
  const db = newDb();
  db.public.none(`
    CREATE TABLE menu (
      menu_id varchar(10) PRIMARY KEY, category varchar(20) NOT NULL, menu_name varchar(60) NOT NULL,
      unit_type varchar(10) NOT NULL, price integer NOT NULL, hpp_asumsi integer NOT NULL,
      image_filename varchar(100), image_gdrive_url text, is_available boolean NOT NULL DEFAULT true);
    INSERT INTO menu (menu_id, category, menu_name, unit_type, price, hpp_asumsi, image_gdrive_url) VALUES
      ('MNU-01','Kopi','Butterscotch','cup',18000,8500,'https://drive.google.com/file/d/ABC_123-x/view?usp=drivesdk'),
      ('MNU-13','Botolan','Botolan 1 Liter','botol',75000,36000,NULL);`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
});
after(() => server?.close());

test("GET /menu publik, tanpa token", async () => {
  const res = await fetch(`${base}/menu`);
  assert.equal(res.status, 200);
  const { menu } = await res.json();
  assert.equal(menu.length, 2);
  assert.equal(menu[0].menu_name, "Butterscotch");
  assert.equal(
    menu[0].image_url,
    "https://drive.google.com/thumbnail?id=ABC_123-x&sz=w800",
  );
  assert.equal(menu[1].image_url, null);
});

test("GET /menu tidak membocorkan HPP", async () => {
  const { menu } = await (await fetch(`${base}/menu`)).json();
  for (const m of menu) {
    assert.equal("hpp_asumsi" in m, false);
    assert.equal("estimated_margin" in m, false);
  }
});
