// Query key factories
export { meetingKeys, calendarKeys } from "./query-keys";

// Meeting queries
export {
  useMeetings,
  useMeeting,
  useMeetingTranscript,
  useLiveMeetingTranscript,
  useMeetingMessages,
  useMeetingInternalShares,
  useCreateMeetingInternalShares,
  useRevokeMeetingInternalShare,
  useMeetingModeSync,
  type MeetingMessage,
} from "@renderer/features/meetings/hooks/use-meeting-queries";
export { useMeetingNotes } from "@renderer/features/meetings/hooks/use-meeting-notes";

// Calendar queries
export { useCalendarEvents } from "@renderer/features/meetings/hooks/use-calendar-queries";

// Cache invalidation
export { useMeetingInvalidation } from "@renderer/features/meetings/hooks/use-meeting-invalidation";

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
} from "@renderer/features/folders/hooks/use-folder-queries";

// Chat hook
export { useChat } from "@renderer/features/chat/hooks/use-chat";
export { useMessageQueue } from "@renderer/features/chat/hooks/use-message-queue";
export {
  homeChatSessionKeys,
  useHomeChatSessions,
  useInvalidateHomeChatSessions,
} from "@renderer/features/chat/hooks/use-home-chat-sessions";

// AI behavior preferences
export {
  aiBehaviorPreferenceKeys,
  useAiBehaviorPreferences,
  useUpdateAiBehaviorPreferences,
} from "@renderer/features/settings/hooks/use-ai-behavior-preferences";

// Notification preferences
export {
  notificationPreferenceKeys,
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@renderer/features/settings/hooks/use-notification-preferences";

// Inbox queries
export {
  inboxKeys,
  useInboxNotifications,
  useInboxUnreadCount,
  useMarkNotificationsRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
  useInboxNewNotificationListener,
} from "@renderer/features/inbox/hooks/use-inbox-queries";

// Smart action layer (meeting action map)
export {
  meetingActionKeys,
  useMeetingActions,
  useSetMeetingActionStatus,
  useDetectSelectionAction,
  useDispatchMeetingAction,
} from "@renderer/features/meetings/hooks/use-meeting-actions";
export {
  useMeetingTrail,
  useRecordMeetingShare,
  meetingTrailKeys,
} from "@renderer/features/meetings/hooks/use-meeting-trail";

// Linear status
export {
  linearKeys,
  useLinearStatus,
} from "@renderer/features/tasks/hooks/use-linear-status";

// Team queries
export {
  teamKeys,
  useTeamMembers,
  useTeamInvitations,
  useSendInvitation,
  useRevokeInvitation,
} from "@renderer/features/settings/hooks/use-team-queries";

// Memory queries
export {
  memoryKeys,
  useMeetingConnections,
} from "@renderer/features/memory/hooks/use-org-memory";


// Slack queries
export {
  slackKeys,
  useSlackStatus,
  useConnectSlack,
  useDisconnectSlack,
} from "@renderer/features/integrations/hooks/use-slack-queries";

// Unified integrations status
export {
  integrationsStatusKeys,
  fetchIntegrationsStatus,
  useIntegrationsStatus,
} from "@renderer/features/integrations/hooks/use-integrations-status";

// Vercel queries
export {
  vercelKeys,
  useVercelStatus,
  useConnectVercel,
  useDisconnectVercel,
} from "@renderer/features/integrations/hooks/use-vercel-queries";

// Slack participant matching
export { useSlackParticipantMatch } from "@renderer/features/integrations/hooks/use-slack-participant-match";

// iMessage Agent queries
export {
  imessageKeys,
  useImessageStatus,
  useCreateImessageSetupCode,
  useUpdateImessageSettings,
  useDisableImessage,
} from "@renderer/features/integrations/hooks/use-imessage-queries";

// PostHog analytics
export { usePostHogPageview } from "./use-posthog-pageview";
export { usePostHogSessionSync } from "./use-posthog-session-sync";

// Network status
export { useNetworkStatus } from "./use-network-status";
export { useConnectivity } from "./use-connectivity";
