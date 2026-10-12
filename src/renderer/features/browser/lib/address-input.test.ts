import { describe, expect, it } from "bun:test";
import {
  displayAddress,
  hostLabel,
  resolveAddressInput,
  searchUrl,
} from "./address-input";

describe("resolveAddressInput", () => {
  it("returns null for blank input", () => {
    expect(resolveAddressInput("   ")).toBeNull();
  });

  it("keeps web URLs as typed", () => {
    expect(resolveAddressInput(" https://apply.ycombinator.com/app ")).toBe(
      "https://apply.ycombinator.com/app"
    );
    expect(resolveAddressInput("HTTP://example.com")).toBe(
      "HTTP://example.com"
    );
  });

  it("adds https to bare hosts and paths", () => {
    expect(resolveAddressInput("example.com")).toBe("https://example.com");
    expect(resolveAddressInput("forms.gle/abc?x=1")).toBe(
      "https://forms.gle/abc?x=1"
    );
    expect(resolveAddressInput("example.com:8443/apply")).toBe(
      "https://example.com:8443/apply"
    );
  });

  it("uses http for localhost and IP addresses", () => {
    expect(resolveAddressInput("localhost:3000")).toBe("http://localhost:3000");
    expect(resolveAddressInput("192.168.1.10/admin")).toBe(
      "http://192.168.1.10/admin"
    );
  });

  it("searches plain text", () => {
    expect(resolveAddressInput("yc application")).toBe(
      searchUrl("yc application")
    );
    expect(resolveAddressInput("collabute")).toBe(searchUrl("collabute"));
    expect(resolveAddressInput("3.5")).toBe(searchUrl("3.5"));
  });

  it("searches non-web schemes instead of opening them", () => {
    expect(resolveAddressInput("javascript:alert(1)")).toBe(
      searchUrl("javascript:alert(1)")
    );
    expect(resolveAddressInput("mailto:me@example.com")).toBe(
      searchUrl("mailto:me@example.com")
    );
  });

  it("encodes the search query", () => {
    expect(searchUrl("a&b c")).toBe(
      "https://www.google.com/search?q=a%26b%20c"
    );
  });
});

describe("hostLabel", () => {
  it("returns the host for URLs and the input otherwise", () => {
    expect(hostLabel("https://apply.ycombinator.com/app?x=1")).toBe(
      "apply.ycombinator.com"
    );
    expect(hostLabel("not a url")).toBe("not a url");
  });
});

describe("displayAddress", () => {
  it("hides about:blank", () => {
    expect(displayAddress("about:blank")).toBe("");
    expect(displayAddress("https://a.com/")).toBe("https://a.com/");
  });
});
