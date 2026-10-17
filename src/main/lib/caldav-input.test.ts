import { describe, expect, it } from "bun:test";
import {
  CALDAV_LIMITS,
  normalizeCaldavServerUrl,
  parseCaldavErrorBody,
  validateCaldavAccountId,
  validateCaldavCalendarChanges,
  validateCaldavConnectInput,
  validateCaldavPassword,
} from "./caldav-input";

describe("validateCaldavConnectInput", () => {
  it("accepts an iCloud account and trims the fields", () => {
    expect(
      validateCaldavConnectInput({
        preset: "icloud",
        username: "  me@icloud.com ",
        password: " abcd-efgh-ijkl-mnop ",
      })
    ).toEqual({
      ok: true,
      value: {
        preset: "icloud",
        username: "me@icloud.com",
        password: "abcd-efgh-ijkl-mnop",
      },
    });
  });

  it("rejects unknown presets, empty fields, and non-objects", () => {
    expect(validateCaldavConnectInput(null).ok).toBe(false);
    expect(
      validateCaldavConnectInput({
        preset: "exchange",
        username: "a",
        password: "b",
      }).ok
    ).toBe(false);
    expect(
      validateCaldavConnectInput({ preset: "yahoo", username: " ", password: "x" })
        .ok
    ).toBe(false);
    expect(
      validateCaldavConnectInput({ preset: "yahoo", username: "a", password: "" })
        .ok
    ).toBe(false);
  });

  it("caps field lengths", () => {
    const result = validateCaldavConnectInput({
      preset: "generic",
      username: "a".repeat(CALDAV_LIMITS.username + 1),
      password: "secret",
    });
    expect(result.ok).toBe(false);
    expect(
      validateCaldavConnectInput({
        preset: "generic",
        username: "me",
        password: "p".repeat(CALDAV_LIMITS.password + 1),
      }).ok
    ).toBe(false);
  });

  it("requires a server address for Nextcloud and normalizes it", () => {
    expect(
      validateCaldavConnectInput({
        preset: "nextcloud",
        username: "me",
        password: "xxxxx-xxxxx",
      }).ok
    ).toBe(false);

    const result = validateCaldavConnectInput({
      preset: "nextcloud",
      username: "me",
      password: "xxxxx-xxxxx",
      serverUrl: "cloud.example.com",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        preset: "nextcloud",
        username: "me",
        password: "xxxxx-xxxxx",
        serverUrl: "https://cloud.example.com/",
      },
    });
  });

  it("never echoes the password in an error message", () => {
    const result = validateCaldavConnectInput({
      preset: "generic",
      username: "me",
      password: "hunter2\u0007",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_input");
      expect(result.error.message).not.toContain("hunter2");
    }
  });
});

describe("normalizeCaldavServerUrl", () => {
  it("adds https and rejects unsafe schemes or embedded credentials", () => {
    expect(normalizeCaldavServerUrl("dav.example.com/caldav")).toBe(
      "https://dav.example.com/caldav"
    );
    expect(normalizeCaldavServerUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeCaldavServerUrl("ftp://dav.example.com")).toBeNull();
    expect(normalizeCaldavServerUrl("https://me:pw@dav.example.com")).toBeNull();
    expect(normalizeCaldavServerUrl("   ")).toBeNull();
  });
});

describe("validateCaldavPassword / validateCaldavAccountId", () => {
  it("trims passwords and rejects empty ones", () => {
    expect(validateCaldavPassword("  pw  ")).toEqual({ ok: true, value: "pw" });
    expect(validateCaldavPassword("").ok).toBe(false);
    expect(validateCaldavPassword(42).ok).toBe(false);
  });

  it("only allows id-shaped account ids", () => {
    expect(validateCaldavAccountId("acc_123-x")).toEqual({
      ok: true,
      value: "acc_123-x",
    });
    expect(validateCaldavAccountId("../../etc").ok).toBe(false);
    expect(validateCaldavAccountId("").ok).toBe(false);
  });
});

describe("validateCaldavCalendarChanges", () => {
  it("keeps only real changes", () => {
    expect(
      validateCaldavCalendarChanges([
        { id: "a", syncEnabled: false },
        { id: "b" },
        { id: "c", isDefaultForWrites: true },
      ])
    ).toEqual({
      ok: true,
      value: [
        { id: "a", syncEnabled: false },
        { id: "c", isDefaultForWrites: true },
      ],
    });
  });

  it("rejects empty lists, bad types, and two write targets", () => {
    expect(validateCaldavCalendarChanges([]).ok).toBe(false);
    expect(
      validateCaldavCalendarChanges([{ id: "a", syncEnabled: "yes" }]).ok
    ).toBe(false);
    expect(
      validateCaldavCalendarChanges([
        { id: "a", isDefaultForWrites: true },
        { id: "b", isDefaultForWrites: true },
      ]).ok
    ).toBe(false);
  });
});

describe("parseCaldavErrorBody", () => {
  it("reads the gateway error envelope", () => {
    expect(
      parseCaldavErrorBody(400, {
        error: { code: "invalid_credentials", message: "Bad password" },
      })
    ).toEqual({ code: "invalid_credentials", message: "Bad password" });
  });

  it("falls back on the status when the body is unknown", () => {
    expect(parseCaldavErrorBody(429, null).code).toBe("rate_limited");
    expect(parseCaldavErrorBody(401, "<html>").code).toBe("not_authenticated");
    expect(parseCaldavErrorBody(502, { error: { code: "boom" } }).code).toBe(
      "unknown"
    );
  });
});
