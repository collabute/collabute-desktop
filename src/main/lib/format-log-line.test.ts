import { describe, expect, it } from "bun:test";
import { formatLogArg, formatLogArgs, redactSecrets } from "./format-log-line";

describe("formatLogArgs", () => {
  it("keeps strings as they are and joins arguments with spaces", () => {
    expect(formatLogArgs(["[Updater]", "ready", 3, true, null])).toBe(
      "[Updater] ready 3 true null"
    );
  });

  it("keeps an API error's status and gateway code, not its other fields", () => {
    const error = Object.assign(new Error("Request failed"), {
      status: 403,
      gateway: { code: "PLAN_REQUIRED_PRO", detail: "not-for-logs" },
      headers: { cookie: "not-for-logs" },
    });
    for (const line of [formatLogArgs([error]), formatLogArgs([{ error }])]) {
      expect(line).toContain("403");
      expect(line).toContain("PLAN_REQUIRED_PRO");
      expect(line).not.toContain("not-for-logs");
    }
  });

  it("writes the errors inside an AggregateError", () => {
    const error = new AggregateError([new Error("first"), "second"], "both");
    const line = formatLogArgs([error]);
    expect(line).toContain("first");
    expect(line).toContain("second");
    expect(formatLogArgs([{ error }])).toContain("first");
  });

  it("writes an Error as its name, message and stack, not {}", () => {
    const error = new TypeError("fetch failed");
    const text = formatLogArgs(["[Updater] Error:", error]);
    expect(text).not.toContain("{}");
    expect(text).toContain("[Updater] Error: TypeError: fetch failed");
    expect(text).toContain("format-log-line.test.ts");
    // The stack already starts with the name and message: written once.
    expect(text.match(/TypeError: fetch failed/g)?.length).toBe(1);
  });

  it("writes name and message when an Error has no stack", () => {
    const error = new Error("speech failed");
    error.name = "VoiceError";
    error.stack = undefined;
    expect(formatLogArg(error)).toBe("VoiceError: speech failed");
  });

  it("adds an Error's code and cause, but no other properties", () => {
    const cause = Object.assign(new Error("connect ECONNREFUSED"), {
      code: "ECONNREFUSED",
    });
    const error = Object.assign(new Error("request failed", { cause }), {
      config: { headers: { Authorization: "Bearer abc" } },
    });
    const text = formatLogArg(error);
    expect(text).toContain("Error: request failed");
    expect(text).toContain("cause: Error: connect ECONNREFUSED");
    expect(text).toContain("code: ECONNREFUSED");
    expect(text).not.toContain("Authorization");
  });

  it("keeps Errors nested inside objects and arrays", () => {
    const text = formatLogArg({
      job: "speech",
      errors: [new RangeError("too long")],
      last: { error: new Error("socket closed") },
    });
    const parsed = JSON.parse(text) as {
      errors: Array<{ name: string; message: string; stack: string }>;
      last: { error: { message: string } };
    };
    expect(parsed.errors[0].name).toBe("RangeError");
    expect(parsed.errors[0].message).toBe("too long");
    expect(parsed.errors[0].stack).toContain("RangeError: too long");
    expect(parsed.last.error.message).toBe("socket closed");
  });

  it("does not throw on circular objects, BigInts or self-causing Errors", () => {
    const loop: Record<string, unknown> = { name: "loop" };
    loop.self = loop;
    const shared = { id: 1 };
    const error = new Error("again");
    (error as { cause?: unknown }).cause = error;

    expect(() =>
      formatLogArgs([loop, 10n, error, { a: shared, b: shared }])
    ).not.toThrow();
    const parsed = JSON.parse(formatLogArg(loop)) as Record<string, unknown>;
    expect(parsed.self).toBe("[Circular]");
    // The same object twice side by side is not a cycle.
    expect(JSON.parse(formatLogArg({ a: shared, b: shared }))).toEqual({
      a: { id: 1 },
      b: { id: 1 },
    });
    expect(formatLogArg(10n)).toBe("10n");
  });

  it("writes undefined, functions and objects with toJSON readably", () => {
    expect(formatLogArg(undefined)).toBe("undefined");
    expect(formatLogArg({ when: new Date(0) })).toContain(
      "1970-01-01T00:00:00.000Z"
    );
    expect(formatLogArg({ run() {} })).toContain("[Function run]");
  });

  it("masks bearer tokens and token query parameters", () => {
    const text = formatLogArgs([
      new Error(
        "GET https://api.example.com/x?token=abc123secret&page=2 failed: Bearer eyJhbGciOiJIUzI1NiJ9.payload"
      ),
    ]);
    expect(text).not.toContain("abc123secret");
    expect(text).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(text).toContain("token=[redacted]&page=2");
    expect(text).toContain("Bearer [redacted]");
    expect(redactSecrets("nothing to hide")).toBe("nothing to hide");
  });
});
