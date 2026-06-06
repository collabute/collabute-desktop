import type {
  Artifact,
  CalendarEventArtifactData,
  MeetingArtifactData,
  MeetingSummaryArtifactData,
  TaskSuggestionArtifactData,
  TaskPreviewArtifactData,
  BulkTaskPreviewArtifactData,
  BulkRetryRequest,
  CalendarEventPreviewArtifactData,
  EmailPreviewArtifactData,
  ConnectPromptArtifactData,
  VercelProjectSelectionArtifactData,
  VercelDeploymentStatusArtifactData,
  VercelBuildLogSummaryArtifactData,
  VercelRuntimeIncidentSummaryArtifactData,
  VercelBillingSummaryArtifactData,
  DisambiguationPromptArtifactData,
} from "../types";
import type {
  SuggestionModifications,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  LinearTeamMember,
} from "../../../../shared/types";
import { LoadingArtifact } from "./loading-artifact";
import { CalendarEventsCard } from "./calendar-events-card";
import { MeetingsCard } from "./meetings-card";
import { MeetingSummaryCard } from "./meeting-summary-card";
import { TaskSuggestionsCard } from "./task-suggestions-card";
import { TaskPreviewCard } from "./task-preview-card";
import { BulkTaskPreviewCard } from "./bulk-task-preview-card";
import { TaskSuccessCard } from "./task-success-card";
import { TaskErrorCard } from "./task-error-card";
import { CalendarEventPreviewCard } from "./calendar-event-preview-card";
import { EmailPreviewCard } from "./email-preview-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { CollapsibleToolCall } from "./collapsible-tool-call";
import {
  getToolIcon,
  getToolLabel,
  shouldDefaultExpandArtifact,
  shouldSuppressToolCallHeader,
} from "./types";
import {
  VercelBillingSummaryCard,
  VercelBuildLogSummaryCard,
  VercelDeploymentStatusCard,
  VercelProjectSelectionCard,
  VercelRuntimeIncidentSummaryCard,
} from "./vercel-artifact-cards";
import { DisambiguationPromptCard } from "./disambiguation-prompt-card";
import { normalizeConnectPromptData } from "../../../lib/integration-requirements";
import { parseTaskError } from "../../../lib/task-error-parse";
import type { TranscriptFocus } from "../../../lib/transcript-focus";

interface ArtifactRendererProps {
  artifact: Artifact;
  hasVisibleToolTrace?: boolean;
  onViewMeeting?: (
    meetingId: string,
    transcriptFocus?: TranscriptFocus | null
  ) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  onSuggestionModify?: (
    id: string,
    prompt: string
  ) => Promise<SuggestionModifyResponse>;
  teamMembers?: LinearTeamMember[];
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData
  ) => Promise<void> | void;
  onConfirmAction?: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onRetryFailed?: (payload: BulkRetryRequest) => void;
  onDisambiguationSelect?: (
    pendingId: string,
    optionId: string
  ) => Promise<void>;
}

function getExecutedTaskAction(action: unknown): "create" | "update" | "assign" | null {
  return action === "create" || action === "update" || action === "assign"
    ? action
    : null;
}

function isExecutedTaskResult(data: unknown): data is Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return false;
  }

  const record = data as Record<string, unknown>;
  return (
    (record.type === "task_executed" || record.type === "bulk_task_executed") &&
    (record.requiresConfirmation === false || "autonomyDecision" in record)
  );
}

function getTaskExecutionError(data: Record<string, unknown>): string | null {
  return typeof data.error === "string" && data.error.trim().length > 0
    ? data.error
    : null;
}

function getTaskExecutionErrorCode(data: Record<string, unknown>): string | undefined {
  const code =
    typeof data.errorCode === "string"
      ? data.errorCode
      : typeof data.code === "string"
        ? data.code
        : undefined;
  return code?.trim() || undefined;
}

function renderTaskExecutionError(
  data: Record<string, unknown>,
  onConnectIntegration?: ArtifactRendererProps["onConnectIntegration"]
) {
  const error = getTaskExecutionError(data);
  if (!error) return null;

  const parsed = parseTaskError(error, getTaskExecutionErrorCode(data));
  return (
    <TaskErrorCard
      kind={parsed.kind}
      message={parsed.message}
      taskIdentifier={parsed.taskIdentifier}
      userEmail={parsed.userEmail}
      onConnectLinear={
        parsed.kind === "not_connected" && onConnectIntegration
          ? () => onConnectIntegration("linear")
          : undefined
      }
    />
  );
}

