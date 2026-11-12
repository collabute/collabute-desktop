import type { DictationHistoryEntry } from "../../shared/dictation-history";
import type { DictationReplacement } from "../../shared/dictation-dictionary";
import { parseFlowInsights, type FlowResult } from "../../shared/flow-insights";
import {
  parseVoiceProfile,
  parseVoiceProfileCaches,
  resolveVoiceProfile,
  storeVoiceProfileCache,
  type FlowError,
  type VoiceProfile,
  type VoiceProfileState,
} from "../../shared/flow-voice-profile";
import { IPC_CHANNELS } from "../../shared/types";
import { createFetchWithAuthRetry, type ApiFetch } from "../lib/fetch-with-auth-retry";
import type { AuthService } from "../services/auth";
import { buildVoiceProfileRequest } from "../services/dictation/voice-profile-request";
import type { StorageService } from "../services/storage";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";

const CACHE_KEY = "flow_voice_profile";
/** The gateway gives the model 20 s. */
const PROFILE_TIMEOUT_MS = 30_000;
const INSIGHTS_TIMEOUT_MS = 15_000;

interface FlowVoiceProfileDeps {
  registry: Pick<IpcHandlerRegistry, "registerHandler">;
  auth: AuthService;
  storage: Pick<StorageService, "getSecure" | "setSecure" | "getUser">;
  /** Pooled fetch (Electron's net.fetch); auth and the 401 retry are added here. */
  fetch: ApiFetch;
  baseUrl: () => string;
  isOffline: () => boolean;
  loadHistory: () => readonly DictationHistoryEntry[];
  loadDictionary: () => readonly DictationReplacement[];
  totalWords: () => number;
}

const isSignedOut = (error: unknown) => error instanceof Error && error.message === "Not authenticated";

/** Flow "Your Voice" on the Dictation page: cached here, refreshed at each word threshold. */
export function registerFlowVoiceProfileHandlers(deps: FlowVoiceProfileDeps): void {
  const withTimeout = (ms: number) =>
    createFetchWithAuthRetry(deps.auth, (input, init) => deps.fetch(input, { ...init, signal: AbortSignal.timeout(ms) }));
  const profileFetch = withTimeout(PROFILE_TIMEOUT_MS);
  const insightsFetch = withTimeout(INSIGHTS_TIMEOUT_MS);
  const headers = { Accept: "application/json", "Content-Type": "application/json" };

  /** Speed and categories come from the gateway's insights; without them the profile still works. */
  const insights = async () => {
    try {
      const response = await insightsFetch(`${deps.baseUrl()}/api/flow/insights`, { headers });
      return response.ok ? parseFlowInsights(await response.json()) : null;
    } catch {
      return null;
    }
  };

  const fetchProfile = async (totalWords: number): Promise<FlowResult<VoiceProfile>> => {
    if (deps.isOffline()) return { ok: false, error: "offline" };
    try {
      const stats = await insights();
      const body = buildVoiceProfileRequest({
        history: deps.loadHistory(),
        dictionary: deps.loadDictionary(),
        totalWords,
        wordsPerMinute: stats?.wpm ?? null,
        categories: stats?.categories ?? [],
      });
      const response = await profileFetch(`${deps.baseUrl()}/api/ai/voice-profile`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      if (response.status === 401) return { ok: false, error: "signed_out" };
      // Status only: the body can describe what was sent.
      if (!response.ok) console.warn(`[Flow] voice profile failed status=${response.status}`);
      const profile = response.ok ? parseVoiceProfile(await response.json()) : null;
      return profile ? { ok: true, data: profile } : { ok: false, error: "failed" };
    } catch (error) {
      if (isSignedOut(error)) return { ok: false, error: "signed_out" };
      console.warn(`[Flow] voice profile failed: ${error instanceof Error ? error.name : typeof error}`);
      return { ok: false, error: "failed" };
    }
  };

  const readCaches = () => {
    const raw = deps.storage.getSecure(CACHE_KEY);
    if (!raw) return [];
    try {
      return parseVoiceProfileCaches(JSON.parse(raw));
    } catch {
      return [];
    }
  };

  /** Per account, this session only: when the last fetch failed, so page opens don't retry it every time. */
  const failures = new Map<string, { at: number; error: FlowError }>();

  // The page can open twice while a fetch runs; both get the same answer.
  let pending: Promise<VoiceProfileState> | null = null;
  const load = (manual: boolean) => {
    pending ??= (async () => {
      const totalWords = deps.totalWords();
      const userId = deps.storage.getUser()?.id ?? null;
      const caches = readCaches();
      return resolveVoiceProfile({
        totalWords,
        userId,
        cache: caches.find((entry) => entry.userId === userId) ?? null,
        lastFailure: userId ? failures.get(userId) : null,
        manual,
        fetch: async () => {
          const result = await fetchProfile(totalWords);
          if (userId && !result.ok && result.error === "failed") {
            failures.set(userId, { at: Date.now(), error: result.error });
          } else if (userId && result.ok) {
            failures.delete(userId);
          }
          return result;
        },
        save: (cache) => {
          try {
            deps.storage.setSecure(CACHE_KEY, JSON.stringify(storeVoiceProfileCache(caches, cache)));
          } catch {
            console.warn("[Flow] voice profile couldn't be cached");
          }
        },
      });
    })().finally(() => {
      pending = null;
    });
    return pending;
  };

  deps.registry.registerHandler(IPC_CHANNELS.FLOW_GET_VOICE_PROFILE, (_, retry: unknown) => load(retry === true));
}
