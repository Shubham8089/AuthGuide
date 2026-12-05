import { Marked } from "marked";

const KEY_RE = /\[([a-z_]+\.[a-z0-9_.]+)\]/g;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Replace [claim.key] citations with private-use markers ⟦n⟧ (numbered by first appearance). Returns the keys in order. */
export function extractFootnotes(md: string): { text: string; keys: string[] } {
  const keys: string[] = [];
  const text = md.replace(KEY_RE, (_, k: string) => {
    let i = keys.indexOf(k);
    if (i < 0) i = keys.push(k) - 1;
    return `⟦${i + 1}⟧`;
  });
  return { text, keys };
}

const marked = new Marked({ gfm: true, breaks: false });
marked.use({
  renderer: {
    html: ({ text }) => esc(text), // raw HTML in the draft is shown as text, never injected
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      return /^(https?:|mailto:)/i.test(href) ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
    },
    image: ({ text }) => esc(text),
  },
});

/** Draft markdown -> sanitized HTML with numbered footnote chips. `sanitize` is DOMPurify.sanitize in the browser. */
export function renderDraftHtml(md: string, sanitize: (html: string) => string, idPrefix = "fn"): { html: string; keys: string[] } {
  const { text, keys } = extractFootnotes(md);
  let html = marked.parse(text, { async: false }) as string;
  html = html.replace(/⟦(\d+)⟧/g, (_, n: string) => `<a class="fn-chip" href="#${idPrefix}-${n}" title="Source ${n}">${n}</a>`);
  return { html: sanitize(html), keys };
}
