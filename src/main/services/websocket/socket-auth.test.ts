import { describe, expect, it } from "bun:test";
import { isAuthConnectError, type SocketConnectError } from "./socket-auth";

function connectError(
  overrides: Partial<SocketConnectError> & { message: string }
): SocketConnectError {
  return Object.assign(new Error(overrides.message), overrides);
}

describe("isAuthConnectError", () => {
  it("treats transport failures as non-auth so the refresh token is not rotated", () => {
    expect(
      isAuthConnectError(
        connectError({ message: "websocket error", type: "TransportError" })
      )
    ).toBe(false);
    expect(
      isAuthConnectError(
        connectError({ message: "timeout", type: "TransportError" })
      )
    ).toBe(false);
    expect(isAuthConnectError(connectError({ message: "xhr poll error" }))).toBe(
      false
    );
  });

  it("recognises HTTP 401/403 handshake rejections", () => {
    expect(
      isAuthConnectError(connectError({ message: "error", description: 401 }))
    ).toBe(true);
    expect(
      isAuthConnectError(
        connectError({ message: "error", description: { status: 403 } })
      )
    ).toBe(true);
    expect(
      isAuthConnectError(
        connectError({ message: "error", context: { status: 401 } })
      )
    ).toBe(true);
  });

  it("recognises middleware auth errors by message", () => {
    expect(isAuthConnectError(connectError({ message: "Unauthorized" }))).toBe(
      true
    );
    expect(
      isAuthConnectError(connectError({ message: "jwt expired" }))
    ).toBe(true);
    expect(
      isAuthConnectError(connectError({ message: "Not authenticated" }))
    ).toBe(true);
  });
});
