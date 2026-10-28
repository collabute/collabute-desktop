import { describe, expect, it } from "bun:test";
import { firstAsksForRole } from "./first-asks";

describe("firstAsksForRole", () => {
  it("gives engineers review and coding asks", () => {
    expect(firstAsksForRole("Engineer")).toContain(
      "What’s waiting on my review?"
    );
    expect(firstAsksForRole("CTO")).toEqual(firstAsksForRole("Engineer"));
  });

  it("checks engineering before management", () => {
    expect(firstAsksForRole("Engineering Manager")).toEqual(
      firstAsksForRole("Engineer")
    );
  });

  it("gives product roles ticket and decision asks", () => {
    expect(firstAsksForRole("Product Manager")).toContain(
      "Draft a Linear ticket from what I say next."
    );
    expect(firstAsksForRole("Designer")).toEqual(
      firstAsksForRole("Product Manager")
    );
  });

  it("gives founders a catch-up and meeting prep", () => {
    expect(firstAsksForRole("Founder")).toContain(
      "What did I miss in Slack since yesterday?"
    );
    expect(firstAsksForRole("Head of Sales")).toEqual(firstAsksForRole("CEO"));
  });

  it("falls back to general asks for unknown or missing roles", () => {
    expect(firstAsksForRole("Accountant")).toHaveLength(3);
    expect(firstAsksForRole(undefined)).toEqual(firstAsksForRole(""));
  });
});
