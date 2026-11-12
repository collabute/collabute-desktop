import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { BehaviorEventInput } from "@shared/types";
import {
  enqueueBehaviorEvent,
  flushBehaviorEvents,
  getBehaviorEventQueueLengthForTests,
  mapAnalyticsEventToBehaviorEvent,
  resetBehaviorEventQueueForTests,
  sanitizeBehaviorEventMetadata,
} from "./behavior";

const originalWindow = globalThis.window;

beforeEach(() => {
  resetBehaviorEventQueueForTests();
});

afterEach(() => {
  resetBehaviorEventQueueForTests();
  if (originalWindow === undefined) {
    delete (globalThis as { window?: typeof globalThis.window }).window;
  } else {
    globalThis.window = originalWindow;
  }
});

describe("behavior analytics mapper", () => {
  it("maps pageviews into navigation behavior events", () => {
    const event = mapAnalyticsEventToBehaviorEvent("$pageview", {
      $current_url: "settings/integrations",
      sessionId: "session-1",
      timestamp: Date.UTC(2026, 4, 16, 12, 0, 0),
    });

    expect(event).toMatchObject({
      category: "navigation",
      eventType: "page.viewed.settings_integrations",
      source: "desktop",
      surface: "settings_integrations",
      sessionId: "session-1",
      occurredAt: "2026-05-16T12:00:00.000Z",
    });
  });

  it("classifies AI suggestion confirmations and carries target context", () => {
    const event = mapAnalyticsEventToBehaviorEvent(
      "Ticket_Suggestion_Accepted",
      {
        suggestionId: "sug_123",
        meetingId: "meet_123",
        providerType: "linear",
        ticketTitle: "Sensitive task title",
        resultCount: 2,
      }
    );

    expect(event).toMatchObject({
      category: "ai_suggestion_confirmation",
      eventType: "ticket.suggestion.accepted",
      surface: "tasks",
      targetType: "suggestion",
      targetId: "sug_123",
      metadata: {
        providerType: "linear",
        resultCount: 2,
      },
    });
    expect(event?.metadata).not.toHaveProperty("ticketTitle");
    expect(event?.metadata).not.toHaveProperty("meetingId");
  });

  it("classifies AI suggestion corrections separately from generic usage", () => {
    const event = mapAnalyticsEventToBehaviorEvent(
      "Ticket_Suggestion_Modified",
      {
        suggestionId: "sug_123",
        changedField: "assignee",
      }
    );

    expect(event).toMatchObject({
      category: "ai_suggestion_correction",
      eventType: "ticket.suggestion.modified",
      targetType: "suggestion",
      targetId: "sug_123",
      metadata: {
        changedField: "assignee",
      },
    });
  });

  it("classifies dismissals and skips operational failure noise", () => {
    expect(
      mapAnalyticsEventToBehaviorEvent("Notification_Dismissed", {
        notificationType: "tickets-ready",
      })?.category
    ).toBe("dismissal");

    expect(
      mapAnalyticsEventToBehaviorEvent("AI_Response_Failed", {})
    ).toBeNull();
    expect(mapAnalyticsEventToBehaviorEvent("Auth_Logged_In", {})).toBeNull();
  });

  it("keeps only behavioral metadata dimensions", () => {
    const metadata = sanitizeBehaviorEventMetadata({
      contextType: "meeting",
      duration: 120,
      query: "private search text",
      promptText: "private prompt",
      description: "private task description",
      bodyText: "private body",
      note: "private note",
      question: "private question",
      answer: "private answer",
      summary: "private summary",
      comment: "private comment",
      selectedText: "private selection",
      userEmail: "person@example.com",
      currentUrl: "https://example.com/private",
      flags: ["fast", "team"],
    });

    expect(metadata).toEqual({
      contextType: "meeting",
      duration: 120,
      flags: ["fast", "team"],
    });
  });

  it("records nothing in a test build with analytics off", async () => {
    const calls: BehaviorEventInput[][] = [];
    globalThis.window = {
      collabute: {
        behavior: {
          recordEvents: async (events: BehaviorEventInput[]) => {
            calls.push(events);
            return { recorded: events.length };
          },
        },
      },
    } as typeof globalThis.window;
    process.env.VITE_COLLABUTE_NO_ANALYTICS = "1";
    try {
      enqueueBehaviorEvent({
        category: "navigation",
        eventType: "page.viewed.home",
        source: "desktop",
        occurredAt: "2026-05-16T12:00:00.000Z",
      });
      await flushBehaviorEvents();
    } finally {
      delete process.env.VITE_COLLABUTE_NO_ANALYTICS;
    }
    expect(getBehaviorEventQueueLengthForTests()).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("requeues failed batches and retries them", async () => {
    const calls: BehaviorEventInput[][] = [];
    let attempt = 0;

    globalThis.window = {
      collabute: {
        behavior: {
          recordEvents: async (events: BehaviorEventInput[]) => {
            calls.push(events.map((event) => ({ ...event })));
            attempt += 1;
            return attempt === 1
              ? { recorded: 0, error: "Gateway unavailable" }
              : { recorded: events.length };
          },
        },
      },
    } as typeof globalThis.window;

    enqueueBehaviorEvent({
      category: "navigation",
      eventType: "page.viewed.home",
      source: "desktop",
      occurredAt: "2026-05-16T12:00:00.000Z",
    });

    await flushBehaviorEvents();

    expect(getBehaviorEventQueueLengthForTests()).toBe(1);

    await flushBehaviorEvents();

    expect(getBehaviorEventQueueLengthForTests()).toBe(0);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.[0]?.eventType).toBe("page.viewed.home");
    expect(calls[1]?.[0]?.eventType).toBe("page.viewed.home");
  });
});
