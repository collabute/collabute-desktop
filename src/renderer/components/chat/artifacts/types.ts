import { Calendar, Video, Mail, MessageSquare, ListTodo, Sparkles, type LucideIcon } from "lucide-react"
import type { ArtifactType } from "../types"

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
}

interface ToolIconConfig {
  icon: LucideIcon
  className: string
}

const TOOL_ICONS: Record<string, ToolIconConfig> = {
  getUpcomingEvents: { icon: Calendar, className: "text-blue-400" },
  getCalendarEventsForDate: { icon: Calendar, className: "text-blue-400" },
  getRecentMeetings: { icon: Video, className: "text-sky-400" },
  searchMeetings: { icon: Video, className: "text-sky-400" },
  getMeetingSummary: { icon: Video, className: "text-sky-400" },
  getTaskSuggestions: { icon: ListTodo, className: "text-accent" },
  getMeetingTaskSuggestions: { icon: ListTodo, className: "text-accent" },
  searchEmails: { icon: Mail, className: "text-red-400" },
  getProjectStatus: { icon: ListTodo, className: "text-accent" },
  getMyTasks: { icon: ListTodo, className: "text-accent" },
  getRecentActivity: { icon: ListTodo, className: "text-accent" },
  getOverdueTasks: { icon: ListTodo, className: "text-accent" },
  searchTasks: { icon: ListTodo, className: "text-accent" },
  getSlackConversations: { icon: MessageSquare, className: "text-green-400" },
  searchSlackMessages: { icon: MessageSquare, className: "text-green-400" },
  listSlackChannels: { icon: MessageSquare, className: "text-green-400" },
  getSlackChannelInfo: { icon: MessageSquare, className: "text-green-400" },
  listSlackUsers: { icon: MessageSquare, className: "text-green-400" },
  getSlackUserInfo: { icon: MessageSquare, className: "text-green-400" },
  getSlackThreadReplies: { icon: MessageSquare, className: "text-green-400" },
  sendSlackMessage: { icon: MessageSquare, className: "text-green-400" },
}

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

export function getToolIcon(toolName: string): ToolIconConfig {
  return TOOL_ICONS[toolName] || { icon: Sparkles, className: "text-muted-foreground" }
}