function getExecutedBulkTasks(
  data: Record<string, unknown>
): Parameters<typeof TaskSuccessCard>[0]["tasks"] {
  if (Array.isArray(data.tasks)) {
    return data.tasks as Parameters<typeof TaskSuccessCard>[0]["tasks"];
  }

  const createdItems = Array.isArray(data.created) ? data.created : [];
  const failedItems = Array.isArray(data.failed) ? data.failed : [];

  return [
    ...createdItems.map((item) => {
      const record =
        item && typeof item === "object" && !Array.isArray(item)
          ? (item as Record<string, unknown>)
          : {};
      return {
        success: true,
        task: {
          key: typeof record.key === "string" ? record.key : undefined,
          title: typeof record.title === "string" ? record.title : undefined,
          url: typeof record.url === "string" ? record.url : undefined,
        },
        title: typeof record.title === "string" ? record.title : undefined,
      };
    }),
    ...failedItems.map((item) => {
      const record =
        item && typeof item === "object" && !Array.isArray(item)
          ? (item as Record<string, unknown>)
          : {};
      return {
        success: false,
        title:
          typeof record.title === "string"
            ? record.title
            : typeof item === "string"
              ? item
              : "Task",
        error: typeof record.error === "string" ? record.error : undefined,
      };
    }),
  ];
}

function getExecutedBulkCount(value: unknown, fallback: number): number {
  if (typeof value === "number") return value;
  if (Array.isArray(value)) return value.length;
  return fallback;
}

