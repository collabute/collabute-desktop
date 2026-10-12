import { describe, expect, it, mock } from "bun:test";

mock.module("electron", () => ({
  BrowserWindow: class {},
  session: {},
}));

const { withLinkGuard } = await import("./artifact-preview");

describe("withLinkGuard", () => {
  it("goes inside <head> so the doctype stays first", () => {
    const html = withLinkGuard(
      "<!doctype html><html><head><title>x</title></head><body></body></html>"
    );
    expect(html.startsWith("<!doctype html><html><head><script>")).toBe(true);
    expect(html).toContain("</script><title>x</title>");
  });

  it("falls back to <html>, then to after the doctype", () => {
    expect(withLinkGuard('<html lang="fa"><body>hi</body></html>')).toStartWith(
      '<html lang="fa"><script>'
    );
    expect(withLinkGuard("<!DOCTYPE html><p>hi</p>")).toStartWith(
      "<!DOCTYPE html><script>"
    );
    expect(withLinkGuard("<p>hi</p>")).toStartWith("<script>");
  });
});
