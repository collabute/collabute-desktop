import { describe, expect, it, mock } from "bun:test";

mock.module("electron", () => ({
  app: { isPackaged: true },
  shell: { openExternal: mock(async () => undefined) },
}));

const { isSafeExternalUrl } = await import("./safe-open-external");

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
