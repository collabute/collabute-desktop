import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SuggestedActions } from "./suggested-actions";

describe("SuggestedActions", () => {
  const actions = [
    "check whether the Teams app is installed,",
    "search Teams for a specific topic,",
  ];

  it("renders the lead-in label and one button per action", () => {
    const html = renderToStaticMarkup(
      <SuggestedActions
        leadIn="If you want, I can next:"
        actions={actions}
        onSelect={() => {}}
      />
    );
    expect(html).toContain("If you want, I can next:");
    expect(html).toContain("check whether the Teams app is installed,");
    expect(html).toContain("search Teams for a specific topic,");
    // One <button> per action.
    expect(html.match(/<button/g)?.length).toBe(2);
  });

  it("omits the label paragraph when leadIn is empty", () => {
    const html = renderToStaticMarkup(
      <SuggestedActions leadIn="" actions={actions} onSelect={() => {}} />
    );
    expect(html.match(/<button/g)?.length).toBe(2);
    // No label paragraph rendered when leadIn is empty.
    expect(html.match(/<p[ >]/g)).toBeNull();
  });
});
