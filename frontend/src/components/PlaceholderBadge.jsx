// Penanda bagian yang masih memakai data contoh karena endpoint belum ada (lihat lib/endpoints.js).
// Arahkan kursor/tap untuk melihat endpoint yang ditunggu.
export default function PlaceholderBadge({
  show = true,
  endpoint,
  owner = "Backend",
}) {
  if (!show) return null;
  return (
    <span
      title={`Menunggu endpoint ${endpoint} (${owner})`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-amber/50 bg-amber-soft px-2.5 py-1 text-[11px] font-bold text-amber-deep"
    >
      <span className="size-1.5 rounded-full bg-amber" aria-hidden />
      Data contoh
    </span>
  );
}
