import axios from "axios";

// Frontend HANYA bicara ke Express. Dilarang memanggil layanan AI/Gemini langsung.
export const API_BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;
export const SESSION_KEY = "ks_session";

export class ApiError extends Error {
  constructor(message, status = 0, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getToken() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY))?.token ?? null;
  } catch {
    return null;
  }
}

// Satu instance Axios untuk seluruh aplikasi (alamat dasar + header JSON).
const http = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
});

/**
 * @param {string} path  contoh: '/dashboard/summary'
 * @param {{method?: string, body?: string|object, headers?: object, signal?: AbortSignal, auth?: boolean}} options
 *   auth=false untuk endpoint publik (mis. login). `body` boleh string JSON atau objek.
 */
export async function api(
  path,
  { auth = true, headers, body, method = "GET", signal } = {},
) {
  const token = auth ? getToken() : null;
  try {
    const res = await http.request({
      url: path,
      method,
      data: body,
      signal,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
    });
    return res.data;
  } catch (e) {
    if (axios.isCancel(e)) throw e; // dibatalkan dengan AbortController: teruskan apa adanya
    // Tidak ada respons dari server (offline / server mati)
    if (!e.response) {
      throw new ApiError(
        "Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.",
      );
    }
    const { status, data } = e.response;
    // Token ditolak -> beri tahu AuthProvider agar logout otomatis
    if (status === 401 && auth && token)
      window.dispatchEvent(new Event("ks:unauthorized"));
    throw new ApiError(
      data?.message ?? `Terjadi kesalahan (HTTP ${status})`,
      status,
      data?.error ?? "",
    );
  }
}
