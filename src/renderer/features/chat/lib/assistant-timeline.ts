import type {
  Artifact,
  AssistantMessagePart,
} from "@renderer/features/chat/components/types";

export type AssistantTimelineItem =
  | { kind: "text"; id: string; text: string }
  | { kind: "retrieval"; id: string }
  | { kind: "artifact"; id: string; artifact: Artifact };

/**
 * Cloudflare-style turn order: all visible text, then retrieval, then
 * finished cards. Tool activity that produced no card is omitted here —
 * the work log owns it.
 */
export function buildAssistantTimeline(
  parts: AssistantMessagePart[],
  visibleArtifacts: Artifact[],
  hiddenTextChunkIds: ReadonlySet<string> = new Set()
): AssistantTimelineItem[] {
  const texts: string[] = [];
  let firstTextId: string | null = null;
  const retrievals: AssistantTimelineItem[] = [];
  const artifacts: Artifact[] = [];
  const seenToolCallIds = new Set<string>();

  for (const part of parts) {
    if (part.type === "text_chunk") {
      if (!part.text || hiddenTextChunkIds.has(part.id)) continue;
      if (!firstTextId) firstTextId = part.id;
      texts.push(part.text);
      continue;
    }

    if (part.type === "retrieval_summary") {
      retrievals.push({ kind: "retrieval", id: part.id });
      continue;
    }

    if (part.type === "tool_call" || part.type === "tool_result") {
      if (seenToolCallIds.has(part.toolCallId)) continue;
      seenToolCallIds.add(part.toolCallId);
      const artifact = visibleArtifacts.find(
        (entry) => entry.id === part.toolCallId
      );
      // A file card is the preview of the file being written, so it shows
      // while loading; every other card waits for its result.
      if (
        !artifact ||
        (artifact.status === "loading" && artifact.type !== "generated_file")
      )
        continue;
      artifacts.push(artifact);
    }
  }

  const items: AssistantTimelineItem[] = [];
  if (firstTextId && texts.length > 0) {
    items.push({
      kind: "text",
      id: firstTextId,
      text: texts.join("\n\n"),
    });
  }
  items.push(...retrievals);
  for (const artifact of artifacts) {
    items.push({ kind: "artifact", id: artifact.id, artifact });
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
