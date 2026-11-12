import type {
  BehaviorEventCategory,
  BehaviorEventInput,
  BehaviorRecordResponse,
} from "@shared/types";
import type { BaseEventProperties } from "./types";

const MAX_BATCH_SIZE = 25;
const MAX_QUEUE_SIZE = 200;
const FLUSH_INTERVAL_MS = 5_000;
const MAX_RETRY_INTERVAL_MS = 30_000;
const MAX_METADATA_KEYS = 24;
const MAX_STRING_LENGTH = 120;

const SKIPPED_EVENT_PATTERNS = [
  /^auth_/i,
  /^session_/i,
  /^permission_/i,
  /^performance_/i,
  /^api_/i,
  /^error_/i,
  /_failed/i,
  /_crashed/i,
];

const SENSITIVE_KEY_PATTERNS = [
  /authorization/i,
  /access[_-]?token/i,
  /refresh[_-]?token/i,
  /secret/i,
  /password/i,
  /cookie/i,
  /email/i,
  /message/i,
  /prompt/i,
  /query/i,
  /transcript/i,
  /content/i,
  /description/i,
  /body/i,
  /(^|[_-])text($|[_-])/i,
  /text$/i,
  /note/i,
  /question/i,
  /answer/i,
  /summary/i,
  /comment/i,
  /stack/i,
  /url$/i,
  /^\$current_url$/i,
  /name$/i,
  /title$/i,
  /id$/i,
];

const AI_SUGGESTION_PATTERNS = [
  /suggestion/i,
  /recommendation/i,
  /^ticket_/i,
  /^ai_response_(applied|rated)/i,
  /^ai_suggested_/i,
];

const DISMISSAL_PATTERNS = [
  /dismiss/i,
  /reject/i,
  /skip/i,
  /snooze/i,
  /abandon/i,
  /cancel/i,
  /closed?_/i,
  /_closed?$/i,
  /cleared/i,
  /deleted/i,
];

const CORRECTION_PATTERNS = [
  /modif/i,
  /edited?/i,
  /correct/i,
  /regenerat/i,
  /transform/i,
  /changed/i,
  /updated/i,
  /rated_thumbsdown/i,
];

const CONFIRMATION_PATTERNS = [
  /accept/i,
  /approv/i,
  /confirm/i,
  /applied/i,
  /created/i,
  /sent/i,
  /submitted/i,
  /shared/i,
  /completed/i,
  /rated_thumbsup/i,
];

const NAVIGATION_PATTERNS = [
  /viewed/i,
  /opened/i,
  /tab_switched/i,
  /navigate/i,
  /^\$pageview$/i,
];

const FEATURE_USAGE_PATTERNS = [
  /clicked/i,
  /selected/i,
  /started/i,
  /stopped/i,
  /paused/i,
  /resumed/i,
  /copied/i,
  /searched/i,
  /entered/i,
  /asked/i,
  /sent/i,
  /uploaded/i,
  /generated/i,
  /refreshed/i,
  /expanded/i,
  /collapsed/i,
  /sync/i,
];

const TARGET_ID_KEYS: Array<{ key: string; targetType: string }> = [
  { key: "suggestionId", targetType: "suggestion" },
  { key: "taskId", targetType: "task" },
  { key: "ticketId", targetType: "task" },
  { key: "meetingId", targetType: "meeting" },
  { key: "notificationId", targetType: "notification" },
  { key: "folderId", targetType: "folder" },
  { key: "feedbackId", targetType: "feedback" },
  { key: "recommendationId", targetType: "recommendation" },
];

