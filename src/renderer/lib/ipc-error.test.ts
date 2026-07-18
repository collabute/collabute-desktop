import { describe, expect, it } from "bun:test";
import { cleanIpcErrorMessage } from "./ipc-error";

// Errors thrown by main-process IPC handlers reach the renderer wrapped as
// "Error invoking remote method '<channel>': Error: <message>". Toasts should
// show only the underlying message.
describe("cleanIpcErrorMessage", () => {
  it("strips Electron's remote-method prefix", () => {
    const err = new Error(
      "Error invoking remote method 'linear:set-default-team': Error: Linear team not found"
    );

    expect(cleanIpcErrorMessage(err)).toBe("Linear team not found");
  });

  it("strips the prefix even without a nested 'Error:' marker", () => {
    const err = new Error(
      "Error invoking remote method 'external-tasks:sync': Cannot sync while offline"
    );

    expect(cleanIpcErrorMessage(err)).toBe("Cannot sync while offline");
  });

  it("returns plain error messages unchanged", () => {
    expect(cleanIpcErrorMessage(new Error("network down"))).toBe(
      "network down"
    );
  });

  it("falls back to a generic message for non-Error values", () => {
    expect(cleanIpcErrorMessage("boom")).toBe("Something went wrong");
    expect(cleanIpcErrorMessage(undefined)).toBe("Something went wrong");
  });
});
