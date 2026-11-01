import { app, net } from "electron";
import { randomUUID } from "node:crypto";
import {
  flowLiveConfig,
  type FlowLiveConfig,
  type FlowLiveTokenResult,
  type RealtimeVoiceUsageResult,
} from "../../../shared/flow-live";
import {
  fetchFlowLiveToken as fetchToken,
  reportRealtimeVoiceUsage,
} from "./realtime-voice-client";
import type { VoiceAgentAuth } from "./voice-agent-client";

/**
 * Flow Live is on in packaged builds unless COLLABUTE_FLOW_LIVE=0; dev builds
 * opt in with COLLABUTE_FLOW_LIVE=1. See flowLiveConfig.
 */
export function currentFlowLiveConfig(): FlowLiveConfig {
  return flowLiveConfig({ isPackaged: app.isPackaged, env: process.env });
}

// Chromium's stack keeps the connection to the API warm between calls.
const fetchWithNet = (url: string, init: RequestInit) => net.fetch(url, init);

/**
 * A single-use token for one realtime session. Comes from the gateway, which
 * meters it against the user's Obvee minutes; only a dev build started with
 * COLLABUTE_FLOW_LIVE_TOKEN=local mints it with a local AI Gateway key.
 */
export function fetchFlowLiveToken(
  auth: VoiceAgentAuth
): Promise<FlowLiveTokenResult> {
  return fetchToken({
    config: currentFlowLiveConfig(),
    auth,
    fetch: fetchWithNet,
    env: process.env,
    sessionId: randomUUID(),
  });
}

/** Seconds of the open session, against the user's Obvee minutes. */
export function reportFlowLiveUsage(
  auth: VoiceAgentAuth,
  sessionId: string,
  seconds: number
): Promise<RealtimeVoiceUsageResult> {
  return reportRealtimeVoiceUsage({
    auth,
    fetch: fetchWithNet,
    sessionId,
    seconds,
  });
}
