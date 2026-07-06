import type {
  Artifact,
  AssistantMessagePart,
} from "@renderer/features/chat/components/types";

export type AssistantTimelineItem =
  | { kind: "text"; id: string; text: string }
  | { kind: "retrieval"; id: string }
  | { kind: "artifact"; id: string; artifact: Artifact };

/**
 * Flattens a streamed assistant turn into renderable timeline items.
 *
 * Consecutive text chunks merge into one item (joined as markdown paragraphs)
 * so a turn whose tool activity produced no visible card reads as a single
 * message instead of stacked bubbles. Tool parts appear once per tool call,
 * only when a visible artifact exists for them, and only after the tool has
 * finished — in-flight progress is carried by the status line, not the
 * timeline.
 */
export function buildAssistantTimeline(
  parts: AssistantMessagePart[],
  visibleArtifacts: Artifact[],
  hiddenTextChunkIds: ReadonlySet<string> = new Set()
): AssistantTimelineItem[] {
  const items: AssistantTimelineItem[] = [];
  const seenToolCallIds = new Set<string>();

  for (const part of parts) {
    if (part.type === "text_chunk") {
      if (!part.text || hiddenTextChunkIds.has(part.id)) continue;
      const last = items[items.length - 1];
      if (last?.kind === "text") {
        last.text = `${last.text}\n\n${part.text}`;
      } else {
        items.push({ kind: "text", id: part.id, text: part.text });
      }
      continue;
    }

    if (part.type === "retrieval_summary") {
      items.push({ kind: "retrieval", id: part.id });
      continue;
    }

    if (part.type === "tool_call" || part.type === "tool_result") {
      if (seenToolCallIds.has(part.toolCallId)) continue;
      seenToolCallIds.add(part.toolCallId);
      const artifact = visibleArtifacts.find(
        (entry) => entry.id === part.toolCallId
      );
      if (!artifact || artifact.status === "loading") continue;
      items.push({ kind: "artifact", id: part.id, artifact });
    }
  }

  return items;
}

/** Id of the last text item, or null when the turn produced no visible text. */
export function lastTextItemId(
  items: AssistantTimelineItem[]
): string | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "text") return item.id;
  }
  return null;
}
