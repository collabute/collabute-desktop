import type { ArtifactType } from "../types";

// Tool name to human-readable label mapping
export const TOOL_LABELS: Record<string, string> = {
  getUpcomingEvents: "Checking your calendar",
  getRecentMeetings: "Finding your meetings",
  getMeetingSummary: "Loading meeting summary",
  searchMeetings: "Searching meetings",
  getTaskSuggestions: "Finding action items",
  getMeetingTaskSuggestions: "Loading task suggestions",
  // Calendar
  getCalendarEventsForDate: "Checking calendar events",
  // Gmail
  searchEmails: "Searching emails",
  // Linear
  getProjectStatus: "Checking project status",
  getMyTasks: "Fetching your tasks",
  getRecentActivity: "Getting recent activity",
  getOverdueTasks: "Finding overdue tasks",
  searchTasks: "Searching tasks",
  // Slack
  getSlackConversations: "Fetching Slack messages",
  searchSlackMessages: "Searching Slack",
  listSlackChannels: "Listing Slack channels",
  getSlackChannelInfo: "Getting channel info",
  listSlackUsers: "Listing Slack users",
  getSlackUserInfo: "Getting user info",
  getSlackThreadReplies: "Fetching thread replies",
  sendSlackMessage: "Sending message",
};

// Tool name to artifact type mapping
export const TOOL_TO_ARTIFACT_TYPE: Record<string, ArtifactType> = {
  getUpcomingEvents: "calendar_events",
  getRecentMeetings: "meetings",
  getMeetingSummary: "meeting_summary",
  searchMeetings: "meetings",
  getTaskSuggestions: "task_suggestions",
  getMeetingTaskSuggestions: "task_suggestions",
  // Calendar
  getCalendarEventsForDate: "calendar_events",
  // Gmail
  searchEmails: "meetings", // Generic fallback
  // Linear
  getProjectStatus: "meetings",
  getMyTasks: "meetings",
  getRecentActivity: "meetings",
  getOverdueTasks: "meetings",
  searchTasks: "meetings",
  // Slack
  getSlackConversations: "meetings",
  searchSlackMessages: "meetings",
  listSlackChannels: "meetings",
  getSlackChannelInfo: "meetings",
  listSlackUsers: "meetings",
  getSlackUserInfo: "meetings",
  getSlackThreadReplies: "meetings",
  sendSlackMessage: "meetings",
};

// Get human-readable label for a tool
export function getToolLabel(toolName: string): string {
  return TOOL_LABELS[toolName] || "Working on it";
}

// Get artifact type for a tool
export function getArtifactType(toolName: string): ArtifactType {
  return TOOL_TO_ARTIFACT_TYPE[toolName] || "meetings";
}
