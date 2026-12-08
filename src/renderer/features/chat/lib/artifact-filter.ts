import type { ToolResultInfo } from "@shared/types";
import type {
  Artifact,
  ArtifactType,
} from "@renderer/features/chat/components/types";
import { getArtifactType } from "@renderer/features/chat/components/artifacts/types";
import { shouldSuppressInlineChatActionArtifact } from "@renderer/features/chat/components/action-tray";
import {
  ARTIFACT_TYPE_REGISTRY,
  INLINE_ARTIFACT_TYPES_WITH_TRACE,
  getArtifactRole,
  isAlwaysVisibleTool,
  isEvidenceArtifactType,
  MAC_TOOL_PATTERN,
} from "@renderer/features/chat/lib/artifact-registry";
import {
  askedForCalendarInResume,
  isSkippedConnectResult,
  mentionedProviderForConnect,
  skippedProviderInContext,
} from "@renderer/features/chat/lib/connect-prompt-continue";
import {
  MAC_AGENT_JOB_ARTIFACT_TYPE,
  shouldHideMacAgentJobResult,
} from "@renderer/features/chat/lib/mac-agent-job";

const INCIDENTAL_CONNECT_TOOLS = new Set([
  "getUpcomingCalendarEvents",
  "getRecentMeetings",
  "getCalendarEventsForDate",
  "getUpcomingEvents",
]);

export function isConnectOrAccessResult(result: ToolResultInfo["result"]): boolean {
  const resultType = result?.type;
  return (
    resultType === "connect_prompt" ||
    resultType === "access_prompt" ||
    (result &&
      typeof result === "object" &&
      (result as { notConnected?: unknown }).notConnected === true)
  );
}

/**
 * Result-override hide only. Evidence is never created; this catches
 * connect chips from non-hitl tools and persisted evidence result types.
 */
function isMismatchedMeetingSummary(
  result: ToolResultInfo["result"]
): boolean {
  if (!result || typeof result !== "object") return false;
  return (
    (result as { type?: unknown; matchedSubject?: unknown }).type ===
      "meeting_summary" &&
    (result as { matchedSubject?: unknown }).matchedSubject === false
  );
}

/** A Mac tool's result held for the user's OK, with what to confirm. */
export function isHeldMacAction(result: ToolResultInfo["result"]): boolean {
  if (!result || typeof result !== "object") return false;
  const record = result as { type?: unknown; pendingId?: unknown; requiresConfirmation?: unknown };
  return (
    record.type === "mac_action" &&
    typeof record.pendingId === "string" &&
    record.pendingId !== "" &&
    record.requiresConfirmation !== false
  );
}

export function shouldHideArtifact(
  toolName: string,
  result: ToolResultInfo["result"]
): boolean {
  if (isMismatchedMeetingSummary(result)) return true;
  if (shouldHideMacAgentJobResult(toolName, result)) return true;
  // A Mac tool's result is a card only when it waits on the user's OK.
  if (MAC_TOOL_PATTERN.test(toolName)) return !isHeldMacAction(result);

  if (isConnectOrAccessResult(result)) {
    if (isSkippedConnectResult(result) || skippedProviderInContext(result)) {
      return true;
    }
    if (isAlwaysVisibleTool(toolName)) return false;
    if (
      mentionedProviderForConnect(result) ||
      askedForCalendarInResume(result)
    ) {
      return false;
    }
    return INCIDENTAL_CONNECT_TOOLS.has(toolName);
  }

  const resultType = result?.type;
  if (
    typeof resultType === "string" &&
    resultType in ARTIFACT_TYPE_REGISTRY &&
    isEvidenceArtifactType(resultType as ArtifactType)
  ) {
    return true;
  }

  return isEvidenceArtifactType(getArtifactType(toolName));
}

export function shouldCreateArtifactForTool(toolName: string): boolean {
  return !isEvidenceArtifactType(getArtifactType(toolName));
}

export function shouldShowToolInTrace(_toolName: string): boolean {
  return true;
}

export function shouldRenderInlineArtifactWithTrace(
  artifact: Pick<Artifact, "type">
): boolean {
  return INLINE_ARTIFACT_TYPES_WITH_TRACE.has(artifact.type);
}

function connectPromptProvider(artifact: Artifact): string | null {
  const data = artifact.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const integrationType = (data as { integrationType?: unknown })
    .integrationType;
  return typeof integrationType === "string" ? integrationType : null;
}

/** True when the turn drove the built-in browser (any `browser*` tool call). */
export function isBrowserRun(
  parts: ReadonlyArray<{ type: string; toolName?: string }> | undefined
): boolean {
  return Boolean(
    parts?.some(
      (part) =>
        part.type === "tool_call" &&
        typeof part.toolName === "string" &&
        part.toolName.startsWith("browser")
    )
  );
}

/** Defense for persisted/replayed messages. Apply already drops evidence. */
export function filterVisibleArtifacts(
  artifacts: Artifact[] | undefined,
  options: { browserRun?: boolean } = {}
): Artifact[] {
  const seenConnectProviders = new Set<string>();
  return (
    artifacts?.filter((artifact) => {
      if (!shouldRenderInlineArtifactWithTrace(artifact)) {
        return false;
      }

      // In a browser run, meetings and documents are sources for the page,
      // not the answer; only cards that need the user stay, and jobs the
      // turn started on the Mac (a reopened chat has no parts to tell).
      if (
        options.browserRun &&
        getArtifactRole(artifact.type) !== "hitl" &&
        artifact.type !== MAC_AGENT_JOB_ARTIFACT_TYPE
      ) {
        return false;
      }

      if (
        shouldSuppressInlineChatActionArtifact({
          type: artifact.type,
          toolName: artifact.toolName,
          status: artifact.status,
          data: artifact.data,
        })
      ) {
        return false;
      }

      if (artifact.status === "complete" && artifact.data) {
        if (
          shouldHideArtifact(
            artifact.toolName,
            artifact.data as { type: string; [key: string]: unknown }
          )
        ) {
          return false;
        }
      }

      if (artifact.type === "connect_prompt") {
        const provider = connectPromptProvider(artifact);
        if (provider) {
          if (seenConnectProviders.has(provider)) return false;
          seenConnectProviders.add(provider);
        }
      }

      return true;
    }) ?? []
  );
}
