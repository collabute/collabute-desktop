import { describe, expect, it } from "bun:test";
import { GatewayRequestError } from "../../shared/lib/gateway-error";
import { toIpcError } from "./ipc-error";
import {
  cleanIpcErrorMessage,
  getIpcErrorInfo,
} from "../../renderer/lib/ipc-error";

// Electron prefixes rejected ipcMain.handle errors like this in the renderer.
function overIpc(error: unknown): Error {
  return new Error(
    `Error invoking remote method 'billing:create-checkout': Error: ${
      (error as Error).message
    }`
  );
}

describe("toIpcError", () => {
  it("folds gateway details into the message the renderer receives", () => {
    const thrown = toIpcError(
      new GatewayRequestError("We couldn't open checkout. Try again.", {
        code: "PLAN_REQUIRED_PRO",
        status: 403,
        requiredTier: "pro",
      })
    );
    const received = overIpc(thrown);

    expect(cleanIpcErrorMessage(received)).toBe(
      "We couldn't open checkout. Try again."
    );
    expect(getIpcErrorInfo(received)).toEqual({
      code: "PLAN_REQUIRED_PRO",
      status: 403,
      requiredTier: "pro",
    });
  });

  it("passes plain errors through untouched", () => {
    const plain = new Error("Offline");
    expect(toIpcError(plain)).toBe(plain);
    expect(getIpcErrorInfo(overIpc(plain))).toBeNull();
  });
});
