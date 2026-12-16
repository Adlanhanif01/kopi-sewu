// Pembantu zod: pesan error selalu berbahasa Indonesia & seragam ({ error, message }).
import { httpError } from "./httpError.js";

// z.any().refine(...) dipilih agar pesan kustom muncul juga untuk field yang hilang
// (zod menolak "undefined" dengan pesan bawaan Inggris bila memakai z.string()/z.number()).
import { z } from "zod";

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

export const int = (label, min, max) =>
  z
    .any()
    .refine(
      (v) => isInt(v, min, max),
      `${label} harus bilangan bulat ${min}–${max}`,
    );

export const optInt = (label, min, max) =>
  z
    .any()
    .refine(
      (v) => v == null || isInt(v, min, max),
      `${label} harus bilangan bulat ${min}–${max}`,
    )
    .transform((v) => v ?? null);

export const oneOf = (label, list) =>
  z
    .any()
    .refine((v) => list.includes(v), `${label} wajib ${list.join(" atau ")}`);

export const optOneOf = (label, list) =>
  z
    .any()
    .refine(
      (v) => v == null || list.includes(v),
      `${label} harus ${list.join(" / ")}`,
    )
    .transform((v) => v ?? null);

export const text = (label, max = 100) =>
  z
    .any()
    .refine(
      (v) => typeof v === "string" && v.trim().length > 0,
      `${label} wajib diisi`,
    )
    .refine(
      (v) => typeof v !== "string" || v.trim().length <= max,
      `${label} terlalu panjang`,
    )
    .transform((v) => (typeof v === "string" ? v.trim() : v));

// Field yang tidak dikirim klien (mis. PATCH hanya mengirim "qty") diisi null SEBELUM divalidasi.
// Zod 4 menolak key yang benar-benar hilang pada z.any().refine().transform() dengan pesan Inggris
// "expected nonoptional, received undefined". Dengan null, field opsional (opt*) lolos dan field wajib
// (int/text/oneOf) tetap gagal dengan pesan Indonesia mereka sendiri.
function withNullDefaults(schema, body) {
  const out = { ...(body ?? {}) };
  for (const key of Object.keys(schema?.shape ?? {})) {
    if (out[key] === undefined) out[key] = null;
  }
  return out;
}

export function parseBody(schema, body) {
  const r = schema.safeParse(withNullDefaults(schema, body));
  if (!r.success)
    throw httpError(
      400,
      "VALIDATION_ERROR",
      r.error.issues[0]?.message ?? "Data tidak valid",
    );
  return r.data;
}

export const num = (label, min, max) =>
  z
    .any()
    .refine(
      (v) =>
        typeof v === "number" && Number.isFinite(v) && v >= min && v <= max,
      `${label} harus angka ${min} sampai ${max}`,
    );

export const optNum = (label, min, max) =>
  z
    .any()
    .refine(
      (v) =>
        v == null ||
        (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max),
      `${label} harus angka ${min} sampai ${max}`,
    )
    .transform((v) => v ?? null);
