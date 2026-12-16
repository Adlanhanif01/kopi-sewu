// Error HTTP berformat { status, code, message } yang dibaca middleware/error.js.
export function httpError(status, code, message) {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  return e;
}
