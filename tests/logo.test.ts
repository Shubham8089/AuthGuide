import { describe, expect, it } from "vitest";
import { logoDomainFor } from "../src/lib/site";

describe("logoDomainFor", () => {
  it("uses the slug override", () => {
    expect(logoDomainFor("google-drive", "https://www.google.com")).toBe("drive.google.com");
    expect(logoDomainFor("microsoft-teams", "https://microsoft.com/teams")).toBe("teams.microsoft.com");
  });
  it("falls back to the website", () => {
    expect(logoDomainFor("pactbase", "https://docs.pactbase.in/x")).toBe("pactbase.in");
    expect(logoDomainFor(null, null)).toBeNull();
  });
});
