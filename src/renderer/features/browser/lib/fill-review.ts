import type {
  FillReviewField,
  FillReviewRequest,
  FillReviewResponse,
} from "@shared/types/browser";
import { normalizeCheckboxValue } from "@shared/lib/checkbox-value";

export type FillAction = FillReviewResponse["fields"][number]["action"];

export interface FillDraft {
  value: string;
  action: FillAction;
}

export type FillDrafts = Record<string, FillDraft>;

/** Words as a reader counts them: whitespace-separated runs. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Characters as the page's `maxlength` counts them (UTF-16 code units). */
export function countChars(text: string): number {
  return text.length;
}

export interface FieldLimits {
  chars: number;
  words: number;
  overChars: boolean;
  overWords: boolean;
}

export function fieldLimits(
  field: FillReviewField,
  value: string
): FieldLimits {
  const chars = countChars(value);
  const words = countWords(value);
  return {
    chars,
    words,
    overChars: field.maxLength != null && chars > field.maxLength,
    overWords: field.wordLimit != null && words > field.wordLimit,
  };
}

// Shared with main's executor so both sides read "yes"/"y"/"on" alike.
export { normalizeCheckboxValue } from "@shared/lib/checkbox-value";

/** Options for a select or radio group, with the proposed value always present. */
export function choiceOptions(field: FillReviewField, value: string): string[] {
  const options = field.options ?? [];
  if (value && !options.includes(value)) return [value, ...options];
  return options;
}

function initialDraft(field: FillReviewField): FillDraft {
  if (field.kind === "checkbox") {
    return { value: normalizeCheckboxValue(field.proposed), action: "fill" };
  }
  const value = field.proposed;
  // Nothing proposed means the agent doesn't know: ask rather than blank it.
  return { value, action: value.trim() ? "fill" : "ask" };
}

export function initialDrafts(request: FillReviewRequest): FillDrafts {
  const drafts: FillDrafts = {};
  for (const field of request.fields) {
    drafts[field.ref] = initialDraft(field);
  }
  return drafts;
}

export function countToFill(
  request: FillReviewRequest,
  drafts: FillDrafts
): number {
  return request.fields.filter((field) => drafts[field.ref]?.action === "fill")
    .length;
}

/**
 * The answer main sends back to the agent. Declining skips every field so
 * no value leaves Collabute.
 */
export function buildFillReviewResponse(
  request: FillReviewRequest,
  drafts: FillDrafts,
  decision: FillReviewResponse["decision"]
): FillReviewResponse {
  return {
    reviewId: request.reviewId,
    decision,
    fields: request.fields.map((field) => {
      const draft = drafts[field.ref] ?? initialDraft(field);
      return {
        ref: field.ref,
        value: draft.value,
        action: decision === "decline" ? "skip" : draft.action,
      };
    }),
  };
}
