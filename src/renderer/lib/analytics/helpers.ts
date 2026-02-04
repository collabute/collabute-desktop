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
} from "./types";
import {
  RECORDING_EVENTS,
  MEETING_EVENTS,
  TICKET_EVENTS,
  SEARCH_EVENTS,
  AI_CHAT_EVENTS,
  AI_PROCESSING_EVENTS,
} from "./events";

/**
 * Track recording-related actions
 */
export function trackRecordingAction(
  action: keyof typeof RECORDING_EVENTS,
  properties?: Partial<RecordingEventProperties>,
): void {
  trackEvent(RECORDING_EVENTS[action], properties);
}

/**
 * Track meeting-related actions
 */
export function trackMeetingAction(
  action: keyof typeof MEETING_EVENTS,
  meetingId: string,
  properties?: Partial<MeetingEventProperties>,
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
  properties?: Partial<TicketEventProperties>,
): void {
  trackEvent(TICKET_EVENTS[action], properties);
}

/**
 * Track search-related actions
 */
export function trackSearchAction(
  action: keyof typeof SEARCH_EVENTS,
  properties?: Partial<SearchEventProperties>,
): void {
  trackEvent(SEARCH_EVENTS[action], properties);
}

/**
 * Track AI chat-related actions
 */
export function trackAIChatAction(
  action: keyof typeof AI_CHAT_EVENTS,
  properties?: Partial<AIEventProperties>,
): void {
  trackEvent(AI_CHAT_EVENTS[action], properties);
}

/**
 * Track AI processing-related actions
 */
export function trackAIProcessingAction(
  action: keyof typeof AI_PROCESSING_EVENTS,
  properties?: Partial<AIEventProperties>,
): void {
  trackEvent(AI_PROCESSING_EVENTS[action], properties);
}
