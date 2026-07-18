import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { IntegrationSyncButtons } from "./integration-sync-buttons";

const countDisabled = (html: string) =>
  (html.match(/(?<!data-)disabled=""/g) ?? []).length;

describe("IntegrationSyncButtons", () => {
  it("renders enabled Sync now / Full resync buttons when idle", () => {
    const html = renderToStaticMarkup(
      <IntegrationSyncButtons
        isQueueing={false}
        inProgress={false}
        onSync={() => {}}
      />
    );

    expect(html).toContain("Sync now");
    expect(html).toContain("Full resync");
    expect(countDisabled(html)).toBe(0);
  });

  it("disables both buttons and shows 'Queueing…' while the request is in flight", () => {
    const html = renderToStaticMarkup(
      <IntegrationSyncButtons isQueueing inProgress={false} onSync={() => {}} />
    );

    expect(html).toContain("Queueing…");
    expect(countDisabled(html)).toBe(2);
  });

  it("disables both buttons and shows 'Syncing…' while the backend sync runs", () => {
    const html = renderToStaticMarkup(
      <IntegrationSyncButtons isQueueing={false} inProgress onSync={() => {}} />
    );

    expect(html).toContain("Syncing…");
    expect(countDisabled(html)).toBe(2);
  });
});
