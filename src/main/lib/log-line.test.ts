import { describe, expect, it } from "bun:test";
import { inspect } from "node:util";
import { briefForLog, formatLogArgs } from "./log-line";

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
    const hostile = {
      [inspect.custom]() {
        throw new Error("boom");
      },
      toString() {
        return "hostile";
      },
    };
    expect(formatLogArgs(["x", hostile])).toBe("x hostile");
    const unprintable = {
      [inspect.custom]() {
        throw new Error("boom");
      },
      toString() {
        throw new Error("boom");
      },
    };
    expect(formatLogArgs(["x", unprintable])).toBe("x [unprintable]");
  });

  it("keeps one line small for a deep object graph", () => {
    let node: Record<string, unknown> = { leaf: "x".repeat(50) };
    for (let i = 0; i < 12; i += 1) node = { child: node, sibling: { a: 1, b: [1, 2, 3] } };
    expect(formatLogArgs(["state", node]).length).toBeLessThan(2_000);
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

  it("doesn't touch the word bearer in plain text", () => {
    expect(formatLogArgs(["using bearer auth", "Bearer"])).toBe("using bearer auth Bearer");
  });

  it("logs the gist of an object-valued field", () => {
    const event = { message: "Unexpected server response: 502", target: { huge: "x".repeat(10_000) } };
    expect(briefForLog(event)).toBe("Unexpected server response: 502");
    expect(briefForLog({ status: 401 })).toBe("401");
    expect(briefForLog("timeout")).toBe("timeout");
    expect(briefForLog(undefined)).toBeUndefined();
    expect(briefForLog({ nothing: true })).toBe("[object Object]");
  });

  it("leaves plain strings alone", () => {
    expect(formatLogArgs(["[App] ready", "ok"])).toBe("[App] ready ok");
  });
});
