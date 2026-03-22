import {
  CalendarIcon,
  VideoIcon,
  EnvelopeIcon,
  ChatIcon,
  ListChecksIcon,
  SparkleIcon,
} from "@renderer/lib/hugeicons";
import { createElement, type ComponentType } from "react";
import type { ArtifactType } from "../types";

// Tool name to human-readable label mapping
export const TOOL_LABELS: Record<string, string> = {
  getUpcomingEvents: "Checking your calendar",
  getUpcomingCalendarEvents: "Checking your calendar",
  getRecentMeetings: "Finding your meetings",
  getMeetingSummary: "Loading meeting summary",
  searchMeetings: "Searching meetings",
  getTaskSuggestions: "Finding action items",
  getMeetingTaskSuggestions: "Loading task suggestions",
  // Calendar
  getCalendarEventsForDate: "Checking calendar events",
  prepareCreateCalendarEvent: "Create calendar event",
  // Gmail
  searchEmails: "Searching emails",
  prepareCreateEmail: "Send email",
  // Linear
  fetchWorkspaceContext: "Loading workspace context",
  getProjectStatus: "Checking project status",
  getMyTasks: "Fetching your tasks",
  getRecentActivity: "Getting recent activity",
  getOverdueTasks: "Finding overdue tasks",
  searchTasks: "Searching tasks",
  prepareCreateTask: "Create task",
  prepareBulkCreateTasks: "Create tasks",
  prepareUpdateTask: "Update task",
  prepareAssignTask: "Assign task",
  confirmAction: "Confirm action",
  // Slack
  getSlackConversations: "Fetching Slack messages",
  searchSlackMessages: "Searching Slack",
  listSlackChannels: "Listing Slack channels",
  getSlackChannelInfo: "Getting channel info",
  listSlackUsers: "Listing Slack users",
  getSlackUserInfo: "Getting user info",
  getSlackThreadReplies: "Fetching thread replies",
  sendSlackMessage: "Sending message",
  // Vercel
  listVercelTeams: "Listing Vercel teams",
  listVercelProjects: "Listing Vercel projects",
  getVercelProject: "Loading Vercel project",
  listVercelDeployments: "Checking deployments",
  getVercelDeployment: "Loading deployment status",
  getVercelDeploymentBuildLogs: "Diagnosing build failure",
  getVercelRuntimeLogs: "Investigating runtime incidents",
  getVercelBillingCharges: "Loading billing charges",
  summarizeVercelBilling: "Summarizing billing costs",
  findVercelBillingOptimizationGaps: "Finding cost optimizations",
  getVercelAccessLink: "Creating access link",
  fetchVercelUrl: "Fetching deployment URL",
  requestDisambiguation: "Needs your selection",
  resolveDisambiguationSelection: "Applying selection",
};

interface ToolIconConfig {
  icon: ComponentType<{ className?: string }>;
  className: string;
}

function VercelLogoIcon({ className }: { className?: string }) {
  return createElement(
    "span",
    {
      className: `inline-flex items-center justify-center rounded-sm bg-white p-[2px] ${
        className ?? ""
      }`,
      "aria-hidden": true,
    },
    createElement("img", {
      src: "/vercel-logo.svg",
      alt: "",
      className: "h-full w-full object-contain",
    })
  );
}

