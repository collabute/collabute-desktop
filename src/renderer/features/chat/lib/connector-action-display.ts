import { t } from "@renderer/lib/i18n";

/**
 * Display helpers for `connector_action_preview`: a write through the user's
 * remote MCP connector (Linear today), prepared by `prepare_<provider>_<tool>`.
 */

function sentenceCase(words: string): string {
  const trimmed = words.trim().replace(/\s+/g, " ");
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : "";
}

/** "assigneeId" / "due_date" → "assignee id" / "due date". */
function splitIdentifier(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .toLowerCase();
}

export function connectorProviderName(data: {
  provider?: string;
  providerName?: string;
}): string {
  const named = data.providerName?.trim();
  if (named) return named;
  const id = data.provider?.trim() ?? "";
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : t("Connected app");
}

/** The connector tool without its provider prefix: "linear.create_issue" → "create_issue". */
function bareToolName(toolName: string): string {
  const dotted = toolName.includes(".")
    ? toolName.slice(toolName.indexOf(".") + 1)
    : toolName;
  return dotted.replace(/^prepare_[a-z0-9]+_/, "");
}

/** "linear.create_issue" → "Create issue". Known tools are translated. */
export function connectorActionLabel(toolName: string): string {
  const bare = bareToolName(toolName);
  switch (bare) {
    case "create_issue":
    case "save_issue":
      return t("Create issue");
    case "update_issue":
      return t("Update issue");
    case "create_comment":
    case "save_comment":
      return t("Add comment");
    case "create_project":
    case "save_project":
      return t("Create project");
    case "update_project":
      return t("Update project");
    case "create_issue_label":
      return t("Create label");
    case "create_document":
      return t("Create document");
    case "update_document":
      return t("Update document");
    default:
      return sentenceCase(splitIdentifier(bare)) || t("Run action");
  }
}

const ARGUMENT_LABELS: Record<string, () => string> = {
  title: () => t("Title"),
  name: () => t("Name"),
  description: () => t("Description"),
  body: () => t("Comment"),
  team: () => t("Team"),
  teamid: () => t("Team"),
  assignee: () => t("Assignee"),
  assigneeid: () => t("Assignee"),
  priority: () => t("Priority"),
  state: () => t("Status"),
  stateid: () => t("Status"),
  status: () => t("Status"),
  labels: () => t("Labels"),
  labelids: () => t("Labels"),
  duedate: () => t("Due date"),
  project: () => t("Project"),
  projectid: () => t("Project"),
  parent: () => t("Parent issue"),
  parentid: () => t("Parent issue"),
  issue: () => t("Issue"),
  issueid: () => t("Issue"),
  id: () => t("Issue"),
};

export function connectorArgumentLabel(name: string): string {
  const known = ARGUMENT_LABELS[name.replace(/[_\-.]/g, "").toLowerCase()];
  return known ? known() : sentenceCase(splitIdentifier(name)) || name;
}

/** Linear's numeric priorities. */
function linearPriorityLabel(value: number): string | null {
  switch (value) {
    case 0:
      return t("No priority");
    case 1:
      return t("Urgent");
    case 2:
      return t("High");
    case 3:
      return t("Medium");
    case 4:
      return t("Low");
    default:
      return null;
  }
}

function isPrimitive(value: unknown): value is string | number | boolean {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function formatPrimitive(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? t("Yes") : t("No");
  return String(value);
}

/**
 * A readable value: text as is, yes/no for booleans, comma lists for simple
 * arrays. Only nested objects fall back to compact JSON. Null for empty values,
 * which the card leaves out.
 */
export function formatConnectorArgumentValue(
  name: string,
  value: unknown,
  provider?: string
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() ? value.trim() : null;
  if (
    provider === "linear" &&
    name.toLowerCase() === "priority" &&
    typeof value === "number"
  ) {
    return linearPriorityLabel(value) ?? String(value);
  }
  if (isPrimitive(value)) return formatPrimitive(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.every(isPrimitive)) return value.map(formatPrimitive).join(", ");
  }
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

export interface ConnectorArgumentRow {
  name: string;
  label: string;
  value: string;
  /** Long or multi-line text, shown as a block. */
  long: boolean;
}

const LONG_TEXT_LENGTH = 120;

export function connectorArgumentRows(
  args: Record<string, unknown> | undefined,
  provider?: string,
  omit: ReadonlySet<string> = new Set()
): ConnectorArgumentRow[] {
  if (!args) return [];
  return Object.entries(args).flatMap(([name, raw]) => {
    if (omit.has(name)) return [];
    const value = formatConnectorArgumentValue(name, raw, provider);
    if (value === null) return [];
    return [
      {
        name,
        label: connectorArgumentLabel(name),
        value,
        long: value.length > LONG_TEXT_LENGTH || value.includes("\n"),
      },
    ];
  });
}

/** The argument that names the thing being written, shown as the card title. */
export function connectorTitleArgument(
  args: Record<string, unknown> | undefined
): { name: string; value: string } | null {
  for (const name of ["title", "name"]) {
    const value = args?.[name];
    if (typeof value === "string" && value.trim()) {
      return { name, value: value.trim() };
    }
  }
  return null;
}
