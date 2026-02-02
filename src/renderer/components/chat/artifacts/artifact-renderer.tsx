import { AnimatePresence } from "framer-motion";
import type {
  Artifact,
  CalendarEventArtifactData,
  MeetingArtifactData,
  MeetingSummaryArtifactData,
  TaskSuggestionArtifactData,
  ConnectPromptArtifactData,
} from "../types";
import type {
  SuggestionModifications,
  SuggestionApproveResponse,
  LinearTeamMember,
} from "../../../../shared/types";
import { LoadingArtifact } from "./loading-artifact";
import { CalendarEventsCard } from "./calendar-events-card";
import { MeetingsCard } from "./meetings-card";
import { MeetingSummaryCard } from "./meeting-summary-card";
import { TaskSuggestionsCard } from "./task-suggestions-card";
import { ConnectPromptCard } from "./connect-prompt-card";

interface ArtifactRendererProps {
  artifact: Artifact;
  onViewMeeting?: (meetingId: string) => void;
  onSuggestionApprove?: (
    id: string,
    modifications?: SuggestionModifications,
  ) => Promise<SuggestionApproveResponse>;
  onSuggestionReject?: (id: string) => Promise<{ success: boolean }>;
  teamMembers?: LinearTeamMember[];
  onConnectIntegration?: (integrationType: string) => void;
}

export function ArtifactRenderer({
  artifact,
  onViewMeeting,
  onSuggestionApprove,
  onSuggestionReject,
  teamMembers,
  onConnectIntegration,
}: ArtifactRendererProps) {
  // Loading state
  if (artifact.status === "loading") {
    return (
      <AnimatePresence mode="wait">
        <LoadingArtifact toolName={artifact.toolName} />
      </AnimatePresence>
    );
  }

  // Error state
  if (artifact.status === "error") {
    return (
      <div className="text-xs text-red-400 bg-red-900/20 rounded-lg px-3 py-2">
        Failed to load: {artifact.error || "Unknown error"}
      </div>
    );
  }

  // Complete state - render based on type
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
      return <MeetingsCard meetings={meetings} onViewMeeting={onViewMeeting} />;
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
          <div className="text-xs text-neutral-400 bg-neutral-800/50 rounded-lg px-3 py-2">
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
          onReject={onSuggestionReject}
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
      const connectData = resultData as ConnectPromptArtifactData;

      return (
        <ConnectPromptCard
          integrationType={connectData.integrationType}
          integrationName={connectData.integrationName}
          message={connectData.message}
          onConnect={
            onConnectIntegration
              ? () => onConnectIntegration(connectData.integrationType)
              : undefined
          }
        />
      );
    }

    default:
      return null;
  }
}
