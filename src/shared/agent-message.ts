import { getProtocolScheme } from "./deep-link";
import { tShared } from "./i18n/runtime";
import type { InboxNotification } from "./types";

/**
 * Messages an agent sends the user (Flow, or the user's own Claude Code or
 * Codex through Collabute's MCP). They arrive as inbox items with
 * `type: "AGENT_MESSAGE"`. Agent output is untrusted, so the metadata and the
 * action URL are checked here before anything renders or opens them.
 */

export type AgentMessagePriority = "normal" | "high";

export interface AgentMessageMetadata {
  agent: { id: string; label: string } | null;
  priority: AgentMessagePriority;
}

/** Longest agent label we show; the gateway caps titles at 120. */
const MAX_AGENT_LABEL_LENGTH = 80;
const MAX_ACTION_URL_LENGTH = 2048;

export function isAgentMessage(
  notification: Pick<InboxNotification, "type">
): boolean {
  return notification.type === "AGENT_MESSAGE";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Bidi controls (LRM, RLM, ALM, embeddings, overrides, isolates). An agent could
 * use them to make its label read as someone else's, so they are dropped.
 */
const BIDI_CONTROLS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

function cleanLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(BIDI_CONTROLS, "")
    .trim();
  if (!label) return null;
  return label.length > MAX_AGENT_LABEL_LENGTH
    ? `${label.slice(0, MAX_AGENT_LABEL_LENGTH - 1).trimEnd()}…`
    : label;
}

/** Reads `metadata.agent` and `metadata.priority`; never throws. */
export function parseAgentMessageMetadata(
  metadata: unknown
): AgentMessageMetadata {
  if (!isRecord(metadata)) return { agent: null, priority: "normal" };

  const rawAgent = metadata.agent;
  let agent: AgentMessageMetadata["agent"] = null;
  if (isRecord(rawAgent)) {
    const label = cleanLabel(rawAgent.label);
    if (label) {
      agent = {
        id: typeof rawAgent.id === "string" ? rawAgent.id : "",
        label,
      };
    }
  }

  return {
    agent,
    priority: metadata.priority === "high" ? "high" : "normal",
  };
}

/** Who sent it: the agent's label, else "Flow" for Flow, else "An agent". */
export function getAgentMessageSenderLabel(
  notification: Pick<InboxNotification, "metadata" | "sourceId">
): string {
  const { agent } = parseAgentMessageMetadata(notification.metadata);
  if (agent) return agent.label;
  if (notification.sourceId === "flow") return "Flow";
  return tShared("An agent");
}

export function isHighPriorityAgentMessage(
  notification: Pick<InboxNotification, "type" | "metadata">
): boolean {
  return (
    isAgentMessage(notification) &&
    parseAgentMessageMetadata(notification.metadata).priority === "high"
  );
}

export type AgentMessageAction =
  /** A path inside the app, like `/meetings/abc`. */
  | { kind: "app"; path: string }
  /** A `collabute://` link for the desktop deep-link handler. */
  | { kind: "deep-link"; url: string }
  /** An `https://` page for the system browser. */
  | { kind: "external"; url: string };

function deepLinkProtocols(): Set<string> {
  return new Set(["collabute:", `${getProtocolScheme()}:`]);
}

/**
 * Sorts an agent's `actionUrl` into something we may open. App paths,
 * `collabute://` links and `https://` pages pass; anything else (http,
 * javascript, file, data, protocol-relative, malformed) returns null.
 */
export function resolveAgentMessageAction(
  actionUrl: unknown
): AgentMessageAction | null {
  if (typeof actionUrl !== "string") return null;
  if (!actionUrl || actionUrl.length > MAX_ACTION_URL_LENGTH) return null;
  // Whitespace, control characters and backslashes have no place in a link
  // and are how scheme and host checks get bypassed.
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f\\]/.test(actionUrl)) return null;

  if (actionUrl.startsWith("/")) {
    // `//host` is a protocol-relative URL, not an app path.
    if (actionUrl.startsWith("//")) return null;
    return { kind: "app", path: actionUrl };
  }

  let parsed: URL;
  try {
    parsed = new URL(actionUrl);
  } catch {
    return null;
  }

  if (parsed.protocol === "https:") {
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    return { kind: "external", url: parsed.href };
  }
  if (deepLinkProtocols().has(parsed.protocol)) {
    if (parsed.username || parsed.password) return null;
    return { kind: "deep-link", url: actionUrl };
  }
  return null;
}

/**
 * Deep-link routes an agent may open. Most `collabute://` routes finish a
 * sign-in, an OAuth connection, a pairing or a claim, and an agent must never
 * be able to start one of those, so only plain navigation is listed here.
 */
const AGENT_DEEP_LINK_ROUTES = new Set(["open"]);

/**
 * The deep link to hand to the desktop handler for an agent's `collabute://`
 * link, with the query and hash dropped, or null when the route is not one
 * an agent may open.
 */
export function toAgentSafeDeepLink(url: string): string | null {
  const action = resolveAgentMessageAction(url);
  if (action?.kind !== "deep-link") return null;
  const parsed = new URL(action.url);
  const route = [
    parsed.host.replace(/^\/+|\/+$/g, ""),
    parsed.pathname.replace(/^\/+|\/+$/g, ""),
  ]
    .filter(Boolean)
    .join("/");
  if (!AGENT_DEEP_LINK_ROUTES.has(route)) return null;
  return `${parsed.protocol}//${route}`;
}
