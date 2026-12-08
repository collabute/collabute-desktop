import { t } from "@renderer/lib/i18n";
import type {
  Artifact,
  MeetingSummaryArtifactData,
  TaskSuggestionArtifactData,
  TaskPreviewArtifactData,
  BulkTaskPreviewArtifactData,
  BulkRetryRequest,
  CalendarEventPreviewArtifactData,
  BookingActionPreviewArtifactData,
  BookingRescheduleLinkArtifactData,
  SchedulePreviewArtifactData,
  EmailPreviewArtifactData,
  NotionPagePreviewArtifactData,
  ConnectorActionPreviewArtifactData,
  MacActionArtifactData,
  ConnectPromptArtifactData,
  ConnectIntegrationOptions,
  VercelProjectSelectionArtifactData,
  VercelDeploymentStatusArtifactData,
  VercelBuildLogSummaryArtifactData,
  VercelRuntimeIncidentSummaryArtifactData,
  VercelBillingSummaryArtifactData,
  DisambiguationPromptArtifactData,
  ImplementationPreviewArtifactData,
} from "@renderer/features/chat/components/types";
import type {
  SuggestionModifications,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  LinearTeamMember,
} from "@shared/types";
import { MeetingSummaryCard } from "./meeting-summary-card";
import { TaskSuggestionsCard } from "./task-suggestions-card";
import { TaskPreviewCard } from "./task-preview-card";
import { BulkTaskPreviewCard } from "./bulk-task-preview-card";
import { BulkTaskUpdateCard, type BulkTaskUpdateData } from "./bulk-task-update-card";
import { TaskSuccessCard } from "./task-success-card";
import { TaskErrorCard } from "./task-error-card";
import { CalendarEventPreviewCard } from "./calendar-event-preview-card";
import {
  BookingActionCard,
  BookingRescheduleLinkCard,
} from "./booking-action-card";
import { SchedulePreviewCard } from "./schedule-preview-card";
import { EmailPreviewCard } from "./email-preview-card";
import { NotionPagePreviewCard } from "./notion-page-preview-card";
import { ConnectorActionPreviewCard } from "./connector-action-preview-card";
import { MacActionCard } from "./mac-action-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import {
  VercelBillingSummaryCard,
  VercelBuildLogSummaryCard,
  VercelDeploymentStatusCard,
  VercelProjectSelectionCard,
  VercelRuntimeIncidentSummaryCard,
} from "./vercel-artifact-cards";
import { DisambiguationPromptCard } from "./disambiguation-prompt-card";
import { ImplementationPreview } from "./implementation-preview";
import { CompanyBrainResultCard } from "./company-brain-result-card";
import { GeneratedFileCard } from "./generated-file-card";
import { MacAgentJobCard } from "./mac-agent-job-card";
import { getToolLabel } from "./types";
import { AlertCircleIcon, CheckListIcon } from "@hugeicons/core-free-icons";
import { ActionStateCard } from "./action-card-states";
import { shouldHideArtifact } from "@renderer/features/chat/lib/artifact-filter";
import { normalizeConnectPromptData } from "@renderer/features/integrations/lib/integration-requirements";
import { withChosenConnectProvider } from "@renderer/features/chat/lib/connect-prompt-continue";
import { parseTaskError } from "@renderer/features/tasks/lib/task-error-parse";
import { getTaskActionProvider } from "@renderer/features/tasks/lib/task-provider-display";
import type { TranscriptFocus } from "@renderer/features/meetings/lib/transcript-focus";

interface ArtifactRendererProps {
  artifact: Artifact;
  onViewMeeting?: (
    meetingId: string,
    transcriptFocus?: TranscriptFocus | null
  ) => void;
  onViewSchedule?: (scheduleId: string) => void;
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
    data?: ConnectPromptArtifactData,
    options?: ConnectIntegrationOptions
  ) => Promise<void> | void;
  onSkipConnect?: (
    data: ConnectPromptArtifactData,
    artifactId: string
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
  /** Sends a chat message as the user, e.g. a card's suggested next step. */
  onSendFollowUp?: (message: string) => void;
  onDisambiguationSelect?: (
    pendingId: string,
    optionId: string
  ) => Promise<void>;
  layout?: "standalone" | "inline";
  hasPrecedingText?: boolean;
}

