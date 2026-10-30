import { describe, expect, it } from "bun:test";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORY_OPTIONS,
  NOTIFICATION_DELIVERY_OPTIONS,
  normalizeNotificationPreferences,
} from "./notification-preferences";

describe("notification preferences", () => {
  it("exposes every supported notification category", () => {
    expect(NOTIFICATION_CATEGORY_OPTIONS.map((option) => option.id)).toEqual([
      "MEETING_SUMMARY",
      "TICKET_UPDATE",
      "BLOCKER_ALERT",
      "INTEGRATIONS",
      "AGENT_MESSAGES",
    ]);
  });

  it("exposes immediate, batched, and off delivery options", () => {
    expect(NOTIFICATION_DELIVERY_OPTIONS.map((option) => option.id)).toEqual([
      "IMMEDIATE",
      "BATCHED",
      "OFF",
    ]);
  });

  it("defaults every category to immediate", () => {
    expect(DEFAULT_NOTIFICATION_PREFERENCES.preferences).toEqual([
      { category: "MEETING_SUMMARY", deliveryMode: "IMMEDIATE", updatedAt: null },
      { category: "TICKET_UPDATE", deliveryMode: "IMMEDIATE", updatedAt: null },
      { category: "BLOCKER_ALERT", deliveryMode: "IMMEDIATE", updatedAt: null },
      { category: "INTEGRATIONS", deliveryMode: "IMMEDIATE", updatedAt: null },
      { category: "AGENT_MESSAGES", deliveryMode: "IMMEDIATE", updatedAt: null },
    ]);
  });

  it("normalizes partial gateway responses and ignores unsupported categories", () => {
    const normalized = normalizeNotificationPreferences({
      preferences: [
        {
          category: "TICKET_UPDATE",
          deliveryMode: "BATCHED",
          updatedAt: "2026-05-20T00:00:00.000Z",
        },
        {
          category: "TEAM_QUESTION",
          deliveryMode: "OFF",
          updatedAt: "2026-05-20T00:00:00.000Z",
        } as never,
      ],
    });

    expect(normalized.preferences).toEqual([
      { category: "MEETING_SUMMARY", deliveryMode: "IMMEDIATE", updatedAt: null },
      {
        category: "TICKET_UPDATE",
        deliveryMode: "BATCHED",
        updatedAt: "2026-05-20T00:00:00.000Z",
      },
      { category: "BLOCKER_ALERT", deliveryMode: "IMMEDIATE", updatedAt: null },
      { category: "INTEGRATIONS", deliveryMode: "IMMEDIATE", updatedAt: null },
      { category: "AGENT_MESSAGES", deliveryMode: "IMMEDIATE", updatedAt: null },
    ]);
  });
});
