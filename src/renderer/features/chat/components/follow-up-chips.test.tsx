import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FollowUpChips } from "./follow-up-chips";

describe("FollowUpChips", () => {
  it("renders clickable pills for each suggestion", () => {
    const html = renderToStaticMarkup(
      <FollowUpChips
        suggestions={["Draft a ticket", "Check Vercel"]}
        onSelect={() => {}}
      />
    );

    expect(html).toContain("Draft a ticket");
    expect(html).toContain("Check Vercel");
    expect(html).toContain("rounded-full");
    expect(html).toContain('aria-label="Suggested replies"');
  });

  it("renders nothing without suggestions", () => {
    expect(
      renderToStaticMarkup(<FollowUpChips suggestions={[]} onSelect={() => {}} />)
    ).toBe("");
  });
});
