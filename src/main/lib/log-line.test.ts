import { describe, expect, it } from "bun:test";
import { formatLogArgs } from "./log-line";

describe("formatLogArgs", () => {
  it("keeps an error's message and stack instead of writing {}", () => {
    const line = formatLogArgs(["[FlowChrome] connect failed", new Error("POST /x failed (500)")]);
    expect(line).toStartWith("[FlowChrome] connect failed ");
    expect(line).toContain("POST /x failed (500)");
    expect(line).toContain("log-line.test.ts"); // the stack
    expect(line).not.toContain("{}");
  });

  it("includes an error's cause and extra fields", () => {
    const cause = Object.assign(new Error("duplicate key"), { code: "23505" });
    const error = new Error("Failed query", { cause });
    const line = formatLogArgs(["save failed", error]);
    expect(line).toContain("Failed query");
    expect(line).toContain("duplicate key");
    expect(line).toContain("23505");
  });

  it("fills printf-style placeholders", () => {
    expect(formatLogArgs(["[Auth] next expiry in %ds", 299])).toBe("[Auth] next expiry in 299s");
    expect(formatLogArgs(["%s and %s", "a", "b", "c"])).toBe("a and b c");
  });

  it("writes objects readably and survives circular ones", () => {
    const value: Record<string, unknown> = { ok: true, nested: { n: 1 } };
    value.self = value;
    const line = formatLogArgs(["state", value]);
    expect(line).toContain("ok: true");
    expect(line).toContain("n: 1");
    expect(line).toContain("[Circular");
  });

  it("never throws, even when inspecting does", () => {
    const hostile = new Proxy(
      {},
      {
        get() {
          throw new Error("boom");
        },
        ownKeys() {
          throw new Error("boom");
        },
      }
    );
    expect(() => formatLogArgs(["x", hostile])).not.toThrow();
  });

  it("never writes bearer tokens or JWTs", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEyMyJ9.c2lnbmF0dXJlLXZhbHVl";
    const error = Object.assign(new Error(`rejected ${jwt}`), {
      headers: { Authorization: "Bearer abc.def-123" },
    });
    const line = formatLogArgs(["request failed", error]);
    expect(line).not.toContain(jwt);
    expect(line).not.toContain("abc.def-123");
    expect(line).toContain("Bearer [redacted]");
    expect(line).toContain("[redacted-jwt]");
  });

  it("leaves plain strings alone", () => {
    expect(formatLogArgs(["[App] ready", "ok"])).toBe("[App] ready ok");
  });
});