export function ArtifactRenderer({
  artifact,
  hasVisibleToolTrace = false,
  onViewMeeting,
  onSuggestionApprove,
  onSuggestionReject,
  onSuggestionModify,
  teamMembers,
  onConnectIntegration,
  onConfirmAction,
  onRetryFailed,
  onDisambiguationSelect,
}: ArtifactRendererProps) {
  const toolLabel = getToolLabel(
    artifact.toolName,
    artifact.status === "complete"
      ? "complete"
      : artifact.status === "error"
        ? "error"
        : "active"
  );
  const toolIcon = getToolIcon(artifact.toolName);

  // Loading state
  if (artifact.status === "loading") {
    return <LoadingArtifact toolName={artifact.toolName} status="loading" />;
  }

  // Error state
  if (artifact.status === "error") {
    return (
      <CollapsibleToolCall
        label={`${toolLabel} (failed)`}
        icon={toolIcon.icon}
        iconClassName={toolIcon.className}
        defaultExpanded={artifact.defaultExpanded}
      >
        <div className="rounded-lg border border-border bg-red-900/20 px-3 py-2 text-xs text-red-400">
          Failed to load: {artifact.error || "Unknown error"}
        </div>
      </CollapsibleToolCall>
    );
  }

  // Complete state - render based on type with smooth reveal animation
  const renderCompleteArtifact = () => {
    switch (artifact.type) {
      case "calendar_events": {
        // Extract events from the result data
        const resultData = artifact.data as
          | {
              type?: string;
              events?: CalendarEventArtifactData[];
              error?: string;
              message?: string;
            }
          | CalendarEventArtifactData[];
        const events = Array.isArray(resultData)
          ? resultData
          : resultData?.events || [];
        return (
          <CalendarEventsCard
            events={events}
            error={Array.isArray(resultData) ? undefined : resultData?.error}
            message={Array.isArray(resultData) ? undefined : resultData?.message}
          />
        );
      }

      case "meetings": {
        // Extract meetings from the result data
        const resultData = artifact.data as
          | { type?: string; meetings?: MeetingArtifactData[] }
          | MeetingArtifactData[];
        const meetings = Array.isArray(resultData)
          ? resultData
          : resultData?.meetings || [];
        return (
          <MeetingsCard
            meetings={meetings}
            toolName={artifact.toolName}
            onViewMeeting={onViewMeeting}
          />
        );
      }

      case "meeting_summary": {
        // Extract meeting data from the result
        const resultData = artifact.data as
          | { type?: string; meeting?: MeetingSummaryArtifactData }
          | MeetingSummaryArtifactData;
        const meeting =
          "meeting" in resultData && resultData.meeting
            ? resultData.meeting
            : (resultData as MeetingSummaryArtifactData);

        if (!meeting || !meeting.id) {
          return (
            <div className="text-xs text-muted-foreground bg-muted/60 rounded-lg px-3 py-2">
              No meeting found.
            </div>
          );
        }

        return (
          <MeetingSummaryCard meeting={meeting} onViewMeeting={onViewMeeting} />
        );
      }

      case "task_suggestions": {
        // Extract suggestions from the result data
        const resultData = artifact.data as
          | TaskSuggestionArtifactData
          | {
              type?: string;
              suggestions?: TaskSuggestionArtifactData["suggestions"];
              meetingId?: string | null;
              meetingTitle?: string | null;
            };
        const suggestions =
          "suggestions" in resultData ? resultData.suggestions : [];
        const meetingTitle =
          "meetingTitle" in resultData ? resultData.meetingTitle : null;

        return (
          <TaskSuggestionsCard
            suggestions={suggestions || []}
            meetingTitle={meetingTitle || null}
            teamMembers={teamMembers}
            onApprove={onSuggestionApprove}
            onModify={onSuggestionModify}
            onReject={onSuggestionReject}
          />
        );
      }

      case "task_preview": {
        if (isExecutedTaskResult(artifact.data)) {
          const errorCard = renderTaskExecutionError(
            artifact.data,
            onConnectIntegration
          );
          if (errorCard) return errorCard;

          const action = getExecutedTaskAction(artifact.data.action);
          if (!action) return null;
          return (
            <TaskSuccessCard
              action={action}
              task={artifact.data.task as Parameters<typeof TaskSuccessCard>[0]["task"]}
              subtitle="Completed automatically based on your trust setting."
            />
          );
        }

        const previewData = artifact.data as TaskPreviewArtifactData;
        if (!previewData?.pendingId || !onConfirmAction) return null;
        return (
          <TaskPreviewCard
            data={previewData}
            teamMembers={teamMembers}
            onConfirm={onConfirmAction}
            onConnectIntegration={onConnectIntegration}
          />
        );
      }

      case "bulk_task_preview": {
        if (isExecutedTaskResult(artifact.data)) {
          const errorCard = renderTaskExecutionError(
            artifact.data,
            onConnectIntegration
          );
          if (errorCard) return errorCard;

          const tasks = getExecutedBulkTasks(artifact.data);
          const created = getExecutedBulkCount(
            artifact.data.created,
            tasks?.filter((task) => task.success).length ?? 0
          );
          const failed = getExecutedBulkCount(
            artifact.data.failed,
            tasks?.filter((task) => !task.success).length ?? 0
          );
          return (
            <TaskSuccessCard
              action="create"
              tasks={tasks}
              created={created}
              failed={failed}
              subtitle="Completed automatically based on your trust setting."
              onRetryFailed={
                onRetryFailed && tasks
                  ? (failedTitles) =>
                      onRetryFailed({
                        action: "create",
                        tasks: failedTitles.map((title) => ({ title })),
                        failed: failedTitles.map((title, index) => ({
                          index,
                          title,
                        })),
                      })
                  : undefined
              }
            />
          );
        }

        const bulkData = artifact.data as BulkTaskPreviewArtifactData;
        if (!bulkData?.pendingId || !onConfirmAction) return null;
        return (
          <BulkTaskPreviewCard
            data={bulkData}
            teamMembers={teamMembers}
            onConfirm={onConfirmAction}
            onConnectIntegration={onConnectIntegration}
            onRetryFailed={onRetryFailed}
          />
        );
      }

      case "calendar_event_preview": {
        const calendarData = artifact.data as CalendarEventPreviewArtifactData;
        if (!calendarData) return null;
        if (calendarData.pendingId && !onConfirmAction) return null;
        return (
          <CalendarEventPreviewCard
            data={calendarData}
            onConfirm={onConfirmAction ?? (async () => ({ success: false }))}
            onConnectIntegration={onConnectIntegration}
          />
        );
      }

      case "email_preview": {
        const emailData = artifact.data as EmailPreviewArtifactData;
        if (!emailData) return null;
        if (emailData.pendingId && !onConfirmAction) return null;
        return (
          <EmailPreviewCard
            data={emailData}
            onConfirm={onConfirmAction ?? (async () => ({ success: false }))}
            onConnectIntegration={onConnectIntegration}
          />
        );
      }

      case "disambiguation_prompt": {
        const promptData = artifact.data as DisambiguationPromptArtifactData;
        if (!promptData?.pendingId) return null;
        return (
          <DisambiguationPromptCard
            data={promptData}
            onSelect={onDisambiguationSelect}
          />
        );
      }

      case "connect_prompt": {
        // Check if artifact.data has the connect prompt structure
        const resultData = artifact.data as
          | ConnectPromptArtifactData
          | {
              notConnected?: boolean;
              integrationType?: string;
              integrationName?: string;
              message?: string;
            }
          | undefined;

        if (
          !resultData ||
          !("notConnected" in resultData) ||
          !resultData.notConnected
        ) {
          return null;
        }

        // Handle both old and new formats
        const connectData = normalizeConnectPromptData(
          resultData as ConnectPromptArtifactData
        );

        return (
          <ConnectPromptCard
            integrationType={connectData.integrationType}
            integrationName={connectData.integrationName}
            message={connectData.message}
            reason={connectData.reason}
            requiredAction={connectData.requiredAction}
            resume={connectData.resume}
            onConnect={
              onConnectIntegration
                ? () => onConnectIntegration(connectData.integrationType, connectData)
                : undefined
            }
          />
        );
      }

      case "vercel_project_selection": {
        const data = artifact.data as VercelProjectSelectionArtifactData;
        if (!data) return null;
        return <VercelProjectSelectionCard data={data} />;
      }

      case "vercel_deployment_status": {
        const data = artifact.data as VercelDeploymentStatusArtifactData;
        if (!data) return null;
        return <VercelDeploymentStatusCard data={data} />;
      }

      case "vercel_build_log_summary": {
        const data = artifact.data as VercelBuildLogSummaryArtifactData;
        if (!data) return null;
        return <VercelBuildLogSummaryCard data={data} />;
      }

      case "vercel_runtime_incident_summary": {
        const data = artifact.data as VercelRuntimeIncidentSummaryArtifactData;
        if (!data) return null;
        return <VercelRuntimeIncidentSummaryCard data={data} />;
      }

      case "vercel_billing_summary": {
        const data = artifact.data as VercelBillingSummaryArtifactData;
        if (!data) return null;
        return <VercelBillingSummaryCard data={data} />;
      }

      case "provider_result": {
        if (!artifact.data) return null;
        return (
          <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words text-muted-foreground">
              {JSON.stringify(artifact.data, null, 2)}
            </pre>
          </div>
        );
      }

      default:
        return null;
    }
  };

  const completeContent = renderCompleteArtifact();

  if (!completeContent) return null;

  if (artifact.type === "connect_prompt") {
    return completeContent;
  }

  // Preview artifacts (task, calendar, email) need Confirm/Cancel visible — always expand
  const needsConfirmation =
    artifact.type === "task_preview" ||
    artifact.type === "bulk_task_preview" ||
    artifact.type === "calendar_event_preview" ||
    artifact.type === "email_preview";
  const isHighSignalOpsArtifact =
    artifact.type === "vercel_deployment_status" ||
    artifact.type === "vercel_build_log_summary" ||
    artifact.type === "vercel_runtime_incident_summary" ||
    artifact.type === "vercel_billing_summary";
  const isDisambiguationPrompt =
    artifact.type === "disambiguation_prompt" ||
    artifact.toolName === "requestDisambiguation" ||
    artifact.toolName === "resolveDisambiguationSelection";
  const defaultExpanded = shouldDefaultExpandArtifact(artifact.type, {
    needsConfirmation,
    isHighSignalOpsArtifact,
    isDisambiguationPrompt,
    defaultExpanded: artifact.defaultExpanded,
  });
  const hideHeader = shouldSuppressToolCallHeader(
    artifact.type,
    hasVisibleToolTrace
  );

  return (
    <CollapsibleToolCall
      label={toolLabel}
      icon={toolIcon.icon}
      iconClassName={toolIcon.className}
      defaultExpanded={defaultExpanded}
      hideHeader={hideHeader}
    >
      {completeContent}
    </CollapsibleToolCall>
  );
}
