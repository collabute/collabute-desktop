type ErrorPayload = {
  message?: unknown;
  error?: unknown;
};

function readMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const { message, error } = payload as ErrorPayload;
  if (typeof message === "string" && message.trim()) {
    return message.trim();
  }

  if (error && typeof error === "object" && !Array.isArray(error)) {
    const nestedMessage = (error as ErrorPayload).message;
    if (typeof nestedMessage === "string" && nestedMessage.trim()) {
      return nestedMessage.trim();
    }
  }

  return null;
}

export async function readIntegrationApiError(
  response: Response,
  fallback: string
): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const message = readMessage(await response.json());
      if (message) return message;
    } catch {
      // Fall through to contextual copy when the body is malformed.
    }
  }

  return `${fallback} (${response.status})`;
}
