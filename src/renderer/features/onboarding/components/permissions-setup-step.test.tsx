import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MacScreenPermissionHint,
  NotificationsPermissionHint,
} from "./permissions-setup-step";

describe("MacScreenPermissionHint", () => {
  it("renders the re-check action as a real button", () => {
    const html = renderToStaticMarkup(
      <MacScreenPermissionHint recheckState="idle" onRecheck={() => {}} />
    );
    expect(html.match(/<button/g)?.length).toBe(1);
    expect(html).toContain("I enabled it");
  });

  it("shows a checking label and disables the button while re-checking", () => {
    const html = renderToStaticMarkup(
      <MacScreenPermissionHint recheckState="checking" onRecheck={() => {}} />
    );
    expect(html).toContain("Checking");
    expect(html).toContain("disabled");
  });

  it("tells the user when the permission is still off after re-checking", () => {
    const html = renderToStaticMarkup(
      <MacScreenPermissionHint
        recheckState="still-missing"
        onRecheck={() => {}}
      />
    );
    expect(html).toContain("still off");
  });

  it("does not show the still-off message before a re-check", () => {
    const html = renderToStaticMarkup(
      <MacScreenPermissionHint recheckState="idle" onRecheck={() => {}} />
    );
    expect(html).not.toContain("still off");
  });
});

describe("NotificationsPermissionHint", () => {
  it("explains that macOS tracks notifications per app", () => {
    const html = renderToStaticMarkup(
      <NotificationsPermissionHint isDevBuild={false} />
    );
    expect(html).toContain("per app");
    expect(html).not.toContain("Dev builds");
  });

  it("explains the dev-build limitation when running from source", () => {
    const html = renderToStaticMarkup(
      <NotificationsPermissionHint isDevBuild={true} />
    );
    expect(html).toContain("Dev builds");
  });
});
