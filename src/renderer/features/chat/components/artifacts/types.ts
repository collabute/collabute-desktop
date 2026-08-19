import {
  CalendarIcon,
  VideoIcon,
  EnvelopeIcon,
  ChatIcon,
  LinkIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  SparkleIcon,
} from "@renderer/lib/hugeicons";
import { createElement, type ComponentType } from "react";
import type { ArtifactType } from "@renderer/features/chat/components/types";

// Tool name to human-readable label mapping
export const TOOL_LABELS: Record<string, string> = {
  getUpcomingEvents: "Checking your calendar",
  getUpcomingCalendarEvents: "Checking your calendar",
  getRecentMeetings: "Finding your meetings",
  getMeetingSummary: "Loading meeting summary",
  searchMeetings: "Searching your meetings",
  getTaskSuggestions: "Finding action items",
  getMeetingTaskSuggestions: "Looking for task suggestions",
  // Calendar
  getCalendarEventsForDate: "Checking your calendar",
  prepareCreateCalendarEvent: "Setting up a calendar event",
  prepareCreateSchedule: "Setting up a routine",
  // Gmail
  searchEmails: "Searching your emails",
  prepareCreateEmail: "Drafting an email",
  // Linear
  fetchWorkspaceContext: "Loading your workspace",
  getProjectStatus: "Checking project status",
  getMyTasks: "Pulling up your tasks",
  getRecentActivity: "Checking recent activity",
  getOverdueTasks: "Looking for overdue tasks",
  searchTasks: "Searching your tasks",
  prepareCreateTask: "Preparing a new task",
  prepareBulkCreateTasks: "Preparing your tasks",
  prepareBulkUpdateTasks: "Updating your tasks",
  prepareUpdateTask: "Updating the task",
  prepareAssignTask: "Assigning the task",
  prepareImplementTask: "Preparing implementation",
  confirmAction: "Waiting for your confirmation",
  // Slack
  getSlackConversations: "Fetching Slack messages",
  searchSlackMessages: "Searching Slack",
  listSlackChannels: "Looking up Slack channels",
  getSlackChannelInfo: "Loading channel info",
  listSlackUsers: "Looking up Slack users",
  getSlackUserInfo: "Loading user info",
  getSlackThreadReplies: "Fetching thread replies",
  sendSlackMessage: "Sending your message",
  // Microsoft Teams
  getTeamsConversations: "Fetching Teams messages",
  searchTeamsMessages: "Searching Teams",
  listTeamsChannels: "Looking up Teams channels",
  getTeamsChannelInfo: "Loading channel info",
  listTeamsUsers: "Looking up Teams users",
  getTeamsUserInfo: "Loading user info",
  getTeamsThreadReplies: "Fetching thread replies",
  prepareSendTeamsMessage: "Preparing your message",
  // Vercel
  listVercelTeams: "Loading your Vercel teams",
  listVercelProjects: "Loading your Vercel projects",
  getVercelProject: "Loading project details",
  listVercelDeployments: "Checking your deployments",
  getVercelDeployment: "Loading deployment details",
  getVercelDeploymentBuildLogs: "Diagnosing the build failure",
  getVercelRuntimeLogs: "Investigating runtime issues",
  getVercelBillingCharges: "Pulling up billing charges",
  summarizeVercelBilling: "Summarizing your billing",
  findVercelBillingOptimizationGaps: "Finding cost savings",
  getVercelAccessLink: "Creating an access link",
  fetchVercelUrl: "Loading the deployment URL",
  githubSearchIssues: "Searching GitHub issues",
  githubGetIssue: "Loading GitHub issue",
  githubSearchPullRequests: "Searching GitHub pull requests",
  githubGetPullRequest: "Loading GitHub pull request",
  githubGetFile: "Reading GitHub file",
  githubListWorkflowRuns: "Checking GitHub Actions",
  githubProposeAction: "Preparing GitHub proposal",
  posthogListProjects: "Loading PostHog projects",
  posthogProjectStatus: "Checking PostHog project",
  posthogListDashboards: "Loading PostHog dashboards",
  posthogGetDashboard: "Loading PostHog dashboard",
  posthogListInsights: "Loading PostHog insights",
  posthogGetInsight: "Loading PostHog insight",
  posthogAskAnalytics: "Querying PostHog analytics",
  posthogValidateQuery: "Validating PostHog query",
  posthogRunQuery: "Running PostHog query",
  posthogListErrors: "Checking PostHog errors",
  posthogGetError: "Loading PostHog error",
  posthogWebAnalyticsDigest: "Loading PostHog web analytics",
  posthogLlmCostSummary: "Loading PostHog LLM costs",
  posthogSearchDocs: "Searching PostHog docs",
  // Notion
  searchNotion: "Searching Notion",
  getNotionPage: "Reading Notion page",
  getNotionDataSource: "Loading Notion database",
  queryNotionDataSource: "Querying Notion database",
  prepareCreateNotionPage: "Drafting Notion page",
  prepareUpdateNotionPage: "Drafting Notion update",
  searchCompanyBrain: "Searching company brain",
  getCompanyBrainSource: "Reading company brain source",
  listCompanyBrainImports: "Loading company brain imports",
  getCompanyBrainIngestionStatus: "Checking company brain ingestion",
  prepareCompanyBrainIngestion: "Preparing company brain import",
  prepareCompanyBrainCorrection: "Preparing company brain correction",
  prepareCompanyBrainRemoval: "Preparing company brain removal",
  requestDisambiguation: "Needs your selection",
  resolveDisambiguationSelection: "Applying your selection",
  // Web
  webSearch: "Searching the web",
  fetchWebPage: "Fetching a web page",
};

