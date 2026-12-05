import { describe, expect, it } from "vitest";
import { extractFootnotes, renderDraftHtml } from "../src/components/draft-render";

const id = (h: string) => h;

describe("draft rendering", () => {
  it("numbers citations by first appearance and reuses numbers", () => {
    const r = extractFootnotes("A [scopes.list] B [limits.cap] C [scopes.list]. [not a key]");
    expect(r.keys).toEqual(["scopes.list", "limits.cap"]);
    expect(r.text).toBe("A ⟦1⟧ B ⟦2⟧ C ⟦1⟧. [not a key]");
  });
  it("never leaves a raw [key] in the HTML and renders footnote chips", () => {
    const { html } = renderDraftHtml("Use read scope [scopes.list].", id);
    expect(html).not.toContain("[scopes.list]");
    expect(html).toContain('class="fn-chip"');
    expect(html).toContain('href="#fn-1"');
  });
  it("renders markdown tables instead of raw pipes", () => {
    const { html } = renderDraftHtml("| Scope | Why |\n|---|---|\n| read | list [a.b] |", id);
    expect(html).toContain("<table>");
    expect(html).toContain("<th>Scope</th>");
    expect(html).not.toContain("|---|");
  });
  it("escapes raw HTML and drops unsafe links", () => {
    const { html } = renderDraftHtml("<script>alert(1)</script>\n\nSee [x](javascript:alert(1)) and [ok](https://a.com)", id);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://a.com"');
  });
});
