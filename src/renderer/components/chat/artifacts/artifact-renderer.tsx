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
import { CalendarEventPreviewCard } from "./calendar-event-preview-card";
import { EmailPreviewCard } from "./email-preview-card";
import { ConnectPromptCard } from "./connect-prompt-card";
import { CollapsibleToolCall } from "./collapsible-tool-call";
import { getToolIcon, getToolLabel } from "./types";
import {
  VercelBillingSummaryCard,
  VercelBuildLogSummaryCard,
  VercelDeploymentStatusCard,
  VercelProjectSelectionCard,
  VercelRuntimeIncidentSummaryCard,
} from "./vercel-artifact-cards";
import { DisambiguationPromptCard } from "./disambiguation-prompt-card";
import { normalizeConnectPromptData } from "../../../lib/integration-requirements";

interface ArtifactRendererProps {
  artifact: Artifact;
  onViewMeeting?: (meetingId: string) => void;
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

export function ArtifactRenderer({
  artifact,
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
          | { type?: string; events?: CalendarEventArtifactData[] }
          | CalendarEventArtifactData[];
        const events = Array.isArray(resultData)
          ? resultData
          : resultData?.events || [];
        return <CalendarEventsCard events={events} />;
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
          <MeetingsCard meetings={meetings} onViewMeeting={onViewMeeting} />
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
  const defaultExpanded =
    needsConfirmation ||
    isHighSignalOpsArtifact ||
    isDisambiguationPrompt ||
    artifact.defaultExpanded;

  return (
    <CollapsibleToolCall
      label={toolLabel}
      icon={toolIcon.icon}
      iconClassName={toolIcon.className}
      defaultExpanded={defaultExpanded}
    >
      {completeContent}
    </CollapsibleToolCall>
  );
}
