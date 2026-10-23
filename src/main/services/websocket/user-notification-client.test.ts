import { describe, expect, it } from "bun:test";
import {
  readInboxNotificationEvent,
  UserNotificationClient,
} from "./user-notification-client";
import type { InboxNotification } from "../../../shared/types";

type TokenRequest = { reason: string; forceRefresh?: boolean };

type FakeSocket = {
  auth: unknown;
  io: {
    opts: { extraHeaders?: Record<string, string> };
  };
};

function createFakeSocket(): FakeSocket {
  return {
    auth: { token: "old-token" },
    io: {
      opts: {
        extraHeaders: {
          Authorization: "Bearer old-token",
        },
      },
    },
  };
}

describe("UserNotificationClient auth refresh", () => {
  it("force-refreshes socket auth once on connect errors and updates headers", async () => {
    const tokenRequests: TokenRequest[] = [];
    const client = new UserNotificationClient() as unknown as {
      config: unknown;
      socket: FakeSocket;
      reconnectAttempts: number;
      refreshSocketAuth: (
        reason: "connect_error",
        options: { forceRefresh: boolean }
      ) => Promise<void>;
    };
    client.config = {
      serverUrl: "http://localhost:8080",
      token: "old-token",
      userId: "user-1",
      getToken: async (context: TokenRequest) => {
        tokenRequests.push(context);
        return context.forceRefresh ? "new-token" : "old-token";
      },
    };
    client.socket = createFakeSocket();
    client.reconnectAttempts = 6;

    await client.refreshSocketAuth("connect_error", { forceRefresh: true });

    expect(tokenRequests).toContainEqual({
      reason: "connect_error",
      forceRefresh: true,
    });
    expect(client.socket.auth).toEqual({ token: "new-token" });
    expect(client.socket.io.opts.extraHeaders?.Authorization).toBe(
      "Bearer new-token"
    );
    expect(client.reconnectAttempts).toBe(0);
  });
});

describe("readInboxNotificationEvent", () => {
  const notification = {
    id: "n1",
    title: "Draft replies",
    description: "3 drafts ready",
    type: "SYNC_COMPLETED",
    sourceType: "SYSTEM",
    read: false,
    createdAt: "2026-10-23T10:00:00.000Z",
  } as unknown as InboxNotification;

  it("reads the flat payload the meeting service sends", () => {
    expect(readInboxNotificationEvent(notification)).toBe(notification);
  });

  it("still reads the wrapped shape", () => {
    expect(readInboxNotificationEvent({ notification })).toBe(notification);
  });

  it("drops anything else", () => {
    expect(readInboxNotificationEvent(null)).toBeNull();
    expect(readInboxNotificationEvent({} as never)).toBeNull();
  });
});
