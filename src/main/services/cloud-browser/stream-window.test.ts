import { describe, expect, it, mock } from "bun:test";

mock.module("electron", () => ({ BrowserWindow: class {}, WebContentsView: class {}, session: {} }));
const { streamWindowHtml } = await import("./stream-window");

describe("streamWindowHtml", () => {
  it("escapes the hint, keeps the secret URL out of the page, and offers Done only when connecting", () => {
    const html = streamWindowHtml({
      url: 'https://desk.example/s.html?a=1&b="2"#token=x',
      title: "Connect sites",
      hint: "Sign in <now>",
      mode: "connect",
    });
    expect(html).not.toContain("desk.example");
    expect(html).toContain("Sign in &lt;now&gt;");
    expect(html).toContain('href="collabute-stream://done"');
    expect(
      streamWindowHtml({ url: "https://x", title: "t", hint: "h", mode: "watch" })
    ).not.toContain("collabute-stream://done");
  });
});
