/**
 * Helper functions for common tracking patterns
 */

import { trackEvent } from "./tracker";
import type {
  RecordingEventProperties,
  MeetingEventProperties,
  TicketEventProperties,
  SearchEventProperties,
  AIEventProperties,
  BaseEventProperties,
} from "./types";
import {
  RECORDING_EVENTS,
  MEETING_EVENTS,
  TICKET_EVENTS,
  SEARCH_EVENTS,
  AI_CHAT_EVENTS,
  AI_PROCESSING_EVENTS,
  SHORTCUT_EVENTS,
  MOUSE_EVENTS,
} from "./events";
import { recordAnalyticsHeuristicSignal } from "./heuristics";

/**
 * Track recording-related actions
 */
export function trackRecordingAction(
  action: keyof typeof RECORDING_EVENTS,
  properties?: Partial<RecordingEventProperties>
): void {
  trackEvent(RECORDING_EVENTS[action], properties);
}

/**
 * Track meeting-related actions
 */
export function trackMeetingAction(
  action: keyof typeof MEETING_EVENTS,
  meetingId: string,
  properties?: Partial<MeetingEventProperties>
): void {
  trackEvent(MEETING_EVENTS[action], {
    meetingId,
    ...properties,
  });
}

/**
 * Track ticket-related actions
 */
export function trackTicketAction(
  action: keyof typeof TICKET_EVENTS,
  properties?: Partial<TicketEventProperties>
): void {
  trackEvent(TICKET_EVENTS[action], properties);
}

/**
 * Track search-related actions
 */
export function trackSearchAction(
  action: keyof typeof SEARCH_EVENTS,
  properties?: Partial<SearchEventProperties>
): void {
  trackEvent(SEARCH_EVENTS[action], properties);

  if (
    action === "OPENED" ||
    action === "OPENED_FROM_MENU_BAR" ||
    action === "OPENED_FROM_SIDEBAR" ||
    action === "OPENED_FROM_DASHBOARD" ||
    action === "OPENED_FROM_HOTKEY" ||
    action === "STARTED_QUERY" ||
    action === "QUERY_ENTERED" ||
    action === "QUERY_MODIFIED" ||
    action === "RESULT_CLICKED" ||
    action === "RESULT_OPENED" ||
    action === "COMPLETED_WITH_RESULT"
  ) {
    recordAnalyticsHeuristicSignal({
      type: "action",
      kind: "search",
      feature: "search",
      timestamp:
        typeof properties?.timestamp === "number" ? properties.timestamp : undefined,
    });
  }
}

/**
 * Track AI chat-related actions
 */
export function trackAIChatAction(
  action: keyof typeof AI_CHAT_EVENTS,
  properties?: Partial<AIEventProperties>
): void {
  trackEvent(AI_CHAT_EVENTS[action], properties);
}

/**
 * Track AI processing-related actions
 */
export function trackAIProcessingAction(
  action: keyof typeof AI_PROCESSING_EVENTS,
  properties?: Partial<AIEventProperties>
): void {
  trackEvent(AI_PROCESSING_EVENTS[action], properties);
}

/**
 * Track shortcut usage and feed the local heuristic model.
 */
export function trackShortcutUsage(
  action: keyof typeof SHORTCUT_EVENTS,
  properties?: Partial<BaseEventProperties> & {
    feature?:
      | "search"
      | "recording"
      | "settings"
      | "meeting"
      | "ticket"
      | "inbox"
      | "schedule";
  }
): void {
  trackEvent(SHORTCUT_EVENTS.USED, properties);
  if (action !== "USED") {
    trackEvent(SHORTCUT_EVENTS[action], properties);
  }

  recordAnalyticsHeuristicSignal({
    type: "action",
    kind: "shortcut",
    feature: properties?.feature,
    timestamp:
      typeof properties?.timestamp === "number" ? properties.timestamp : undefined,
  });
}

/**
 * Track pointer interactions and feed the local heuristic model.
 */
export function trackMouseInteraction(
  action: keyof typeof MOUSE_EVENTS,
  properties?: Partial<BaseEventProperties> & {
    feature?:
      | "search"
      | "recording"
      | "settings"
      | "meeting"
      | "ticket"
      | "inbox"
      | "support"
      | "schedule";
  }
): void {
  trackEvent(MOUSE_EVENTS[action], properties);
  recordAnalyticsHeuristicSignal({
    type: "action",
    kind: "pointer",
    feature: properties?.feature,
    timestamp:
      typeof properties?.timestamp === "number" ? properties.timestamp : undefined,
  });
}
