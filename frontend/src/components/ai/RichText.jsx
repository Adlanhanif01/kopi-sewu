// Merender jawaban AI (teks biasa dengan **tebal**, daftar, dan judul sederhana) menjadi elemen React.
// Tanpa dangerouslySetInnerHTML, jadi aman dari injeksi HTML.

function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.length > 4 && part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-bold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

function parse(text) {
  const blocks = [];
  let cur = null;
  for (const raw of String(text ?? "")
    .replace(/\r/g, "")
    .split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      cur = null;
      continue;
    }
    const ul = line.match(/^\s*[-*•]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
    const head = line.match(/^#{1,4}\s+(.*)/);
    if (ul || ol) {
      const kind = ul ? "ul" : "ol";
      if (cur?.kind !== kind) {
        cur = { kind, items: [] };
        blocks.push(cur);
      }
      cur.items.push((ul || ol)[1]);
    } else if (head) {
      blocks.push({ kind: "h", text: head[1] });
      cur = null;
    } else if (cur?.kind === "p") {
      cur.lines.push(line);
    } else {
      cur = { kind: "p", lines: [line] };
      blocks.push(cur);
    }
  }
  return blocks;
}

export default function RichText({ text }) {
  return (
    <div className="space-y-2.5 break-words">
      {parse(text).map((b, i) => {
        if (b.kind === "h")
          return (
            <p key={i} className="font-bold text-espresso">
              {inline(b.text)}
            </p>
          );
        if (b.kind === "ul" || b.kind === "ol") {
          const Tag = b.kind;
          return (
            <Tag
              key={i}
              className={`space-y-1 pl-5 marker:text-amber-deep ${b.kind === "ul" ? "list-disc" : "list-decimal"}`}
            >
              {b.items.map((it, j) => (
                <li key={j}>{inline(it)}</li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={i}>
            {b.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
