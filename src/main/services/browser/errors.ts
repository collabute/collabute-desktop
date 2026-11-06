import type { ClientToolErrorCode } from "../../../shared/types/browser";

/** Error with a contract error code; anything else maps to INTERNAL. */
export class ClientToolError extends Error {
  constructor(
    readonly code: ClientToolErrorCode,
    message: string,
    /** TIMEOUT only: an earlier press of this action may already have landed. */
    readonly afterPress = false
  ) {
    super(message);
    this.name = "ClientToolError";
  }
}

export function toClientToolError(error: unknown): ClientToolError {
  if (error instanceof ClientToolError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new ClientToolError("INTERNAL", message || "Browser action failed.");
}
