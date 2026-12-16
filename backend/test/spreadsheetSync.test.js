import { test } from "node:test";
import assert from "node:assert/strict";
import { validateWebhookResponse } from "../src/lib/spreadsheetSync.js";

test("Apps Script HTML response reports deployment/access diagnostics", async () => {
  await assert.rejects(
    validateWebhookResponse(
      new Response("<html>sign in</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
      1,
    ),
    /HTTP 200 dengan text\/html, bukan JSON.*URL \/exec.*izin akses/,
  );
});

test("Apps Script confirms every event before marking the batch successful", async () => {
  await assert.rejects(
    validateWebhookResponse(
      new Response(JSON.stringify({ ok: true, processed: 1 }), {
        headers: { "content-type": "application/json" },
      }),
      2,
    ),
    /mengonfirmasi 1 dari 2 transaksi/,
  );
  await assert.doesNotReject(
    validateWebhookResponse(
      new Response(JSON.stringify({ ok: true, processed: 2 }), {
        headers: { "content-type": "application/json" },
      }),
      2,
    ),
  );
});
