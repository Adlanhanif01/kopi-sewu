/** Judul bagian: judul + keterangan singkat (tanpa label kecil di atasnya). */
export default function SectionHead({
  title,
  subtitle,
  right,
  center = false,
}) {
  return (
    <div
      className={`mb-5 flex flex-col gap-4 sm:mb-7 ${
        center
          ? "items-center text-center"
          : "justify-between md:flex-row md:items-end"
      }`}
    >
      <div className="min-w-0">
        <h2 className="text-[1.65rem] leading-[1.12] text-espresso sm:text-[2.25rem]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">
            {subtitle}
          </p>
        )}
      </div>
      {right}
    </div>
  );
}
