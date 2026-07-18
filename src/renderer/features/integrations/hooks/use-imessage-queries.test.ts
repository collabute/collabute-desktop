import { describe, expect, it } from "bun:test";
import type { ImessageAgentStatus } from "@shared/types";
import {
  getImessageStatusRefetchInterval,
  IMESSAGE_STATUS_POLL_INTERVAL_MS,
} from "./use-imessage-queries";

const disabledStatus = {
  connected: false,
  enabled: false,
  status: "disabled",
} as ImessageAgentStatus;

describe("getImessageStatusRefetchInterval", () => {
  it("keeps polling when SidekickView has a local pending setup", () => {
    expect(getImessageStatusRefetchInterval(undefined, true)).toBe(
      IMESSAGE_STATUS_POLL_INTERVAL_MS
    );
    expect(getImessageStatusRefetchInterval(disabledStatus, true)).toBe(
      IMESSAGE_STATUS_POLL_INTERVAL_MS
    );
  });

  it("keeps polling for a backend pending setup", () => {
    expect(
      getImessageStatusRefetchInterval(
        { ...disabledStatus, enabled: true, status: "pending_setup" },
        false
      )
    ).toBe(IMESSAGE_STATUS_POLL_INTERVAL_MS);
  });

  it("stops polling for a truly disabled backend status", () => {
    expect(getImessageStatusRefetchInterval(disabledStatus, false)).toBe(false);
  });

  it("stops polling after setup connects", () => {
    expect(
      getImessageStatusRefetchInterval(
        { ...disabledStatus, connected: true, enabled: true, status: "active" },
        false
      )
    ).toBe(false);
  });
});