const TOOL_ICONS: Record<string, ToolIconConfig> = {
  getUpcomingEvents: { icon: CalendarIcon, className: "text-blue-400" },
  getUpcomingCalendarEvents: {
    icon: CalendarIcon,
    className: "text-blue-400",
  },
  getCalendarEventsForDate: { icon: CalendarIcon, className: "text-blue-400" },
  prepareCreateCalendarEvent: {
    icon: CalendarIcon,
    className: "text-blue-400",
  },
  getRecentMeetings: { icon: VideoIcon, className: "text-sky-400" },
  searchMeetings: { icon: VideoIcon, className: "text-sky-400" },
  getMeetingSummary: { icon: VideoIcon, className: "text-sky-400" },
  getTaskSuggestions: { icon: ListChecksIcon, className: "text-accent" },
  getMeetingTaskSuggestions: { icon: ListChecksIcon, className: "text-accent" },
  searchEmails: { icon: EnvelopeIcon, className: "text-red-400" },
  prepareCreateEmail: { icon: EnvelopeIcon, className: "text-red-400" },
  getProjectStatus: { icon: ListChecksIcon, className: "text-accent" },
  getMyTasks: { icon: ListChecksIcon, className: "text-accent" },
  getRecentActivity: { icon: ListChecksIcon, className: "text-accent" },
  getOverdueTasks: { icon: ListChecksIcon, className: "text-accent" },
  searchTasks: { icon: ListChecksIcon, className: "text-accent" },
  prepareCreateTask: { icon: ListChecksIcon, className: "text-accent" },
  prepareBulkCreateTasks: { icon: ListChecksIcon, className: "text-accent" },
  prepareUpdateTask: { icon: ListChecksIcon, className: "text-accent" },
  prepareAssignTask: { icon: ListChecksIcon, className: "text-accent" },
  confirmAction: { icon: ListChecksIcon, className: "text-accent" },
  getSlackConversations: { icon: ChatIcon, className: "text-green-400" },
  searchSlackMessages: { icon: ChatIcon, className: "text-green-400" },
  listSlackChannels: { icon: ChatIcon, className: "text-green-400" },
  getSlackChannelInfo: { icon: ChatIcon, className: "text-green-400" },
  listSlackUsers: { icon: ChatIcon, className: "text-green-400" },
  getSlackUserInfo: { icon: ChatIcon, className: "text-green-400" },
  getSlackThreadReplies: { icon: ChatIcon, className: "text-green-400" },
  sendSlackMessage: { icon: ChatIcon, className: "text-green-400" },
  listVercelTeams: { icon: VercelLogoIcon, className: "h-4 w-4" },
  listVercelProjects: { icon: VercelLogoIcon, className: "h-4 w-4" },
  getVercelProject: { icon: VercelLogoIcon, className: "h-4 w-4" },
  listVercelDeployments: { icon: VercelLogoIcon, className: "h-4 w-4" },
  getVercelDeployment: { icon: VercelLogoIcon, className: "h-4 w-4" },
  getVercelDeploymentBuildLogs: { icon: VercelLogoIcon, className: "h-4 w-4" },
  getVercelRuntimeLogs: { icon: VercelLogoIcon, className: "h-4 w-4" },
  getVercelBillingCharges: { icon: VercelLogoIcon, className: "h-4 w-4" },
  summarizeVercelBilling: { icon: VercelLogoIcon, className: "h-4 w-4" },
  findVercelBillingOptimizationGaps: {
    icon: VercelLogoIcon,
    className: "h-4 w-4",
  },
  getVercelAccessLink: { icon: VercelLogoIcon, className: "h-4 w-4" },
  fetchVercelUrl: { icon: VercelLogoIcon, className: "h-4 w-4" },
  requestDisambiguation: { icon: ListChecksIcon, className: "text-accent" },
  resolveDisambiguationSelection: {
    icon: ListChecksIcon,
    className: "text-accent",
  },
  fetchWorkspaceContext: {
    icon: SparkleIcon,
    className: "text-muted-foreground",
  },
};

// Tool name to artifact type mapping
export const TOOL_TO_ARTIFACT_TYPE: Record<string, ArtifactType> = {
  getUpcomingEvents: "calendar_events",
  getUpcomingCalendarEvents: "calendar_events",
  getRecentMeetings: "meetings",
  getMeetingSummary: "meeting_summary",
  searchMeetings: "meetings",
  getTaskSuggestions: "task_suggestions",
  getMeetingTaskSuggestions: "task_suggestions",
  // Calendar
  getCalendarEventsForDate: "calendar_events",
  prepareCreateCalendarEvent: "calendar_event_preview",
  prepareUpdateCalendarEvent: "calendar_event_preview",
  // Gmail
  searchEmails: "meetings", // Generic fallback
  prepareCreateEmail: "email_preview",
  // Linear
  getProjectStatus: "meetings",
  getMyTasks: "meetings",
  getRecentActivity: "meetings",
  getOverdueTasks: "meetings",
  searchTasks: "meetings",
  prepareCreateTask: "task_preview",
  prepareBulkCreateTasks: "bulk_task_preview",
  prepareUpdateTask: "task_preview",
  prepareAssignTask: "task_preview",
  confirmAction: "meetings",
  // Slack
  getSlackConversations: "meetings",
  searchSlackMessages: "meetings",
  listSlackChannels: "meetings",
  getSlackChannelInfo: "meetings",
  listSlackUsers: "meetings",
  getSlackUserInfo: "meetings",
  getSlackThreadReplies: "meetings",
  sendSlackMessage: "meetings",
  // Vercel
  listVercelTeams: "vercel_project_selection",
  listVercelProjects: "vercel_project_selection",
  getVercelProject: "vercel_project_selection",
  listVercelDeployments: "vercel_deployment_status",
  getVercelDeployment: "vercel_deployment_status",
  getVercelDeploymentBuildLogs: "vercel_build_log_summary",
  getVercelRuntimeLogs: "vercel_runtime_incident_summary",
  getVercelBillingCharges: "vercel_billing_summary",
  summarizeVercelBilling: "vercel_billing_summary",
  findVercelBillingOptimizationGaps: "vercel_billing_summary",
  getVercelAccessLink: "meetings",
  fetchVercelUrl: "meetings",
  requestDisambiguation: "disambiguation_prompt",
  resolveDisambiguationSelection: "disambiguation_prompt",
  fetchWorkspaceContext: "meetings",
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
  return (
    TOOL_ICONS[toolName] || {
      icon: SparkleIcon,
      className: "text-muted-foreground",
    }
  );
}
