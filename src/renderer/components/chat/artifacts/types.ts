import type { ArtifactType } from '../types';

// Tool name to human-readable label mapping
export const TOOL_LABELS: Record<string, string> = {
  getUpcomingEvents: 'Checking your calendar',
  getRecentMeetings: 'Finding your meetings',
  getMeetingSummary: 'Loading meeting summary',
  searchMeetings: 'Searching meetings',
  getTaskSuggestions: 'Finding action items',
  getMeetingTaskSuggestions: 'Loading task suggestions',
};

// Tool name to artifact type mapping
export const TOOL_TO_ARTIFACT_TYPE: Record<string, ArtifactType> = {
  getUpcomingEvents: 'calendar_events',
  getRecentMeetings: 'meetings',
  getMeetingSummary: 'meeting_summary',
  searchMeetings: 'meetings',
  getTaskSuggestions: 'task_suggestions',
  getMeetingTaskSuggestions: 'task_suggestions',
};

// Get human-readable label for a tool
export function getToolLabel(toolName: string): string {
  return TOOL_LABELS[toolName] || 'Working on it';
}

// Get artifact type for a tool
export function getArtifactType(toolName: string): ArtifactType {
  return TOOL_TO_ARTIFACT_TYPE[toolName] || 'meetings';
}