function getExecutedTaskAction(
  action: unknown
): "create" | "update" | "assign" | null {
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

function getTaskExecutionErrorCode(
  data: Record<string, unknown>
): string | undefined {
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
  const taskProvider = getTaskActionProvider(getExecutedProviderType(data));
  return (
    <TaskErrorCard
      header={{
        provider: taskProvider.logo,
        icon: CheckListIcon,
        verb: "Task",
        target: taskProvider.name ?? undefined,
      }}
      kind={parsed.kind}
      message={parsed.message}
      taskIdentifier={parsed.taskIdentifier}
      userEmail={parsed.userEmail}
      onConnectLinear={
        parsed.kind === "not_connected" && onConnectIntegration
          ? () =>
              onConnectIntegration("linear", {
                type: "connect_prompt",
                notConnected: true,
                integrationType: "linear",
                integrationName: "Linear",
                message:
                  "I can help with that, but Linear isn't connected yet. Connect it and I'll continue.",
              })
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

function getExecutedProviderType(
  data: Record<string, unknown>
): string | undefined {
  return typeof data.providerType === "string" ? data.providerType : undefined;
}

export function ArtifactRenderer({
  artifact,
  onViewMeeting,
  onViewSchedule,
  onSuggestionApprove,
  onSuggestionReject,
  onSuggestionModify,
  teamMembers,
  onConnectIntegration,
  onSkipConnect,
  onConfirmAction,
  onRetryFailed,
  onSendFollowUp,
  onDisambiguationSelect,
  layout = "standalone",
  hasPrecedingText = true,
}: ArtifactRendererProps) {
  // A created file previews while it is written and owns its error state.
  if (artifact.type === "generated_file") {
    return <GeneratedFileCard artifact={artifact} />;
  }

  // Loading renders no chrome — the collapsed tool work row owns in-flight state.
  if (artifact.status === "loading") {
    return null;
  }

  // Implement HITL is a quiet strip, not the tinted tool-error card.
  if (artifact.type === "implementation_preview") {
    const record =
      artifact.data &&
      typeof artifact.data === "object" &&
      !Array.isArray(artifact.data)
        ? (artifact.data as Record<string, unknown>)
        : undefined;
    const confirmationError =
      record?.confirmationState === "cancelled" &&
      typeof record.confirmationError === "string" &&
      record.confirmationError.trim().length > 0
        ? record.confirmationError.trim()
        : undefined;

    return (
      <ImplementationPreview
        data={record as ImplementationPreviewArtifactData | undefined}
        artifactError={
          artifact.status === "error" ? artifact.error : confirmationError
        }
        onOpenSettings={
          onConnectIntegration
            ? (target) => onConnectIntegration(target)
            : undefined
        }
      />
    );
  }

  // Errors must stay visible after the turn completes, otherwise a failed
  // tool call leaves no trace in the conversation.
  if (artifact.status === "error") {
    return (
      <ActionStateCard
        header={{
          icon: AlertCircleIcon,
          verb: getToolLabel(artifact.toolName, "error"),
        }}
        state="failed"
        message={artifact.error ?? t("Something went wrong.")}
      />
    );
  }

  // Complete state - render based on type with smooth reveal animation
  const renderCompleteArtifact = () => {
    const completeData =
      artifact.data &&
      typeof artifact.data === "object" &&
      !Array.isArray(artifact.data)
        ? (artifact.data as Record<string, unknown>)
        : undefined;
    const terminalConfirmationError =
      completeData?.confirmationState === "cancelled" &&
      typeof completeData.confirmationError === "string" &&
      completeData.confirmationError.trim().length > 0
        ? completeData.confirmationError.trim()
        : undefined;

    // Booking cards show their own failure (with the scheduling-link fallback).
    if (
      terminalConfirmationError &&
      artifact.type !== "company_brain_preview" &&
      artifact.type !== "booking_action_preview"
    ) {
      return (
        <ActionStateCard
          header={{
            icon: AlertCircleIcon,
            verb: getToolLabel(artifact.toolName, "complete"),
          }}
          state="failed"
          title={t("Action could not be completed")}
          message={terminalConfirmationError}
        />
      );
    }

    switch (artifact.type) {
      case "calendar_events":
      case "meetings":
        return null;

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
            <p className="text-small leading-5 text-muted-foreground">
              {t("No meeting found.")}
            </p>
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
              task={
                artifact.data.task as Parameters<
                  typeof TaskSuccessCard
                >[0]["task"]
              }
              providerType={getExecutedProviderType(artifact.data)}
              subtitle={t(
                "Completed automatically based on your trust setting."
              )}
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
        // One change for many tasks: its own compact card, before and after.
        if ((artifact.data as { action?: string })?.action === "bulk_update") {
          return (
            <BulkTaskUpdateCard
              data={artifact.data as unknown as BulkTaskUpdateData}
              onConfirm={onConfirmAction}
            />
          );
        }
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
              providerType={getExecutedProviderType(artifact.data)}
              subtitle={t(
                "Completed automatically based on your trust setting."
              )}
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
            onSkipConnect={
              onSkipConnect
                ? (data) => onSkipConnect(data, artifact.id)
                : undefined
            }
          />
        );
      }

      case "booking_action_preview": {
        const bookingData = artifact.data as BookingActionPreviewArtifactData;
        if (!bookingData) return null;
        if (bookingData.pendingId && !onConfirmAction) return null;
        return (
          <BookingActionCard
            data={bookingData}
            onConfirm={onConfirmAction ?? (async () => ({ success: false }))}
            onSendFollowUp={onSendFollowUp}
          />
        );
      }

      case "booking_reschedule_link": {
        const linkData = artifact.data as BookingRescheduleLinkArtifactData;
        if (!linkData) return null;
        return <BookingRescheduleLinkCard data={linkData} />;
      }

      case "schedule_preview": {
        const scheduleData = artifact.data as SchedulePreviewArtifactData;
        if (!scheduleData) return null;
        if (scheduleData.pendingId && !onConfirmAction) return null;
        return (
          <SchedulePreviewCard
            data={scheduleData}
            onConfirm={onConfirmAction ?? (async () => ({ success: false }))}
            onViewSchedule={onViewSchedule}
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
            onSkipConnect={
              onSkipConnect
                ? (data) => onSkipConnect(data, artifact.id)
                : undefined
            }
          />
        );
      }

      case "notion_page_preview": {
        const notionData = artifact.data as NotionPagePreviewArtifactData;
        if (!notionData) return null;
        if (notionData.pendingId && !onConfirmAction) return null;
        return (
          <NotionPagePreviewCard
            data={notionData}
            onConfirm={onConfirmAction ?? (async () => ({ success: false }))}
            onConnectIntegration={onConnectIntegration}
            onSkipConnect={
              onSkipConnect
                ? (data) => onSkipConnect(data, artifact.id)
                : undefined
            }
          />
        );
      }

      case "connector_action_preview": {
        const connectorData =
          artifact.data as ConnectorActionPreviewArtifactData;
        if (!connectorData) return null;
        if (connectorData.pendingId && !onConfirmAction) return null;
        return (
          <ConnectorActionPreviewCard
            data={connectorData}
            onConfirm={onConfirmAction ?? (async () => ({ success: false }))}
          />
        );
      }

      case "company_brain_preview": {
        const companyBrainData = artifact.data as Record<string, unknown>;
        return (
          <CompanyBrainResultCard
            data={companyBrainData}
            onConfirm={onConfirmAction}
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

        if (
          shouldHideArtifact(
            artifact.toolName,
            resultData as { type: string; [key: string]: unknown }
          )
        ) {
          return null;
        }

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
            availableProjects={connectData.availableProjects}
            scope={connectData.scope}
            options={connectData.options}
            toolName={artifact.toolName}
            layout={layout}
            hasPrecedingText={hasPrecedingText}
            onConnect={
              onConnectIntegration
                ? (options) =>
                    onConnectIntegration(
                      options?.provider ?? connectData.integrationType,
                      withChosenConnectProvider(connectData, options?.provider),
                      { ...options, artifactId: artifact.id }
                    )
                : undefined
            }
            onSkip={
              onSkipConnect
                ? () => onSkipConnect(connectData, artifact.id)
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

      case "mac_agent_job":
        return <MacAgentJobCard artifact={artifact} />;

      case "mac_action": {
        const macData = artifact.data as MacActionArtifactData;
        if (!macData?.pendingId || !onConfirmAction) return null;
        return <MacActionCard data={macData} onConfirm={onConfirmAction} />;
      }

      case "provider_result":
        // Generic tool results back the assistant's text answer; rendering
        // them (raw JSON or otherwise) leaks tool internals to the user.
        return null;

      default:
        return null;
    }
  };

  const completeContent = renderCompleteArtifact();

  if (!completeContent) return null;

  // Render the result card directly, without any tool-call header chrome.
  return completeContent;
}
