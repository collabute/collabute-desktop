// Query key factories
export {
  meetingKeys,
  calendarKeys,
  feedbackKeys,
  insightsKeys,
  recommendationsKeys,
} from "./query-keys";

// Meeting queries
export {
  useMeetings,
  useMeeting,
  useMeetingTranscript,
  useMeetingMessages,
  useMeetingInternalShares,
  useCreateMeetingInternalShares,
  useRevokeMeetingInternalShare,
  useMeetingModeSync,
  type MeetingMessage,
} from "./use-meeting-queries";
export { useMeetingNotes } from "./use-meeting-notes";

// Calendar queries
export { useCalendarEvents } from "./use-calendar-queries";

// Cache invalidation
export { useMeetingInvalidation } from "./use-meeting-invalidation";

// Folder queries
export {
  folderKeys,
  useFolders,
  useItemFolderIds,
  useCreateFolder,
  useUpdateFolder,
  useDeleteFolder,
  useAddToFolder,
  useRemoveFromFolder,
  useToggleItemFolder,
  useFolderItems,
} from "./use-folder-queries";

// Chat hook
export { useChat } from "./use-chat";
export {
  homeChatSessionKeys,
  useHomeChatSessions,
  useInvalidateHomeChatSessions,
} from "./use-home-chat-sessions";

// AI behavior preferences
export {
  aiBehaviorPreferenceKeys,
  useAiBehaviorPreferences,
  useUpdateAiBehaviorPreferences,
} from "./use-ai-behavior-preferences";

// Notification preferences
export {
  notificationPreferenceKeys,
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "./use-notification-preferences";

// Inbox queries
export {
  inboxKeys,
  useInboxNotifications,
  useInboxUnreadCount,
  useMarkNotificationsRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
  useInboxNewNotificationListener,
} from "./use-inbox-queries";

// Suggestion queries
export {
  suggestionKeys,
  useSuggestions,
  usePendingSuggestions,
  useSuggestion,
  usePendingSuggestionCount,
  useApproveSuggestion,
  useModifySuggestion,
  useRejectSuggestion,
  useTransformSuggestion,
} from "./use-suggestion-queries";

// Smart action layer (meeting action map)
export {
  meetingActionKeys,
  useMeetingActions,
  useSetMeetingActionStatus,
  useDetectSelectionAction,
  useDispatchMeetingAction,
} from "./use-meeting-actions";

// External task queries
export {
  externalTaskKeys,
  linearKeys,
  useExternalTasks,
  useExternalTasksInfinite,
  useExternalTask,
  useSyncExternalTasks,
  shouldAutoSyncExternalTasks,
  useLinearStatus,
  useConnectLinear,
  useDisconnectLinear,
  useLinearTeams,
  useSetLinearDefaultTeam,
  useLinearTeamMembers,
  useExternalTasksSyncStatus,
} from "./use-external-task-queries";

// Team queries
export {
  teamKeys,
  useTeamMembers,
  useTeamInvitations,
  useSendInvitation,
  useRevokeInvitation,
} from "./use-team-queries";

// Memory queries
export {
  memoryKeys,
  useMeetingConnections,
} from "./use-org-memory";

export { proactiveDeckKeys, useProactiveDeck } from "./use-proactive-deck";
export { useBlockerEscalation } from "./use-blocker-escalation";

// Slack queries
export {
  slackKeys,
  useSlackStatus,
  useConnectSlack,
  useDisconnectSlack,
  useSlackChannels,
  useSlackSuggestions,
  useSlackSuggestionsForContext,
  useSlackSuggestion,
  useSlackSuggestionsPendingCount,
  useSendSlackSuggestion,
  useSkipSlackSuggestion,
  useEditSlackSuggestion,
  useSnoozeSlackSuggestion,
  useSlackProactiveConfig,
  useUpdateSlackProactiveConfig,
  useRunSlackProactive,
} from "./use-slack-queries";

// Unified integrations status
export {
  integrationsStatusKeys,
  fetchIntegrationsStatus,
  useIntegrationsStatus,
} from "./use-integrations-status";

// Vercel queries
export {
  vercelKeys,
  useVercelStatus,
  useConnectVercel,
  useDisconnectVercel,
} from "./use-vercel-queries";

// Slack participant matching
export { useSlackParticipantMatch } from "./use-slack-participant-match";

// Microsoft Teams participant matching
export { useTeamsParticipantMatch } from "./use-teams-participant-match";

// Microsoft Teams queries
export {
  teamsKeys,
  useTeamsStatus,
  useConnectTeams,
  useDisconnectTeams,
  useTeamsTeams,
  useTeamsChannels,
  useTeamsMonitors,
  useCreateTeamsMonitor,
  useUpdateTeamsMonitor,
  useDeleteTeamsMonitor,
  useTeamsSuggestions,
  useTeamsSuggestionsPendingCount,
  useSendTeamsSuggestion,
  useDismissTeamsSuggestion,
  useTeamsProactiveConfig,
  useUpdateTeamsProactiveConfig,
  useRunTeamsProactive,
} from "./use-teams-queries";

// Feedback queries
export {
  useUploadFeedback,
  useFeedbackList,
  useFeedbackItem,
  useSearchFeedback,
} from "./use-feedback-queries";

// Insights queries
export {
  useInsightsDashboard,
  usePainPoints,
  useFeatureRequests,
  useInsightDetail,
  useTrends,
} from "./use-insights-queries";

// Recommendations queries
export {
  useRecommendations,
  useGenerateRecommendations,
  useApproveRecommendation,
  useRejectRecommendation,
} from "./use-recommendations-queries";

// PostHog analytics
export { usePostHogPageview } from "./use-posthog-pageview";
export { usePostHogSessionSync } from "./use-posthog-session-sync";

// Network status
export { useNetworkStatus } from "./use-network-status";
export { useConnectivity } from "./use-connectivity";
