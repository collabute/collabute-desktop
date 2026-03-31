import type { LinearTeamMember } from "../../shared/types";

const TASK_ENTITY_PATTERN =
  /\b(task|tasks|todo|todos|issue|issues|ticket|tickets|linear)\b/i;
const TASK_MUTATION_PATTERN =
  /\b(create|add|make|open|draft|prepare|update|modify|change|assign|reassign|bulk)\b/i;
const DIRECT_ASSIGNMENT_PATTERN =
  /\b(assign(?:ed)?|reassign(?:ed)?|assignee|owner)\b/i;

const MAX_CONTEXT_MEMBERS = 80;

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function getDisplayName(member: LinearTeamMember): string {
  return member.displayName?.trim() || member.name.trim() || member.email.trim();
}

function formatMemberLine(member: LinearTeamMember): string {
  const displayName = getDisplayName(member);
  const alternates = [member.name, member.displayName]
    .map((value) => value?.trim() ?? "")
    .filter(Boolean)
    .filter((value, index, values) => {
      const normalizedValue = normalizeText(value);
      if (!normalizedValue) return false;
      return (
        normalizedValue !== normalizeText(displayName) &&
        values.findIndex(
          (candidate) => normalizeText(candidate) === normalizedValue
        ) === index
      );
    });

  const alternateLabel =
    alternates.length > 0 ? ` | also: ${alternates.join(", ")}` : "";

  return `- ${displayName} <${member.email.trim().toLowerCase()}>${alternateLabel}`;
}

export function shouldAttachLinearMemberContext(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;

  if (DIRECT_ASSIGNMENT_PATTERN.test(trimmed)) {
    return true;
  }

  return (
    TASK_ENTITY_PATTERN.test(trimmed) && TASK_MUTATION_PATTERN.test(trimmed)
  );
}

export function buildLinearMemberDirectoryContext(
  members: LinearTeamMember[]
): string {
  const activeMembers = members
    .filter(
      (member) => member.active && member.email.trim() && getDisplayName(member)
    )
    .sort((left, right) =>
      getDisplayName(left).localeCompare(getDisplayName(right), undefined, {
        sensitivity: "base",
      })
    );

  if (activeMembers.length === 0) {
    return "";
  }

  const visibleMembers = activeMembers.slice(0, MAX_CONTEXT_MEMBERS);
  const wasTruncated = visibleMembers.length < activeMembers.length;

  return [
    "[linear_member_directory]",
    "Use this directory only when preparing or updating Linear tasks.",
    "If the user names an assignee by first name, full name, display name, or email local-part and one member clearly matches, use that member's email for assigneeEmail.",
    "Only ask a clarification question when multiple members could plausibly match the same name.",
    `Active members listed: ${visibleMembers.length}${wasTruncated ? ` of ${activeMembers.length}` : ""}`,
    ...visibleMembers.map(formatMemberLine),
    wasTruncated
      ? "If the assignee is not listed here, ask one short clarification question."
      : "",
    "[/linear_member_directory]",
  ]
    .filter(Boolean)
    .join("\n");
}
