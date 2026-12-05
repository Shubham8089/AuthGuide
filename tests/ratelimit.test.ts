import { describe, it, expect, beforeEach } from "vitest";
import {
  evaluateLimits, hashIp, today, clientIp, LIMITS, tailorKey,
  recordJobCost, jobSpent, isOverBudget, assertWithinBudget, remainingBudget, clearJobBudget, BudgetExceededError,
} from "../src/lib/ratelimit";
import { estimateCostUsd, extractJson } from "../src/lib/llm";
import { z } from "zod";

describe("evaluateLimits", () => {
  it("allows up to 15 generations per IP, blocks the 16th", () => {
    for (let c = 0; c < 15; c++) expect(evaluateLimits({ kind: "generate", ipCount: c, globalCount: 0 }).ok).toBe(true);
    const d = evaluateLimits({ kind: "generate", ipCount: 15, globalCount: 0 });
    expect(d.ok).toBe(false);
    expect(d.reason).toBe("ip");
    expect(d.message).toMatch(/15 per day/);
  });
  it("remaining counts down", () => {
    expect(evaluateLimits({ kind: "generate", ipCount: 0, globalCount: 0 }).remaining).toBe(14);
    expect(evaluateLimits({ kind: "generate", ipCount: 14, globalCount: 0 }).remaining).toBe(0);
  });
  it("global cap of 150 blocks regardless of IP", () => {
    expect(evaluateLimits({ kind: "generate", ipCount: 0, globalCount: 149 }).ok).toBe(true);
    const d = evaluateLimits({ kind: "generate", ipCount: 0, globalCount: 150 });
    expect(d.ok).toBe(false);
    expect(d.reason).toBe("global");
  });
  it("tailor is 30/day per IP and ignores the global generation cap", () => {
    expect(evaluateLimits({ kind: "tailor", ipCount: 29, globalCount: 9999 }).ok).toBe(true);
    expect(evaluateLimits({ kind: "tailor", ipCount: 30, globalCount: 0 }).ok).toBe(false);
  });
  it("limits constants match the spec", () => {
    expect(LIMITS.generatePerIpPerDay).toBe(15);
    expect(LIMITS.globalGeneratePerDay).toBe(150);
    expect(LIMITS.tailorPerIpPerDay).toBe(30);
    expect(LIMITS.jobBudgetUsd).toBe(0.6);
  });
});

describe("hashIp / helpers", () => {
  it("is deterministic, salted, and does not contain the IP", () => {
    const a = hashIp("1.2.3.4", "salt1");
    expect(a).toBe(hashIp("1.2.3.4", "salt1"));
    expect(a).not.toBe(hashIp("1.2.3.4", "salt2"));
    expect(a).not.toBe(hashIp("1.2.3.5", "salt1"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("1.2.3.4");
  });
  it("throws without a salt", () => {
    expect(() => hashIp("1.2.3.4", "")).toThrow(/RATE_LIMIT_SALT/);
  });
  it("today is a UTC date string", () => {
    expect(today(new Date("2026-12-05T23:59:59Z"))).toBe("2026-12-05");
    expect(today(new Date("2026-12-06T00:00:01Z"))).toBe("2026-12-06");
  });
  it("clientIp takes first x-forwarded-for hop", () => {
    const h = (m: Record<string, string>) => ({ get: (k: string) => m[k] ?? null });
    expect(clientIp(h({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientIp(h({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(clientIp(h({}))).toBe("unknown");
  });
  it("tailorKey prefix is distinct", () => {
    expect(tailorKey("abc")).toBe("t:abc");
  });
});

describe("job budget", () => {
  beforeEach(() => clearJobBudget("j1"));
  it("accumulates and trips at $0.60", () => {
    expect(isOverBudget("j1")).toBe(false);
    recordJobCost("j1", 0.25);
    recordJobCost("j1", 0.3);
    expect(jobSpent("j1")).toBeCloseTo(0.55);
    expect(remainingBudget("j1")).toBeCloseTo(0.05);
    expect(() => assertWithinBudget("j1")).not.toThrow();
    recordJobCost("j1", 0.05);
    expect(isOverBudget("j1")).toBe(true);
    expect(() => assertWithinBudget("j1")).toThrow(BudgetExceededError);
    expect(remainingBudget("j1")).toBe(0);
  });
  it("is isolated per job and clearable", () => {
    recordJobCost("j1", 1);
    expect(isOverBudget("j2")).toBe(false);
    clearJobBudget("j1");
    expect(jobSpent("j1")).toBe(0);
  });
});

describe("llm helpers", () => {
  it("estimates cost by model family", () => {
    expect(estimateCostUsd("claude-haiku-5-5", 1_000_000, 1_000_000)).toBeCloseTo(6);
    expect(estimateCostUsd("claude-sonnet-5-5", 1_000_000, 0)).toBeCloseTo(3);
  });
  it("extractJson handles fences and prose", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Here you go: {"a":[1,2]} done')).toEqual({ a: [1, 2] });
    expect(extractJson("[1,2]")).toEqual([1, 2]);
    expect(() => extractJson("no json")).toThrow();
    expect(z.object({ a: z.number() }).safeParse(extractJson('{"a":"x"}')).success).toBe(false);
  });
});
