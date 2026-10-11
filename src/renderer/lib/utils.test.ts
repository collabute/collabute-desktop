import { describe, expect, it } from "bun:test";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps a type-scale size next to a text colour", () => {
    expect(cn("text-caption", "text-lavender")).toBe("text-caption text-lavender");
    expect(cn("text-eyebrow", "text-lavender")).toBe("text-eyebrow text-lavender");
  });

  it("lets a later size replace an earlier one", () => {
    expect(cn("text-sm", "text-meta")).toBe("text-meta");
    expect(cn("text-small", "text-xs")).toBe("text-xs");
  });
});
