import { describe, expect, it, mock } from "bun:test";

// Bun shares module mocks across test files in one run, so every electron
// mock lists the same exports (artifact-preview imports `session`).
mock.module("electron", () => ({
  app: { isPackaged: true },
  BrowserWindow: class {},
  session: {},
  shell: { openExternal: mock(async () => undefined) },
}));

const { describeUrlForLog, isHostnameAllowed, isSafeExternalUrl } =
  await import("./safe-open-external");

describe("isSafeExternalUrl sms links", () => {
  it("allows a single phone recipient and bounded message body", () => {
    expect(isSafeExternalUrl("sms:+15551234567?&body=COLLABUTE-ABC123")).toBe(
      true
    );
  });

  it("rejects malformed recipients and additional parameters", () => {
    expect(isSafeExternalUrl("sms:recipient?body=ABC123")).toBe(false);
    expect(
      isSafeExternalUrl("sms:+15551234567?body=ABC123&subject=unexpected")
    ).toBe(false);
  });

  it("rejects multiline message bodies", () => {
    expect(
      isSafeExternalUrl("sms:+15551234567?body=ABC123%0Asecond-line")
    ).toBe(false);
  });
});

describe("isHostnameAllowed", () => {
  const allowed = ["accounts.google.com", "auth.workos.com"];

  it("allows exact hosts and their subdomains", () => {
    expect(isHostnameAllowed("accounts.google.com", allowed)).toBe(true);
    expect(isHostnameAllowed("region.auth.workos.com", allowed)).toBe(true);
  });

  it("rejects crafted superdomains and lookalikes", () => {
    expect(
      isHostnameAllowed("accounts.google.com.attacker.example", allowed)
    ).toBe(false);
    expect(isHostnameAllowed("notaccounts.google.com", allowed)).toBe(false);
  });
});

describe("describeUrlForLog", () => {
  it("keeps only the scheme and host", () => {
    expect(
      describeUrlForLog(
        "http://evil.example/authorize?state=s3cret&code=abc#token=t"
      )
    ).toBe("http://evil.example");
    expect(describeUrlForLog("javascript:alert(document.cookie)")).toBe(
      "javascript:"
    );
    expect(describeUrlForLog("not a url ?token=x")).toBe("[unparseable URL]");
  });
});