let queue: BehaviorEventInput[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let isFlushing = false;
let consecutiveFlushFailures = 0;

export function trackBehaviorFromAnalyticsEvent(
  eventName: string,
  properties?: BaseEventProperties
): void {
  const behaviorEvent = mapAnalyticsEventToBehaviorEvent(eventName, properties);
  if (!behaviorEvent) {
    return;
  }

  enqueueBehaviorEvent(behaviorEvent);
}

export function mapAnalyticsEventToBehaviorEvent(
  eventName: string,
  properties: BaseEventProperties = {}
): BehaviorEventInput | null {
  const normalizedName = eventName.trim();
  if (!normalizedName || shouldSkipEvent(normalizedName)) {
    return null;
  }

  const category = inferBehaviorCategory(normalizedName);
  if (!category) {
    return null;
  }

  const target = inferTarget(properties);
  const metadata = sanitizeBehaviorEventMetadata(properties);

  return {
    eventType: normalizeEventType(normalizedName, properties),
    category,
    source: "desktop",
    surface: inferSurface(normalizedName, properties),
    targetType: target.targetType,
    targetId: target.targetId,
    sessionId: normalizeOptionalString(properties.sessionId),
    occurredAt: normalizeTimestamp(properties.timestamp),
    metadata,
  };
}

export function sanitizeBehaviorEventMetadata(
  properties: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!properties) {
    return undefined;
  }

  const metadata: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(properties).slice(
    0,
    MAX_METADATA_KEYS
  )) {
    if (SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key))) {
      continue;
    }

    const cleanValue = sanitizeMetadataValue(value);
    if (cleanValue !== undefined) {
      metadata[key] = cleanValue;
    }
  }

  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

/**
 * Private test builds (COLLABUTE_NO_ANALYTICS=1 in build-with-env.sh) send
 * no usage events to the gateway. Unset everywhere else.
 */
function isUsageRecordingOff(): boolean {
  return import.meta.env.VITE_COLLABUTE_NO_ANALYTICS === "1";
}

export function enqueueBehaviorEvent(event: BehaviorEventInput): void {
  if (isUsageRecordingOff() || !getBehaviorApi()) {
    return;
  }

  queue.push(event);
  if (queue.length > MAX_QUEUE_SIZE) {
    queue = queue.slice(queue.length - MAX_QUEUE_SIZE);
  }

  if (queue.length >= MAX_BATCH_SIZE) {
    void flushBehaviorEvents();
    return;
  }

  scheduleFlush();
}

export async function flushBehaviorEvents(): Promise<void> {
  const behaviorApi = getBehaviorApi();
  if (!behaviorApi || isFlushing || queue.length === 0) {
    return;
  }

  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  isFlushing = true;
  const batch = queue.splice(0, MAX_BATCH_SIZE);

  try {
    const result = await behaviorApi.recordEvents(batch);
    if (result.recorded === 0 && batch.length > 0) {
      requeueBehaviorBatch(batch);
      consecutiveFlushFailures += 1;
      if (import.meta.env.DEV && result.error) {
        console.warn(
          "[Behavior] Failed to flush behavior events",
          result.error
        );
      }
      scheduleFlush(getRetryDelayMs());
      return;
    }

    consecutiveFlushFailures = 0;
  } catch (error) {
    requeueBehaviorBatch(batch);
    consecutiveFlushFailures += 1;
    if (import.meta.env.DEV) {
      console.warn("[Behavior] Failed to flush behavior events", error);
    }
    scheduleFlush(getRetryDelayMs());
    return;
  } finally {
    isFlushing = false;
    if (queue.length > 0) {
      scheduleFlush();
    }
  }
}

function getBehaviorApi(): {
  recordEvents: (
    events: BehaviorEventInput[]
  ) => Promise<BehaviorRecordResponse>;
} | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.collabute?.behavior ?? null;
}

function scheduleFlush(delayMs = FLUSH_INTERVAL_MS): void {
  if (flushTimer || typeof window === "undefined") {
    return;
  }

  flushTimer = setTimeout(() => {
    void flushBehaviorEvents();
  }, delayMs);
}

function requeueBehaviorBatch(batch: BehaviorEventInput[]): void {
  if (batch.length === 0) {
    return;
  }

  const queuedCapacity = Math.max(0, MAX_QUEUE_SIZE - batch.length);
  queue = [...batch, ...queue.slice(-queuedCapacity)];
}

function getRetryDelayMs(): number {
  return Math.min(
    MAX_RETRY_INTERVAL_MS,
    FLUSH_INTERVAL_MS * 2 ** Math.max(0, consecutiveFlushFailures - 1)
  );
}

export function getBehaviorEventQueueLengthForTests(): number {
  return queue.length;
}

export function resetBehaviorEventQueueForTests(): void {
  queue = [];
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  isFlushing = false;
  consecutiveFlushFailures = 0;
}

