import type { HomeChatGeneratedArtifactDisplayPart } from "@shared/types";
import type {
  ChatArtifactKind,
  ChatArtifactStreamUpdate,
} from "@shared/types/artifacts";
import type {
  Artifact,
  ChatMessage,
  GeneratedFileArtifactData,
} from "@renderer/features/chat/components/types";

export const GENERATED_FILE_TOOL = "createArtifact";

const KINDS = new Set<ChatArtifactKind>(["html", "pdf", "docx", "image"]);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function nonEmpty(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function isChatArtifactKind(value: unknown): value is ChatArtifactKind {
  return KINDS.has(value as ChatArtifactKind);
}

export function getGeneratedFileData(
  artifact: Pick<Artifact, "data">
): GeneratedFileArtifactData | undefined {
  const data = asRecord(artifact.data);
  return data && isChatArtifactKind(data.kind)
    ? (data as unknown as GeneratedFileArtifactData)
    : undefined;
}

/**
 * The card's first state, from the `createArtifact` call's arguments, so it
 * shows the right kind and title before the first `artifact` event.
 */
export function generatedFileDataFromToolCall(
  toolCallId: string,
  args: unknown
): GeneratedFileArtifactData | undefined {
  const record = asRecord(args);
  if (!record || !isChatArtifactKind(record.kind)) return undefined;
  return {
    toolCallId,
    kind: record.kind,
    title: nonEmpty(record.title) ?? "",
    version: 1,
    status: "generating",
  };
}

/** Fold one `artifact` stream event into the card's live state. */
export function mergeArtifactStreamUpdate(
  previous: GeneratedFileArtifactData | undefined,
  update: ChatArtifactStreamUpdate
): GeneratedFileArtifactData {
  // A new version restarts the source, e.g. if the server retried.
  const sameVersion = !previous || previous.version === update.version;
  const source = `${sameVersion ? (previous?.source ?? "") : ""}${update.delta ?? ""}`;
  return {
    ...previous,
    toolCallId: update.toolCallId,
    artifactId: update.artifactId ?? previous?.artifactId,
    kind: update.kind,
    title: update.title || previous?.title || "",
    version: update.version,
    status: update.status,
    ...(source ? { source } : {}),
    ...(update.status === "error"
      ? { error: update.error ?? previous?.error }
      : { error: undefined }),
  };
}

/**
 * Apply an `artifact` event. Keyed by the tool call id, so it lands on the
 * card the `tool_call` created; creates the card if the event came first.
 */
export function applyArtifactStreamUpdate<
  T extends { id: string; artifacts?: Artifact[] },
>(messages: T[], assistantId: string, update: ChatArtifactStreamUpdate): T[] {
  if (!update?.toolCallId || !isChatArtifactKind(update.kind)) return messages;

  return messages.map((msg) => {
    if (msg.id !== assistantId) return msg;
    const existing = msg.artifacts?.find(
      (artifact) => artifact.id === update.toolCallId
    );
    const data = mergeArtifactStreamUpdate(
      existing ? getGeneratedFileData(existing) : undefined,
      update
    );
    const next: Artifact = {
      id: update.toolCallId,
      toolName: existing?.toolName ?? GENERATED_FILE_TOOL,
      ...existing,
      type: "generated_file",
      // The tool_result completes the card; only failures end it early.
      status:
        update.status === "error"
          ? "error"
          : existing?.status === "complete"
            ? "complete"
            : "loading",
      data,
      error: update.status === "error" ? data.error : undefined,
    };
    return {
      ...msg,
      artifacts: existing
        ? msg.artifacts?.map((artifact) =>
            artifact.id === update.toolCallId ? next : artifact
          )
        : [...(msg.artifacts ?? []), next],
    };
  });
}

/**
 * The `createArtifact` tool_result is a ChatArtifactSummary. Anything else
 * (a thrown tool, a gateway error) is shown as a failed file.
 */
export function mergeGeneratedFileResult(
  artifact: Artifact,
  result: unknown
): Artifact {
  const previous = getGeneratedFileData(artifact);
  const record = asRecord(result);
  const artifactId = nonEmpty(record?.artifactId);

  if (!record || !artifactId) {
    // No fallback copy here: the card shows a translated message.
    const error =
      nonEmpty(record?.error) ?? nonEmpty(record?.message) ?? previous?.error;
    return {
      ...artifact,
      status: "error",
      error,
      data: {
        ...previous,
        kind: previous?.kind ?? "html",
        title: previous?.title ?? "",
        version: previous?.version ?? 1,
        status: "error",
        error,
      } satisfies GeneratedFileArtifactData,
    };
  }

  const failed = record.status === "error";
  const error = failed ? nonEmpty(record.error) : undefined;
  const data: GeneratedFileArtifactData = {
    ...previous,
    artifactId,
    kind: isChatArtifactKind(record.kind)
      ? record.kind
      : (previous?.kind ?? "html"),
    title: nonEmpty(record.title) ?? previous?.title ?? "",
    version:
      typeof record.version === "number"
        ? record.version
        : (previous?.version ?? 1),
    status: failed ? "error" : "ready",
    mimeType: nonEmpty(record.mimeType) ?? previous?.mimeType,
    sizeBytes:
      typeof record.sizeBytes === "number"
        ? record.sizeBytes
        : (previous?.sizeBytes ?? null),
    hasFile: record.hasFile === true,
    error,
  };

  return {
    ...artifact,
    type: "generated_file",
    status: failed ? "error" : "complete",
    data,
    error,
  };
}

/** Rebuild a finished card from history. Its content loads on demand. */
export function restoreGeneratedArtifact(
  part: HomeChatGeneratedArtifactDisplayPart
): Artifact | undefined {
  if (!nonEmpty(part.artifactId) || !isChatArtifactKind(part.kind)) {
    return undefined;
  }
  return {
    id: `generated-${part.artifactId}`,
    type: "generated_file",
    status: "complete",
    toolName: GENERATED_FILE_TOOL,
    data: {
      artifactId: part.artifactId,
      kind: part.kind,
      title: part.title,
      version: typeof part.version === "number" ? part.version : 1,
      status: "ready",
      mimeType: part.mimeType,
    } satisfies GeneratedFileArtifactData,
  };
}

/** History parts for the files a message created, so sync keeps them. */
export function buildGeneratedArtifactDisplayParts(
  message: Pick<ChatMessage, "role" | "artifacts">
): HomeChatGeneratedArtifactDisplayPart[] {
  if (message.role !== "assistant") return [];
  return (message.artifacts ?? []).flatMap((artifact) => {
    if (artifact.type !== "generated_file" || artifact.status !== "complete") {
      return [];
    }
    const data = getGeneratedFileData(artifact);
    if (!data?.artifactId || data.status !== "ready") return [];
    return [
      {
        type: "generated_artifact" as const,
        artifactId: data.artifactId,
        kind: data.kind,
        title: data.title,
        version: data.version,
        mimeType: data.mimeType ?? "",
      },
    ];
  });
}
