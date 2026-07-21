import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { InlineNotice } from "./inline-notice";

describe("InlineNotice", () => {
  it("announces informational feedback politely", () => {
    const html = renderToStaticMarkup(
      <InlineNotice>Changes are synced across your organization.</InlineNotice>
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('data-tone="info"');
  });

  it("announces errors immediately without relying on color alone", () => {
    const html = renderToStaticMarkup(
      <InlineNotice tone="error">Couldn&apos;t save changes.</InlineNotice>
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
    expect(html).toContain('data-tone="error"');
    expect(html).toContain("Couldn&#x27;t save changes.");
    expect(html).toContain("<svg");
  });

  it("supports explicit semantic overrides", () => {
    const html = renderToStaticMarkup(
      <InlineNotice tone="error" role="status" aria-live="polite" icon={null}>
        Retry when you are back online.
      </InlineNotice>
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain("<svg");
  });
});
