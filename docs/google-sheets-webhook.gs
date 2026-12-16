const HEADERS = [
  "transaction_id",
  "timestamp",
  "shift_id",
  "cart_id",
  "cart_name",
  "staff_alias",
  "location_name",
  "menu_id",
  "menu_name",
  "category",
  "unit_type",
  "qty",
  "unit_price",
  "total_price",
  "hpp_asumsi_total",
  "payment_method",
  "order_type",
  "version",
];
const VERSION_COLUMN = HEADERS.length;

function doPost(e) {
  const properties = PropertiesService.getScriptProperties();
  let payload;
  try {
    payload = JSON.parse(e.postData.contents);
  } catch {
    return output_({ ok: false, error: "invalid_json" });
  }
  const expectedToken = properties.getProperty("SPREADSHEET_SYNC_TOKEN");
  if (!expectedToken || payload.token !== expectedToken) {
    return output_({ ok: false, error: "unauthorized" });
  }
  if (!Array.isArray(payload.events)) {
    return output_({ ok: false, error: "invalid_events" });
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const sheet = getSheet_(properties);
    applyEvents_(sheet, payload.events);
    return output_({ ok: true, processed: payload.events.length });
  } catch {
    return output_({ ok: false, error: "sheet_write_failed" });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function getSheet_(properties) {
  const spreadsheetId = properties.getProperty("SPREADSHEET_ID");
  if (!spreadsheetId) throw new Error("Missing SPREADSHEET_ID");
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const sheetName = properties.getProperty("SHEET_NAME") || "Transaksi";
  const sheet = spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  } else {
    const headers = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (HEADERS.some((header, index) => headers[index] !== header)) {
      throw new Error("Unexpected transaction sheet headers");
    }
  }
  return sheet;
}

function applyEvents_(sheet, events) {
  let rows = readRows_(sheet);
  const indexes = new Map(rows.map((row, index) => [String(row[0]), index]));
  const deleteRows = [];
  for (const event of events) {
    if (event.action !== "delete" || !event.transaction_id) continue;
    const index = indexes.get(String(event.transaction_id));
    if (index === undefined) continue;
    if (Number(rows[index][VERSION_COLUMN - 1]) <= Number(event.version)) {
      deleteRows.push(index + 2);
      indexes.delete(String(event.transaction_id));
    }
  }
  deleteRows.sort((a, b) => b - a).forEach((row) => sheet.deleteRow(row));

  rows = readRows_(sheet);
  const currentIndexes = new Map(
    rows.map((row, index) => [String(row[0]), index + 2]),
  );
  const appendRows = [];
  for (const event of events) {
    if (event.action !== "upsert" || !event.transaction) continue;
    const id = String(event.transaction_id);
    const row = toRow_(event.transaction, event.version);
    const rowNumber = currentIndexes.get(id);
    if (rowNumber === undefined) {
      currentIndexes.set(id, sheet.getLastRow() + appendRows.length + 1);
      appendRows.push(row);
      continue;
    }
    const storedVersion = Number(
      sheet.getRange(rowNumber, VERSION_COLUMN).getValue(),
    );
    if (storedVersion < Number(event.version)) {
      sheet.getRange(rowNumber, 1, 1, HEADERS.length).setValues([row]);
    }
  }
  if (appendRows.length) {
    sheet
      .getRange(sheet.getLastRow() + 1, 1, appendRows.length, HEADERS.length)
      .setValues(appendRows);
  }
}

function readRows_(sheet) {
  const lastRow = sheet.getLastRow();
  return lastRow < 2
    ? []
    : sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
}

function toRow_(transaction, version) {
  return [
    transaction.transaction_id,
    transaction.timestamp,
    transaction.shift_id,
    transaction.cart_id,
    transaction.cart_name,
    transaction.staff_alias,
    transaction.location_name,
    transaction.menu_id,
    transaction.menu_name,
    transaction.category,
    transaction.unit_type,
    transaction.qty,
    transaction.unit_price,
    transaction.total_price,
    transaction.hpp_asumsi_total,
    transaction.payment_method,
    transaction.order_type,
    version,
  ];
}

function output_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
