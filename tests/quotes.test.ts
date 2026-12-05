import { describe, it, expect } from "vitest";
import { verifyQuote, normalizeText } from "../src/lib/quotes";

const SRC = `# Publishing

We aim to complete all reviews within **1 week**. Submit via the "Publish app" button in the [developer console](https://build.attio.com).

- Unpublished apps can be installed in up to 25 workspaces.
Links must return a 200— no redirects.`;

describe("verifyQuote", () => {
  it("matches exact substring", () => {
    expect(verifyQuote("Unpublished apps can be installed in up to 25 workspaces.", SRC)).toBe(true);
  });
  it("is case and whitespace insensitive", () => {
    expect(verifyQuote("we AIM to   complete\nall reviews", SRC)).toBe(true);
  });
  it("ignores markdown emphasis and link syntax", () => {
    expect(verifyQuote("within 1 week. Submit via the", SRC)).toBe(true);
    expect(verifyQuote("button in the developer console", SRC)).toBe(true);
  });
  it("unifies smart quotes and dashes", () => {
    expect(verifyQuote("the “Publish app” button", SRC)).toBe(true);
    expect(verifyQuote("return a 200\u2013 no redirects", SRC)).toBe(true);
  });
  it("rejects altered or hallucinated quotes", () => {
    expect(verifyQuote("up to 50 workspaces", SRC)).toBe(false);
    expect(verifyQuote("We aim to complete all reviews within 2 weeks", SRC)).toBe(false);
  });
  it("rejects empty inputs", () => {
    expect(verifyQuote("", SRC)).toBe(false);
    expect(verifyQuote("   ", SRC)).toBe(false);
    expect(verifyQuote("anything", "")).toBe(false);
  });
  it("supports ellipsis elision in order", () => {
    expect(verifyQuote("We aim to complete ... within 1 week", SRC)).toBe(true);
    expect(verifyQuote("within 1 week ... We aim to complete", SRC)).toBe(false);
    expect(verifyQuote("We aim…workspaces", SRC)).toBe(true);
  });
  it("does not match words split across boundaries", () => {
    expect(verifyQuote("completeall", SRC)).toBe(false);
  });
});

describe("normalizeText", () => {
  it("strips zero-width chars and nbsp", () => {
    expect(normalizeText("a​b c")).toBe("ab c");
  });
});
