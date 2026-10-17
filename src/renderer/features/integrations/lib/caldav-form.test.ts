import { describe, expect, it } from "bun:test";
import type { CaldavCalendar } from "@shared/types";
import {
  caldavErrorMessage,
  computeCalendarChanges,
  initialCalendarDraft,
  looksLikeAppleAppPassword,
  normalizeAppPassword,
  safeCalendarColor,
  shouldRevealServerUrl,
  validateCaldavForm,
  withValidDefault,
} from "./caldav-form";

function calendar(
  id: string,
  overrides: Partial<CaldavCalendar> = {}
): CaldavCalendar {
  return {
    id,
    url: `https://caldav.example.com/${id}/`,
    displayName: id,
    color: "#7c6bd6",
    readOnly: false,
    syncEnabled: true,
    isDefaultForWrites: false,
    lastSyncAt: null,
    ...overrides,
  };
}

describe("normalizeAppPassword", () => {
  it("accepts iCloud passwords with dashes, spaces, or nothing", () => {
    expect(normalizeAppPassword("icloud", "abcd-efgh-ijkl-mnop")).toBe(
      "abcd-efgh-ijkl-mnop"
    );
    expect(normalizeAppPassword("icloud", " abcd efgh ijkl mnop ")).toBe(
      "abcd-efgh-ijkl-mnop"
    );
    expect(normalizeAppPassword("icloud", "abcdefghijklmnop")).toBe(
      "abcd-efgh-ijkl-mnop"
    );
    expect(normalizeAppPassword("icloud", "abcd - efgh - ijkl - mnop")).toBe(
      "abcd-efgh-ijkl-mnop"
    );
  });

  it("leaves an iCloud value that isn't app-password shaped as typed", () => {
    expect(normalizeAppPassword("icloud", " my real password ")).toBe(
      "my real password"
    );
  });

  it("drops the grouping spaces Yahoo, Zoho, and Fastmail show", () => {
    expect(normalizeAppPassword("yahoo", "abcd efgh ijkl mnop")).toBe(
      "abcdefghijklmnop"
    );
    expect(normalizeAppPassword("zoho", "abcd efgh ijkl")).toBe("abcdefghijkl");
    expect(normalizeAppPassword("fastmail", "  9f8e7d6c5b4a3210 ")).toBe(
      "9f8e7d6c5b4a3210"
    );
  });

  it("only trims generic passwords, where spaces may be real", () => {
    expect(normalizeAppPassword("generic", "  correct horse  ")).toBe(
      "correct horse"
    );
  });

  it("keeps Nextcloud dashes", () => {
    expect(
      normalizeAppPassword("nextcloud", "AbCdE-fGhIj-KlMnO-pQrSt-UvWxY ")
    ).toBe("AbCdE-fGhIj-KlMnO-pQrSt-UvWxY");
  });
});

describe("looksLikeAppleAppPassword", () => {
  it("recognizes the four-by-four shape", () => {
    expect(looksLikeAppleAppPassword("abcd-efgh-ijkl-mnop")).toBe(true);
    expect(looksLikeAppleAppPassword("abcd efgh ijkl mnop")).toBe(true);
    expect(looksLikeAppleAppPassword("hunter2")).toBe(false);
  });
});

