const REMOTE_METHOD_PREFIX = /^Error invoking remote method '[^']*':\s*(?:Error:\s*)?/;

/**
 * Extract the human-readable message from an IPC rejection. Main-process
 * handlers that throw reach the renderer wrapped as
 * "Error invoking remote method '<channel>': Error: <message>".
 */
export function cleanIpcErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return "Something went wrong";
  const cleaned = error.message.replace(REMOTE_METHOD_PREFIX, "").trim();
  return cleaned || "Something went wrong";
}
