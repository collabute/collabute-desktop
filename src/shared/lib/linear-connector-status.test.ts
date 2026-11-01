import { describe, expect, it } from "bun:test";
import { linearStatusFromMcpConnectors } from "./linear-connector-status";

const linear = {
  provider: "linear",
  displayName: "Linear",
  connected: true,
  status: "connected",
  accountLabel: "Ada Lovelace",
};

describe("linearStatusFromMcpConnectors", () => {
  it("is connected when the linear entry's status is connected", () => {
    expect(
      linearStatusFromMcpConnectors([
        { provider: "slack", status: "disconnected" },
        linear,
      ])
    ).toEqual({ connected: true, accountLabel: "Ada Lovelace" });
  });

  it("treats a broken (error) or missing connection as disconnected", () => {
    const disconnected = { connected: false, accountLabel: null };
    expect(
      linearStatusFromMcpConnectors([
        { ...linear, connected: false, status: "error" },
      ])
    ).toEqual(disconnected);
    expect(
      linearStatusFromMcpConnectors([
        { ...linear, connected: false, status: "disconnected" },
      ])
    ).toEqual(disconnected);
    expect(linearStatusFromMcpConnectors([])).toEqual(disconnected);
    expect(linearStatusFromMcpConnectors(undefined)).toEqual(disconnected);
    expect(linearStatusFromMcpConnectors([null, 3])).toEqual(disconnected);
  });

  it("drops a blank account label", () => {
    expect(
      linearStatusFromMcpConnectors([{ ...linear, accountLabel: "  " }])
    ).toEqual({ connected: true, accountLabel: null });
  });
});
