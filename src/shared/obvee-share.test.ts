import { describe, expect, it } from "bun:test";
import { parseObveeShareUrl } from "./obvee-share";

describe("parseObveeShareUrl", () => {
  it("accepts a collabute share link", () => {
    expect(parseObveeShareUrl({ url: "https://collabute.ai/s/abcdefghijklmnopqrstu" })).toBe(
      "https://collabute.ai/s/abcdefghijklmnopqrstu"
    );
  });

  it("accepts a DEV subdomain and local development", () => {
    expect(parseObveeShareUrl({ url: "https://dev.collabute.ai/s/abcdefghijklmnopqrstu" })).toBe(
      "https://dev.collabute.ai/s/abcdefghijklmnopqrstu"
    );
    expect(parseObveeShareUrl({ url: "http://localhost:3000/s/abcdefghijklmnopqrstu" })).toBe(
      "http://localhost:3000/s/abcdefghijklmnopqrstu"
    );
  });

  it("rejects anything that isn't an https /s/<token> link", () => {
    expect(parseObveeShareUrl({ url: "http://collabute.ai/s/abcdefghijklmnopqrstu" })).toBeNull();
    expect(parseObveeShareUrl({ url: "https://collabute.ai/share/abc" })).toBeNull();
    expect(parseObveeShareUrl({ url: "javascript:alert(1)" })).toBeNull();
    expect(parseObveeShareUrl(null)).toBeNull();
    expect(parseObveeShareUrl({ url: "https://evil.example/s/abcdefghijklmnopqrstu" })).toBeNull();
    expect(parseObveeShareUrl({ url: "https://collabute.ai/s/abcdefghijklmnopqrstu?x=1" })).toBeNull();
    expect(parseObveeShareUrl({ url: "https://collabute.ai/s/abcdefghijklmnopqrstu#a" })).toBeNull();
  });
});
