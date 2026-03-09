export type TaskErrorKind =
  | "not_connected"
  | "task_not_found"
  | "user_not_found"
  | "expired"
  | "generic";

export interface ParsedTaskError {
  kind: TaskErrorKind;
  message?: string;
  taskIdentifier?: string;
  userEmail?: string;
}

export function parseTaskError(error: string): ParsedTaskError {
  const lower = error.toLowerCase();
  if (lower.includes("not connected") || lower.includes("not_connected")) {
    return { kind: "not_connected", message: error };
  }
  if (
    lower.includes("not found") ||
    (lower.includes("task") && lower.includes("find"))
  ) {
    const match = error.match(/"([^"]+)"/);
    return {
      kind: "task_not_found",
      message: error,
      taskIdentifier: match?.[1],
    };
  }
  if (
    lower.includes("user") &&
    (lower.includes("not") || lower.includes("member"))
  ) {
    const match = error.match(/"([^"]+@[^"]+)"/);
    return { kind: "user_not_found", message: error, userEmail: match?.[1] };
  }
  if (lower.includes("expired")) {
    return { kind: "expired", message: error };
  }
  return { kind: "generic", message: error };
}
