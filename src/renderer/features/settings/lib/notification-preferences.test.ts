import { describe, expect, it } from "bun:test";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORY_OPTIONS,
  NOTIFICATION_DELIVERY_OPTIONS,
  getNotificationCategoryOptions,
  normalizeNotificationPreferences,
  toNotificationPreferencesInput,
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

  it("keeps only the categories the gateway returned and ignores unsupported ones", () => {
    const normalized = normalizeNotificationPreferences({
      preferences: [
        {
          category: "TICKET_UPDATE",
          deliveryMode: "BATCHED",
          updatedAt: "2026-05-20T00:00:00.000Z",
        },
        { category: "MEETING_SUMMARY", deliveryMode: "OFF", updatedAt: null },
        {
          category: "TEAM_QUESTION",
          deliveryMode: "OFF",
          updatedAt: "2026-05-20T00:00:00.000Z",
        } as never,
      ],
    });

    expect(normalized.preferences).toEqual([
      { category: "MEETING_SUMMARY", deliveryMode: "OFF", updatedAt: null },
      {
        category: "TICKET_UPDATE",
        deliveryMode: "BATCHED",
        updatedAt: "2026-05-20T00:00:00.000Z",
      },
    ]);
  });

  describe("against a gateway that doesn't know AGENT_MESSAGES", () => {
    const oldGateway = normalizeNotificationPreferences({
      preferences: [
        { category: "MEETING_SUMMARY", deliveryMode: "IMMEDIATE", updatedAt: null },
        { category: "TICKET_UPDATE", deliveryMode: "BATCHED", updatedAt: null },
        { category: "BLOCKER_ALERT", deliveryMode: "IMMEDIATE", updatedAt: null },
        { category: "INTEGRATIONS", deliveryMode: "OFF", updatedAt: null },
      ],
    });

    it("hides the Messages from agents row", () => {
      expect(
        getNotificationCategoryOptions(oldGateway).map((option) => option.id)
      ).toEqual(["MEETING_SUMMARY", "TICKET_UPDATE", "BLOCKER_ALERT", "INTEGRATIONS"]);
    });

    it("saves only the categories the gateway returned", () => {
      expect(
        toNotificationPreferencesInput(oldGateway, {
          MEETING_SUMMARY: "OFF",
          TICKET_UPDATE: "BATCHED",
          BLOCKER_ALERT: "IMMEDIATE",
          INTEGRATIONS: "OFF",
          AGENT_MESSAGES: "OFF",
        })
      ).toEqual({
        preferences: [
          { category: "MEETING_SUMMARY", deliveryMode: "OFF" },
          { category: "TICKET_UPDATE", deliveryMode: "BATCHED" },
          { category: "BLOCKER_ALERT", deliveryMode: "IMMEDIATE" },
          { category: "INTEGRATIONS", deliveryMode: "OFF" },
        ],
      });
    });
  });

  it("shows and saves AGENT_MESSAGES when the gateway returns it", () => {
    const newGateway = normalizeNotificationPreferences(
      DEFAULT_NOTIFICATION_PREFERENCES
    );
    expect(
      getNotificationCategoryOptions(newGateway).map((option) => option.id)
    ).toContain("AGENT_MESSAGES");
    expect(
      toNotificationPreferencesInput(newGateway, {
        AGENT_MESSAGES: "BATCHED",
      }).preferences
    ).toContainEqual({ category: "AGENT_MESSAGES", deliveryMode: "BATCHED" });
  });
});
