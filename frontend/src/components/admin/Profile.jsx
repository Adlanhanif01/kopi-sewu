import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { api } from "../../lib/api.js";
import { useAuth } from "../../lib/auth.jsx";

export function Avatar({ user, initials, className = "size-9" }) {
  return (
    <span
      className={`${className} grid shrink-0 place-items-center overflow-hidden rounded-xl bg-amber-soft text-xs font-bold text-amber-deep`}
    >
      {user.avatar ? (
        <img src={user.avatar} alt="" className="size-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

export const transition = (fn) =>
  document.startViewTransition
    ? document.startViewTransition(() => flushSync(fn))
    : fn();

// Potong tengah jadi 256x256 agar foto kecil (sekitar puluhan KB).
async function shrink(file) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  c.getContext("2d").drawImage(
    img,
    (img.width - side) / 2,
    (img.height - side) / 2,
    side,
    side,
    0,
    0,
    256,
    256,
  );
  return c.toDataURL("image/jpeg", 0.82);
}

export function ProfileSheet({ onClose }) {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user.full_name);
  const [avatar, setAvatar] = useState(user.avatar ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pick = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      setAvatar(await shrink(file));
      setError("");
    } catch {
      setError("Foto tidak bisa dibaca. Coba JPG atau PNG.");
    }
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ full_name: name, avatar }),
      });
      updateUser(r.user);
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Edit profil"
        data-profile
        className="ks-sheet max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-cream p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] lg:pb-5 text-dark lg:w-96 lg:rounded-3xl"
      >
        <h2 className="text-xl font-bold">Edit profil</h2>
        <div className="my-4 flex items-center gap-4">
          <Avatar
            user={{ avatar }}
            initials={name.slice(0, 2).toUpperCase()}
            className="ks-sheet-avatar size-20"
          />
          <div>
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-white px-4 text-sm font-semibold focus-within:outline-2">
              Pilih foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={pick}
                className="sr-only"
              />
            </label>
            {avatar && (
              <button
                type="button"
                onClick={() => setAvatar(null)}
                className="ml-2 min-h-11 text-sm text-red"
              >
                Hapus
              </button>
            )}
          </div>
        </div>
        <label className="block text-sm font-semibold">
          Nama
          <input
            autoFocus
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl bg-white px-3 text-base"
          />
        </label>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red">
            {error}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 flex-1 rounded-xl bg-white font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy || !name.trim()}
            className="min-h-11 flex-1 rounded-xl bg-dark font-semibold text-cream disabled:opacity-50"
          >
            {busy ? "Menyimpan…" : "Simpan profil"}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
