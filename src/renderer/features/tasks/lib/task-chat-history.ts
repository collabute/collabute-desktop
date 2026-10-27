import type { TaskChatMessage } from "@shared/types";
import type {
  Artifact,
  ChatMessage,
} from "@renderer/features/chat/components/types";
import { restoreGeneratedArtifact } from "@renderer/features/chat/lib/generated-file-artifacts";

/** Saved task chat turns, with the file cards each reply made. */
export function hydrateTaskChatMessages(
  persisted: TaskChatMessage[]
): ChatMessage[] {
  return persisted.map((m, i) => {
    const files =
      m.role === "assistant"
        ? (m.artifacts ?? [])
            .map(restoreGeneratedArtifact)
            .filter((artifact): artifact is Artifact => Boolean(artifact))
        : [];
    return {
      id: `persisted-${i}-${m.createdAt}`,
      role: m.role,
      content: m.content,
      timestamp: new Date(m.createdAt).getTime(),
      // Without parts the message renders its text and its file cards, like a
      // restored home chat message.
      ...(files.length > 0
        ? { artifacts: files }
        : {
            assistantParts:
              m.role === "assistant"
                ? [
                    {
                      id: `part-text-persisted-${i}`,
                      type: "text_chunk" as const,
                      text: m.content,
                    },
                  ]
                : undefined,
          }),
    };
  });
}