describe("caldavErrorMessage", () => {
  it("puts iCloud credential failures under the password with Apple copy", () => {
    const error = caldavErrorMessage("icloud", { code: "invalid_credentials" });
    expect(error.field).toBe("password");
    expect(error.message).toBe(
      "Apple didn't accept that password. Make sure it's an app-specific password, not your Apple ID password."
    );
  });

  it("names the provider for other app-password hosts", () => {
    expect(
      caldavErrorMessage("yahoo", { code: "invalid_credentials" }).message
    ).toContain("Yahoo didn't accept that password");
  });

  it("asks for a server address on the generic flow", () => {
    expect(
      caldavErrorMessage("generic", { code: "needs_server_url" }).field
    ).toBe("server");
    expect(
      caldavErrorMessage("generic", { code: "server_not_found" }).field
    ).toBe("server");
  });

  it("keeps hosted-provider outages at the form level and retryable", () => {
    const error = caldavErrorMessage("icloud", { code: "server_not_found" });
    expect(error.field).toBe("form");
    expect(error.retryable).toBe(true);
    expect(error.message).toContain("Apple");
  });

  it("maps rate limits, offline, and unknown errors to retryable copy", () => {
    for (const code of ["rate_limited", "offline", "unknown"] as const) {
      const error = caldavErrorMessage("fastmail", { code });
      expect(error.field).toBe("form");
      expect(error.retryable).toBe(true);
    }
  });

  it("reveals the server field only for address problems", () => {
    expect(shouldRevealServerUrl("needs_server_url")).toBe(true);
    expect(shouldRevealServerUrl("server_not_found")).toBe(true);
    expect(shouldRevealServerUrl("invalid_credentials")).toBe(false);
  });
});

describe("validateCaldavForm", () => {
  it("asks for the username first, then the password", () => {
    expect(
      validateCaldavForm(
        "icloud",
        { username: "", password: "", serverUrl: "" },
        { serverFieldVisible: false }
      )?.field
    ).toBe("username");
    expect(
      validateCaldavForm(
        "icloud",
        { username: "me@icloud.com", password: "  ", serverUrl: "" },
        { serverFieldVisible: false }
      )?.field
    ).toBe("password");
    expect(
      validateCaldavForm(
        "icloud",
        {
          username: "me@icloud.com",
          password: "abcd efgh ijkl mnop",
          serverUrl: "",
        },
        { serverFieldVisible: false }
      )
    ).toBeNull();
  });

  it("requires a valid Nextcloud server address", () => {
    expect(
      validateCaldavForm(
        "nextcloud",
        { username: "me", password: "pw", serverUrl: "" },
        { serverFieldVisible: true }
      )?.field
    ).toBe("server");
    expect(
      validateCaldavForm(
        "nextcloud",
        { username: "me", password: "pw", serverUrl: "cloud.example.com" },
        { serverFieldVisible: true }
      )
    ).toBeNull();
  });
});

describe("calendar drafts", () => {
  it("picks the first writable calendar when none is the write target", () => {
    const calendars = [
      calendar("holidays", { readOnly: true }),
      calendar("work"),
      calendar("home"),
    ];
    const draft = initialCalendarDraft(calendars);
    expect(draft.defaultForWrites).toBe("work");
    expect(computeCalendarChanges(calendars, draft)).toEqual([
      { id: "work", isDefaultForWrites: true },
    ]);
  });

  it("moves the write target when its calendar is turned off", () => {
    const calendars = [
      calendar("work", { isDefaultForWrites: true }),
      calendar("home"),
    ];
    const draft = withValidDefault(calendars, {
      syncEnabled: { work: false, home: true },
      defaultForWrites: "work",
    });
    expect(draft.defaultForWrites).toBe("home");
    expect(computeCalendarChanges(calendars, draft)).toEqual([
      { id: "work", syncEnabled: false, isDefaultForWrites: false },
      { id: "home", isDefaultForWrites: true },
    ]);
  });

  it("returns no changes for an untouched draft", () => {
    const calendars = [calendar("work", { isDefaultForWrites: true })];
    expect(
      computeCalendarChanges(calendars, initialCalendarDraft(calendars))
    ).toEqual([]);
  });
});

describe("safeCalendarColor", () => {
  it("only lets hex colors through", () => {
    expect(safeCalendarColor("#FF2968FF")).toBe("#FF2968FF");
    expect(safeCalendarColor("#abc")).toBe("#abc");
    expect(safeCalendarColor("red; background: url(x)")).toBeNull();
    expect(safeCalendarColor(null)).toBeNull();
  });
});
