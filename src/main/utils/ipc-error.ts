import {
  encodeGatewayErrorMessage,
  getAttachedGatewayErrorInfo,
} from "../../shared/lib/gateway-error";

/**
 * Main-process side of src/renderer/lib/ipc-error.ts. Electron keeps only an
 * Error's message when an `ipcMain.handle` handler throws, so gateway details
 * (code, requiredTier, obvee) are folded into the message here. The renderer
 * strips them out again with cleanIpcErrorMessage / getIpcErrorInfo.
 */
export function toIpcError(error: unknown): unknown {
  const info = getAttachedGatewayErrorInfo(error);
  if (!info || !(error instanceof Error)) return error;
  // Electron sends a rejected handler's error as `${error}`, so keep the name
  // "Error": the renderer only strips an "Error:" prefix.
  return new Error(encodeGatewayErrorMessage(error.message, info));
}
