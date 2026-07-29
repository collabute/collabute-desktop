import type { HomeChatSyncMessage } from "@shared/types";

type HomeSessionSyncFn = (
  sessionId: string,
  messages: HomeChatSyncMessage[]
) => Promise<void>;

interface PendingHomeSessionSync {
  latestMessages: HomeChatSyncMessage[] | null;
  runner: Promise<void> | null;
}

export interface CoalescedHomeSessionSync {
  sync: (sessionId: string, messages: HomeChatSyncMessage[]) => Promise<void>;
}

/**
 * Serializes writes per home session and coalesces queued snapshots to the
 * newest one. A slow older write can therefore never finish after a newer
 * write and overwrite it on the server.
 */
export function createCoalescedHomeSessionSync(
  syncFn: HomeSessionSyncFn
): CoalescedHomeSessionSync {
  const sessions = new Map<string, PendingHomeSessionSync>();

  const sync = (
    sessionId: string,
    messages: HomeChatSyncMessage[]
  ): Promise<void> => {
    const state = sessions.get(sessionId) ?? {
      latestMessages: null,
      runner: null,
    };
    state.latestMessages = messages;
    sessions.set(sessionId, state);

    if (!state.runner) {
      state.runner = (async () => {
        try {
          let lastError: unknown;

          while (state.latestMessages) {
            const latestMessages = state.latestMessages;
            state.latestMessages = null;

            try {
              await syncFn(sessionId, latestMessages);
              lastError = undefined;
            } catch (error) {
              lastError = error;
              if (!state.latestMessages) {
                throw error;
              }
            }
          }

          if (lastError) {
            throw lastError;
          }
        } finally {
          state.runner = null;
          if (!state.latestMessages) {
            sessions.delete(sessionId);
          }
        }
      })();
    }

    return state.runner;
  };

  return { sync };
}
