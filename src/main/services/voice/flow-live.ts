import { app, net } from "electron";
import {
  FLOW_LIVE_DEFAULT_MODEL,
  type FlowLiveToken,
} from "../../../shared/flow-live";

const GATEWAY = "https://ai-gateway.vercel.sh";

/**
 * Flow Live is a local experiment: on only in a dev build started with
 * COLLABUTE_FLOW_LIVE=1 and an AI Gateway key in the environment
 * (scripts/dev-develop.sh sets both by default). The key stays in main; the
 * voice window gets a short-lived token per session.
 */
export function flowLiveEnabled(): boolean {
  return (
    !app.isPackaged &&
    process.env.COLLABUTE_FLOW_LIVE === "1" &&
    Boolean(process.env.AI_GATEWAY_API_KEY)
  );
}

export function flowLiveModel(): string {
  return process.env.COLLABUTE_FLOW_LIVE_MODEL || FLOW_LIVE_DEFAULT_MODEL;
}

/** The model's own default voice unless one is named. */
export function flowLiveVoice(): string {
  return process.env.COLLABUTE_FLOW_LIVE_VOICE ?? "";
}

/** A single-use client secret for one realtime WebSocket. */
export async function mintFlowLiveToken(): Promise<FlowLiveToken> {
  const apiKey = process.env.AI_GATEWAY_API_KEY;
  if (!apiKey) throw new Error("Flow Live has no AI Gateway key");
  const model = flowLiveModel();
  const response = await net.fetch(`${GATEWAY}/v1/realtime/client-secrets`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "ai-gateway-protocol-version": "0.0.1",
      "ai-gateway-auth-method": "api-key",
    },
    body: JSON.stringify({ model, expiresIn: 120 }),
  });
  if (!response.ok) {
    throw new Error(`Flow Live token failed (${response.status})`);
  }
  const body = (await response.json()) as { token?: unknown };
  if (typeof body.token !== "string") throw new Error("Flow Live token missing");
  const url = new URL("wss://ai-gateway.vercel.sh/v4/ai/realtime-model");
  url.searchParams.set("ai-model-id", model);
  return { token: body.token, url: url.toString(), model };
}