interface ToolIconConfig {
  icon: ComponentType<{ className?: string }>;
  className: string;
}

function NotionLogoIcon({ className }: { className?: string }) {
  return createElement(
    "span",
    {
      className: `inline-flex items-center justify-center overflow-hidden rounded-full bg-white ${
        className ?? ""
      }`,
      "aria-hidden": true,
    },
    createElement("img", {
      src: "/notion-logo.png",
      alt: "",
      className: "h-full w-full object-cover",
    })
  );
}

function VercelLogoIcon({ className }: { className?: string }) {
  return createElement(
    "span",
    {
      className: `inline-flex items-center justify-center overflow-hidden rounded-full bg-white ${
        className ?? ""
      }`,
      "aria-hidden": true,
    },
    createElement("img", {
      src: "/vercel-logo.svg",
      alt: "",
      className: "h-full w-full object-cover",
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
  prepareCreateSchedule: {
    icon: CalendarIcon,
    className: "text-cyan-400",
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
  prepareBulkUpdateTasks: { icon: ListChecksIcon, className: "text-accent" },
  prepareUpdateTask: { icon: ListChecksIcon, className: "text-accent" },
  prepareAssignTask: { icon: ListChecksIcon, className: "text-accent" },
  prepareImplementTask: { icon: ListChecksIcon, className: "text-accent" },
  confirmAction: { icon: ListChecksIcon, className: "text-accent" },
  getSlackConversations: { icon: ChatIcon, className: "text-green-400" },
  searchSlackMessages: { icon: ChatIcon, className: "text-green-400" },
  listSlackChannels: { icon: ChatIcon, className: "text-green-400" },
  getSlackChannelInfo: { icon: ChatIcon, className: "text-green-400" },
  listSlackUsers: { icon: ChatIcon, className: "text-green-400" },
  getSlackUserInfo: { icon: ChatIcon, className: "text-green-400" },
  getSlackThreadReplies: { icon: ChatIcon, className: "text-green-400" },
  sendSlackMessage: { icon: ChatIcon, className: "text-green-400" },
  getTeamsConversations: { icon: ChatIcon, className: "text-blue-400" },
  searchTeamsMessages: { icon: ChatIcon, className: "text-blue-400" },
  listTeamsChannels: { icon: ChatIcon, className: "text-blue-400" },
  getTeamsChannelInfo: { icon: ChatIcon, className: "text-blue-400" },
  listTeamsUsers: { icon: ChatIcon, className: "text-blue-400" },
  getTeamsUserInfo: { icon: ChatIcon, className: "text-blue-400" },
  getTeamsThreadReplies: { icon: ChatIcon, className: "text-blue-400" },
  prepareSendTeamsMessage: { icon: ChatIcon, className: "text-blue-400" },
  listVercelTeams: { icon: VercelLogoIcon, className: "h-8 w-8" },
  listVercelProjects: { icon: VercelLogoIcon, className: "h-8 w-8" },
  getVercelProject: { icon: VercelLogoIcon, className: "h-8 w-8" },
  listVercelDeployments: { icon: VercelLogoIcon, className: "h-8 w-8" },
  getVercelDeployment: { icon: VercelLogoIcon, className: "h-8 w-8" },
  getVercelDeploymentBuildLogs: { icon: VercelLogoIcon, className: "h-8 w-8" },
  getVercelRuntimeLogs: { icon: VercelLogoIcon, className: "h-8 w-8" },
  getVercelBillingCharges: { icon: VercelLogoIcon, className: "h-8 w-8" },
  summarizeVercelBilling: { icon: VercelLogoIcon, className: "h-8 w-8" },
  findVercelBillingOptimizationGaps: {
    icon: VercelLogoIcon,
    className: "h-8 w-8",
  },
  getVercelAccessLink: { icon: VercelLogoIcon, className: "h-8 w-8" },
  fetchVercelUrl: { icon: VercelLogoIcon, className: "h-8 w-8" },
  githubSearchIssues: { icon: ListChecksIcon, className: "text-foreground" },
  githubGetIssue: { icon: ListChecksIcon, className: "text-foreground" },
  githubSearchPullRequests: {
    icon: ListChecksIcon,
    className: "text-foreground",
  },
  githubGetPullRequest: { icon: ListChecksIcon, className: "text-foreground" },
  githubGetFile: { icon: ListChecksIcon, className: "text-foreground" },
  githubListWorkflowRuns: {
    icon: ListChecksIcon,
    className: "text-foreground",
  },
  githubProposeAction: { icon: ListChecksIcon, className: "text-foreground" },
  posthogListProjects: { icon: SparkleIcon, className: "text-orange-400" },
  posthogProjectStatus: { icon: SparkleIcon, className: "text-orange-400" },
  posthogListDashboards: { icon: SparkleIcon, className: "text-orange-400" },
  posthogGetDashboard: { icon: SparkleIcon, className: "text-orange-400" },
  posthogListInsights: { icon: SparkleIcon, className: "text-orange-400" },
  posthogGetInsight: { icon: SparkleIcon, className: "text-orange-400" },
  posthogAskAnalytics: { icon: SparkleIcon, className: "text-orange-400" },
  posthogValidateQuery: { icon: SparkleIcon, className: "text-orange-400" },
  posthogRunQuery: { icon: SparkleIcon, className: "text-orange-400" },
  posthogListErrors: { icon: SparkleIcon, className: "text-orange-400" },
  posthogGetError: { icon: SparkleIcon, className: "text-orange-400" },
  posthogWebAnalyticsDigest: {
    icon: SparkleIcon,
    className: "text-orange-400",
  },
  posthogLlmCostSummary: { icon: SparkleIcon, className: "text-orange-400" },
  posthogSearchDocs: { icon: SparkleIcon, className: "text-orange-400" },
  searchNotion: { icon: NotionLogoIcon, className: "h-8 w-8" },
  getNotionPage: { icon: NotionLogoIcon, className: "h-8 w-8" },
  getNotionDataSource: { icon: NotionLogoIcon, className: "h-8 w-8" },
  queryNotionDataSource: { icon: NotionLogoIcon, className: "h-8 w-8" },
  prepareCreateNotionPage: { icon: NotionLogoIcon, className: "h-8 w-8" },
  prepareUpdateNotionPage: { icon: NotionLogoIcon, className: "h-8 w-8" },
  requestDisambiguation: { icon: ListChecksIcon, className: "text-accent" },
  resolveDisambiguationSelection: {
    icon: ListChecksIcon,
    className: "text-accent",
  },
  fetchWorkspaceContext: {
    icon: SparkleIcon,
    className: "text-muted-foreground",
  },
  webSearch: { icon: MagnifyingGlassIcon, className: "text-cyan-400" },
  fetchWebPage: { icon: LinkIcon, className: "text-cyan-400" },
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
  prepareCreateSchedule: "schedule_preview",
  // Gmail
  searchEmails: "provider_result",
  prepareCreateEmail: "email_preview",
  // Linear
  getProjectStatus: "provider_result",
  getMyTasks: "provider_result",
  getRecentActivity: "provider_result",
  getOverdueTasks: "provider_result",
  searchTasks: "provider_result",
  prepareCreateTask: "task_preview",
  prepareBulkCreateTasks: "bulk_task_preview",
  prepareBulkUpdateTasks: "bulk_task_preview",
  prepareUpdateTask: "task_preview",
  prepareAssignTask: "task_preview",
  prepareImplementTask: "implementation_preview",
  confirmAction: "provider_result",
  // Slack
  getSlackConversations: "provider_result",
  searchSlackMessages: "provider_result",
  listSlackChannels: "provider_result",
  getSlackChannelInfo: "provider_result",
  listSlackUsers: "provider_result",
  getSlackUserInfo: "provider_result",
  getSlackThreadReplies: "provider_result",
  sendSlackMessage: "provider_result",
  // Microsoft Teams
  getTeamsConversations: "provider_result",
  searchTeamsMessages: "provider_result",
  listTeamsChannels: "provider_result",
  getTeamsChannelInfo: "provider_result",
  listTeamsUsers: "provider_result",
  getTeamsUserInfo: "provider_result",
  getTeamsThreadReplies: "provider_result",
  prepareSendTeamsMessage: "provider_result",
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
  getVercelAccessLink: "provider_result",
  fetchVercelUrl: "provider_result",
  githubSearchIssues: "provider_result",
  githubGetIssue: "provider_result",
  githubSearchPullRequests: "provider_result",
  githubGetPullRequest: "provider_result",
  githubGetFile: "provider_result",
  githubListWorkflowRuns: "provider_result",
  githubProposeAction: "provider_result",
  posthogListProjects: "provider_result",
  posthogProjectStatus: "provider_result",
  posthogListDashboards: "provider_result",
  posthogGetDashboard: "provider_result",
  posthogListInsights: "provider_result",
  posthogGetInsight: "provider_result",
  posthogAskAnalytics: "provider_result",
  posthogValidateQuery: "provider_result",
  posthogRunQuery: "provider_result",
  posthogListErrors: "provider_result",
  posthogGetError: "provider_result",
  posthogWebAnalyticsDigest: "provider_result",
  posthogLlmCostSummary: "provider_result",
  posthogSearchDocs: "provider_result",
  // Notion
  searchNotion: "provider_result",
  getNotionPage: "provider_result",
  getNotionDataSource: "provider_result",
  queryNotionDataSource: "provider_result",
  prepareCreateNotionPage: "notion_page_preview",
  prepareUpdateNotionPage: "notion_page_preview",
  searchCompanyBrain: "provider_result",
  getCompanyBrainSource: "provider_result",
  listCompanyBrainImports: "provider_result",
  getCompanyBrainIngestionStatus: "provider_result",
  prepareCompanyBrainIngestion: "company_brain_preview",
  prepareCompanyBrainCorrection: "company_brain_preview",
  prepareCompanyBrainRemoval: "company_brain_preview",
  requestDisambiguation: "disambiguation_prompt",
  resolveDisambiguationSelection: "disambiguation_prompt",
  fetchWorkspaceContext: "provider_result",
  // Web
  webSearch: "provider_result",
  fetchWebPage: "provider_result",
};

// Check if a tool has a client-side label mapping
export function hasToolLabel(toolName: string): boolean {
  return toolName in TOOL_LABELS;
}

type ToolLabelState = "active" | "complete" | "error";

const TOOL_LABEL_TRANSFORMS: Array<{
  active: string;
  complete: string;
  error: string;
}> = [
  { active: "Checking", complete: "Checked", error: "Couldn't check" },
  { active: "Finding", complete: "Found", error: "Couldn't find" },
  { active: "Loading", complete: "Loaded", error: "Couldn't load" },
  { active: "Searching", complete: "Searched", error: "Couldn't search" },
  { active: "Looking for", complete: "Looked for", error: "Couldn't look for" },
  { active: "Looking up", complete: "Looked up", error: "Couldn't look up" },
  { active: "Pulling up", complete: "Pulled up", error: "Couldn't pull up" },
  { active: "Preparing", complete: "Prepared", error: "Couldn't prepare" },
  { active: "Updating", complete: "Updated", error: "Couldn't update" },
  { active: "Assigning", complete: "Assigned", error: "Couldn't assign" },
  {
    active: "Waiting for",
    complete: "Waiting for",
    error: "Couldn't complete",
  },
  { active: "Fetching", complete: "Fetched", error: "Couldn't fetch" },
  { active: "Sending", complete: "Sent", error: "Couldn't send" },
  {
    active: "Summarizing",
    complete: "Summarized",
    error: "Couldn't summarize",
  },
  {
    active: "Investigating",
    complete: "Investigated",
    error: "Couldn't investigate",
  },
  { active: "Diagnosing", complete: "Diagnosed", error: "Couldn't diagnose" },
  { active: "Drafting", complete: "Drafted", error: "Couldn't draft" },
  { active: "Setting up", complete: "Set up", error: "Couldn't set up" },
  { active: "Requesting", complete: "Requested", error: "Couldn't request" },
  { active: "Resolving", complete: "Resolved", error: "Couldn't resolve" },
  { active: "Creating", complete: "Created", error: "Couldn't create" },
  { active: "Removing", complete: "Removed", error: "Couldn't remove" },
  { active: "Confirming", complete: "Confirmed", error: "Couldn't confirm" },
];

function applyToolLabelState(label: string, state: ToolLabelState): string {
  if (state === "active") {
    return label;
  }

  for (const transform of TOOL_LABEL_TRANSFORMS) {
    if (label.startsWith(`${transform.active} `)) {
      return `${state === "complete" ? transform.complete : transform.error} ${label.slice(transform.active.length + 1)}`;
    }

    if (label === transform.active) {
      return state === "complete" ? transform.complete : transform.error;
    }
  }

  return label;
}

/** Convert camelCase tool name to a natural active-voice label */
function humanizeToolName(toolName: string): string {
  const verbMap: Record<string, string> = {
    prepare: "Preparing",
    get: "Loading",
    fetch: "Fetching",
    list: "Looking up",
    search: "Searching",
    find: "Finding",
    load: "Loading",
    check: "Checking",
    resolve: "Resolving",
    send: "Sending",
    create: "Creating",
    update: "Updating",
    delete: "Removing",
    confirm: "Confirming",
    summarize: "Summarizing",
    request: "Requesting",
  };

  const match = toolName.match(/^([a-z]+?)([A-Z].*)/);
  if (!match) return "Working on it";

  const [, prefix, rest] = match;
  const verb =
    verbMap[prefix] ?? `${prefix.charAt(0).toUpperCase()}${prefix.slice(1)}ing`;
  const noun = rest
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase();

  return `${verb} ${noun}`;
}

// Get human-readable label for a tool
export function getToolLabel(
  toolName: string,
  state: ToolLabelState = "active"
): string {
  const baseLabel = TOOL_LABELS[toolName] || humanizeToolName(toolName);
  return applyToolLabelState(baseLabel, state);
}

// Get artifact type for a tool. Unknown tools get the generic provider_result
// treatment (backing data, no dedicated card) — never a domain card like
// meetings, which renders a misleading empty state for foreign payloads.
export function getArtifactType(toolName: string): ArtifactType {
  return TOOL_TO_ARTIFACT_TYPE[toolName] || "provider_result";
}

export function getToolIcon(toolName: string): ToolIconConfig {
  return (
    TOOL_ICONS[toolName] || {
      icon: SparkleIcon,
      className: "text-muted-foreground",
    }
  );
}