function inferBehaviorCategory(
  eventName: string
): BehaviorEventCategory | null {
  const isAiSuggestionEvent = AI_SUGGESTION_PATTERNS.some((pattern) =>
    pattern.test(eventName)
  );

  if (
    isAiSuggestionEvent &&
    CONFIRMATION_PATTERNS.some((pattern) => pattern.test(eventName))
  ) {
    return "ai_suggestion_confirmation";
  }

  if (
    isAiSuggestionEvent &&
    CORRECTION_PATTERNS.some((pattern) => pattern.test(eventName))
  ) {
    return "ai_suggestion_correction";
  }

  if (DISMISSAL_PATTERNS.some((pattern) => pattern.test(eventName))) {
    return "dismissal";
  }

  if (NAVIGATION_PATTERNS.some((pattern) => pattern.test(eventName))) {
    return "navigation";
  }

  if (FEATURE_USAGE_PATTERNS.some((pattern) => pattern.test(eventName))) {
    return "feature_usage";
  }

  return null;
}

function inferSurface(
  eventName: string,
  properties: BaseEventProperties
): string | undefined {
  const explicitSurface =
    normalizeOptionalString(properties.contextType) ??
    normalizeOptionalString(properties.feature);
  if (explicitSurface) {
    return normalizeSurface(explicitSurface);
  }

  const pageName = normalizeOptionalString(properties.$current_url as string);
  if (pageName) {
    return normalizeSurface(pageName);
  }

  const normalized = eventName.toLowerCase();
  if (normalized.includes("meeting") || normalized.includes("recording")) {
    return "meetings";
  }
  if (
    normalized.includes("task") ||
    normalized.includes("ticket") ||
    normalized.includes("linear") ||
    normalized.includes("jira")
  ) {
    return "tasks";
  }
  if (normalized.includes("chat") || normalized.includes("ai_")) {
    return "chat";
  }
  if (normalized.includes("search")) {
    return "search";
  }
  if (normalized.includes("settings") || normalized.includes("integration")) {
    return "settings";
  }
  if (
    normalized.includes("inbox") ||
    normalized.includes("notification") ||
    normalized.includes("slack")
  ) {
    return "inbox";
  }
  if (normalized.includes("billing")) {
    return "billing";
  }
  if (normalized.includes("onboarding")) {
    return "onboarding";
  }
  if (normalized.includes("dashboard")) {
    return "dashboard";
  }

  return "app";
}

function inferTarget(properties: BaseEventProperties): {
  targetType?: string;
  targetId?: string;
} {
  const explicitTargetType = normalizeOptionalString(
    properties.targetType as string | undefined
  );
  const explicitTargetId = normalizeOptionalString(
    properties.targetId as string | undefined
  );
  if (explicitTargetId) {
    return {
      targetType: explicitTargetType,
      targetId: explicitTargetId,
    };
  }

  for (const candidate of TARGET_ID_KEYS) {
    const targetId = normalizeOptionalString(
      properties[candidate.key] as string | undefined
    );
    if (targetId) {
      return {
        targetType: explicitTargetType ?? candidate.targetType,
        targetId,
      };
    }
  }

  return explicitTargetType ? { targetType: explicitTargetType } : {};
}

function normalizeEventType(
  eventName: string,
  properties: BaseEventProperties
): string {
  if (eventName === "$pageview") {
    const surface = inferSurface(eventName, properties);
    return surface ? `page.viewed.${surface}` : "page.viewed";
  }

  return eventName
    .replace(/([a-z0-9])([A-Z])/g, "$1.$2")
    .replace(/[^a-zA-Z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.+/g, ".")
    .toLowerCase();
}

function normalizeSurface(value: string): string {
  const normalized = value
    .replace(/^\/+/, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();

  return normalized || "app";
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeTimestamp(value: unknown): string {
  const parsed =
    typeof value === "number"
      ? new Date(value)
      : typeof value === "string"
        ? new Date(value)
        : new Date();

  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
}

function shouldSkipEvent(eventName: string): boolean {
  return SKIPPED_EVENT_PATTERNS.some((pattern) => pattern.test(eventName));
}

function sanitizeMetadataValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || looksSensitiveString(trimmed)) {
      return undefined;
    }

    return trimmed.length > MAX_STRING_LENGTH
      ? `${trimmed.slice(0, MAX_STRING_LENGTH)}...`
      : trimmed;
  }

  if (Array.isArray(value)) {
    const items = value
      .slice(0, 8)
      .map((item) => sanitizeMetadataValue(item))
      .filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }

  return undefined;
}

function looksSensitiveString(value: string): boolean {
  return (
    value.includes("@") ||
    /^https?:\/\//i.test(value) ||
    /^collabute:\/\//i.test(value)
  );
}
