// Quote verification (specs §12 step 7). Pure, no I/O.

const ZERO_WIDTH = /[​-‍⁠﻿­]/g;

/**
 * Normalize text for comparison: unicode-normalize, unify quotes/dashes/ellipsis,
 * strip simple markdown decoration (links, emphasis, backticks), collapse whitespace, lowercase.
 * The same function is applied to both quote and source, so markdown noise cancels out.
 */
export function normalizeText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(ZERO_WIDTH, "")
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1") // [text](url) -> text
    .replace(/[*`]/g, "")
    .replace(/^\s{0,3}(#{1,6}|>|[-+]|\d+\.)\s+/gm, "") // heading / list / quote markers
    .replace(/\\([\\`*_{}\[\]()#+\-.!|>])/g, "$1") // markdown escapes
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * True if `quote` appears in `sourceText` after normalization.
 * A quote containing "..." (elision) is verified if every fragment appears, in order.
 */
export function verifyQuote(quote: string, sourceText: string): boolean {
  if (!quote || !sourceText) return false;
  const q = normalizeText(quote);
  const s = normalizeText(sourceText);
  if (!q || !s) return false;
  if (s.includes(q)) return true;

  if (q.includes("...")) {
    const parts = q.split("...").map((p) => p.trim()).filter((p) => p.length > 0);
    if (parts.length === 0) return false;
    let from = 0;
    for (const part of parts) {
      const idx = s.indexOf(part, from);
      if (idx === -1) return false;
      from = idx + part.length;
    }
    return true;
  }
  return false;
}
