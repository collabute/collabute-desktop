import { t } from "@renderer/lib/i18n";
import { CheckListIcon } from "@hugeicons/core-free-icons";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardRows,
  ChatCardTitle,
  StatusPill,
} from "@renderer/features/chat/components/chat-card";
import { ActionCardHeader } from "./action-card-states";
import type {
  TaskSuggestion,
  SuggestionModifications,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  LinearTeamMember,
} from "@shared/types";
import { TaskSuggestionItem } from "./task-suggestion-item";

interface TaskSuggestionsCardProps {
  suggestions: TaskSuggestion[];
  meetingTitle: string | null;
  teamMembers?: LinearTeamMember[];
  onApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onReject?: (id: string) => Promise<{ success: boolean }>;
  onModify?: (id: string, prompt: string) => Promise<SuggestionModifyResponse>;
}

export function TaskSuggestionsCard({
  suggestions,
  meetingTitle,
  teamMembers,
  onApprove,
  onReject,
  onModify,
}: TaskSuggestionsCardProps) {
  // Default handlers that return error if not provided
  const handleApprove =
    onApprove ||
    (async () => ({
      result: { success: false, error: t("Approval not configured") },
    }));

  const handleReject = onReject || (async () => ({ success: false }));
  const handleModify =
    onModify ||
    (async () => ({
      success: false,
      error: t("Modify not configured"),
    }));

  const headerText =
    suggestions.length === 1
      ? t("1 action item")
      : t("{count} action items", { count: suggestions.length });

  return (
    <ChatCard state={suggestions.length > 0 ? "pending" : "idle"}>
      <ActionCardHeader
        header={{
          icon: CheckListIcon,
          verb: t("Suggested tasks"),
          target: meetingTitle ?? undefined,
        }}
        status={
          suggestions.length > 0 ? (
            <StatusPill tone="pending">
              {t("{count} to review", { count: suggestions.length })}
            </StatusPill>
          ) : null
        }
      />
      <ChatCardBody>
        {suggestions.length === 0 ? (
          <ChatCardDescription className="mt-0">
            {t("No action items found.")}
          </ChatCardDescription>
        ) : (
          <>
            <ChatCardTitle>{headerText}</ChatCardTitle>
            <ChatCardRows className="mb-[-14px]">
              {suggestions.map((suggestion) => (
                <TaskSuggestionItem
                  key={suggestion.id}
                  suggestion={suggestion}
                  teamMembers={teamMembers}
                  onApprove={handleApprove}
                  onModify={handleModify}
                  onReject={handleReject}
                />
              ))}
            </ChatCardRows>
          </>
        )}
      </ChatCardBody>
    </ChatCard>
  );
}
