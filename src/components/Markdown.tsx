import type { ReactNode } from "react";

// Tiny, safe markdown renderer: paragraphs, bullet/checkbox lists, **bold**, `code`. No raw HTML.
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    out.push(t.startsWith("**")
      ? <strong key={i++}>{t.slice(2, -2)}</strong>
      : <code key={i++} className="rounded border border-border bg-secondary px-1 py-0.5 font-mono text-[0.8em]">{t.slice(1, -1)}</code>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2 text-sm">
      {blocks.map((b, bi) => {
        const lines = b.split("\n").filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*[-*]\s/.test(l))) {
          return (
            <ul key={bi} className="list-disc space-y-1 pl-5">
              {lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-*]\s(\[[ xX]\]\s)?/, (_, c) => (c ? (/x/i.test(c) ? "☑ " : "☐ ") : "")))}</li>)}
            </ul>
          );
        }
        if (/^#{1,4}\s/.test(b)) return <p key={bi} className="font-semibold">{inline(b.replace(/^#+\s/, ""))}</p>;
        return <p key={bi} className="whitespace-pre-line">{inline(lines.join("\n"))}</p>;
      })}
    </div>
  );
}
