import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FlowChromeConnectButton } from "./flow-chrome-connect-button";
import type { FlowChromeConnection } from "../hooks/use-flow-chrome-status";

const idle: FlowChromeConnection = {
  connecting: false,
  error: null,
  connect: async () => ({ status: "connected" }),
};

describe("FlowChromeConnectButton", () => {
  it("offers Connect Chrome when not connected", () => {
    const html = renderToStaticMarkup(
      <FlowChromeConnectButton state="not-connected" connection={idle} />
    );
    expect(html).toContain("<button");
    expect(html).toContain("Connect Chrome");
  });

  it("offers Reconnect when Chrome is closed", () => {
    const html = renderToStaticMarkup(
      <FlowChromeConnectButton state="chrome-closed" connection={idle} />
    );
    expect(html).toContain("Reconnect");
  });

  it("shows Connected without a button once it's up", () => {
    const html = renderToStaticMarkup(
      <FlowChromeConnectButton state="connected" connection={idle} />
    );
    expect(html).not.toContain("<button");
    expect(html).toContain("Connected");
  });

  it("disables the button while connecting", () => {
    const html = renderToStaticMarkup(
      <FlowChromeConnectButton
        state="not-connected"
        connection={{ ...idle, connecting: true }}
        appearance="primary"
      />
    );
    expect(html).toContain("disabled");
    expect(html).toContain("Connecting…");
  });
});
