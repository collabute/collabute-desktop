export type TaskErrorKind =
  | "not_connected"
  | "default_team_missing"
  | "task_not_found"
  | "user_not_found"
  | "validation"
  | "partial_failure"
  | "expired"
  | "generic";

export interface ParsedTaskError {
  kind: TaskErrorKind;
  message?: string;
  taskIdentifier?: string;
  userEmail?: string;
}

export function parseTaskError(
  error: string,
  code?: string
): ParsedTaskError {
  const lower = error.toLowerCase();
  const normalizedCode = code?.trim().toLowerCase();

  if (
    normalizedCode === "reconnect_required" ||
    normalizedCode === "linear_not_connected"
  ) {
    return { kind: "not_connected", message: error };
  }
  if (normalizedCode === "default_team_missing") {
    return { kind: "default_team_missing", message: error };
  }
  if (
    normalizedCode === "assignee_not_found" ||
    normalizedCode === "user_not_found"
  ) {
    return { kind: "user_not_found", message: error };
  }
  if (normalizedCode === "validation_error") {
    return { kind: "validation", message: error };
  }
  if (normalizedCode === "partial_failure") {
    return { kind: "partial_failure", message: error };
  }
  if (normalizedCode === "task_not_found") {
    return { kind: "task_not_found", message: error };
  }

  if (lower.includes("not connected") || lower.includes("not_connected")) {
    return { kind: "not_connected", message: error };
  }
  if (lower.includes("default linear team") || lower.includes("default team")) {
    return { kind: "default_team_missing", message: error };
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
  if (lower.includes("validation")) {
    return { kind: "validation", message: error };
  }
  if (lower.includes("partial failure")) {
    return { kind: "partial_failure", message: error };
  }
  if (lower.includes("expired")) {
    return { kind: "expired", message: error };
  }
  return { kind: "generic", message: error };
}
