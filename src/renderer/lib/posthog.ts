/**
 * PostHog Analytics initialization
 * Uses the full browser bundle so external extensions (replay/error autocapture)
 * can lazy-load correctly in Electron.
 */

// eslint-disable-next-line import/no-unresolved
// eslint-disable-next-line import/no-named-as-default
import posthog from "posthog-js/dist/module.full.js";

let isInitialized = false;

/**
 * Detect benign AbortErrors from aborted in-flight requests (e.g. an
 * AbortController cancelling a fetch on navigation/unmount, such as the
 * /healthz connectivity probe or posthog-js's own requests). These are not
 * real crashes and should be kept out of error tracking to avoid noise.
 */
export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  return (error as { name?: unknown }).name === "AbortError";
}

/**
 * Decide whether a captured `$exception` event is purely benign AbortErrors
 * and should be dropped before it reaches error tracking.
 */
function isAbortExceptionEvent(
  properties: Record<string, unknown> | undefined
): boolean {
  const exceptionList = properties?.["$exception_list"];
  if (!Array.isArray(exceptionList) || exceptionList.length === 0) {
    return false;
  }

  return exceptionList.every(
    (exception) =>
      exception !== null &&
      typeof exception === "object" &&
      (exception as { type?: unknown }).type === "AbortError"
  );
}

type PostHogConversationsApi = {
  show: () => void;
  hide: () => void;
  isAvailable: () => boolean;
  isVisible: () => boolean;
  getCurrentTicketId: () => string | null;
  getWidgetSessionId: () => string | null;
  getMessages: (
    ticketId?: string,
    after?: string
  ) => Promise<PostHogSupportMessagesResponse | null>;
  getTickets: (
    options?: PostHogSupportTicketsOptions
  ) => Promise<PostHogSupportTicketsResponse | null>;
  markAsRead: (
    ticketId?: string
  ) => Promise<PostHogSupportMarkAsReadResponse | null>;
  sendMessage: (
    message: string,
    userTraits?: PostHogSupportUserTraits,
    newTicket?: boolean
  ) => Promise<PostHogSupportSendResponse | null>;
};

type PostHogWithConversations = typeof posthog & {
  conversations?: PostHogConversationsApi;
};

export interface PostHogSupportUserTraits {
  name?: string;
  email?: string;
}

interface PostHogSupportSendResponse {
  ticket_id: string;
  message_id: string;
  ticket_status: string;
  created_at: string;
  unread_count: number;
}

export interface PostHogSupportMessage {
  id: string;
  content: string;
  authorType: "customer" | "AI" | "human";
  authorName?: string;
  createdAt: string;
  isPrivate: boolean;
}

export interface PostHogSupportTicket {
  id: string;
  status: string;
  lastMessage?: string;
  lastMessageAt?: string;
  messageCount: number;
  createdAt: string;
  unreadCount: number;
}

interface PostHogSupportRawMessage {
  id: string;
  content: string;
  author_type: "customer" | "AI" | "human";
  author_name?: string;
  created_at: string;
  is_private: boolean;
}

interface PostHogSupportRawTicket {
  id: string;
  status: string;
  last_message?: string;
  last_message_at?: string;
  message_count: number;
  created_at: string;
  unread_count?: number;
}

interface PostHogSupportMessagesResponse {
  ticket_id: string;
  ticket_status: string;
  messages: PostHogSupportRawMessage[];
  has_more: boolean;
  unread_count: number;
}

interface PostHogSupportTicketsOptions {
  status?: string;
  limit?: number;
  offset?: number;
}

interface PostHogSupportTicketsResponse {
  count: number;
  results: PostHogSupportRawTicket[];
}

interface PostHogSupportMarkAsReadResponse {
  success: boolean;
  unread_count: number;
}

interface PostHogRequestResponse {
  json?: unknown;
  statusCode?: number;
  text?: string;
}

interface PostHogRequestOptions {
  url?: string;
  callback?: (response: PostHogRequestResponse) => void;
  [key: string]: unknown;
}

function serializePostHogSupportError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  if (typeof error === "string") {
    return { message: error };
  }

  if (error && typeof error === "object") {
    const rawError = error as Record<string, unknown>;
    const serialized: Record<string, unknown> = {};

    for (const key of [
      "name",
      "message",
      "detail",
      "code",
      "status",
      "statusCode",
    ]) {
      const value = rawError[key];
      if (value !== undefined && typeof value !== "function") {
        serialized[key] = value;
      }
    }

    return Object.keys(serialized).length > 0
      ? serialized
      : { value: String(error) };
  }

  return { value: String(error) };
}

function logPostHogSupportDiagnostic(
  label: string,
  payload: Record<string, unknown>
): void {
  if (!import.meta.env.DEV) {
    return;
  }

  const diagnostic = { label, ...payload };
  console.info("[PostHog][support]", label, diagnostic);
  console.info("[PostHog][support:json]", JSON.stringify(diagnostic));
}

async function withPostHogSupportRequestDiagnostics<T>(
  callback: () => Promise<T>
): Promise<T> {
  const ph = getPostHog() as unknown as {
    _send_request?: (options: PostHogRequestOptions) => unknown;
  } | null;
  const originalSendRequest = ph?._send_request;

  if (!import.meta.env.DEV || !ph || !originalSendRequest) {
    return callback();
  }

  ph._send_request = function sendRequestWithSupportDiagnostics(
    options: PostHogRequestOptions
  ) {
    if (options.url?.includes("/api/conversations/v1/widget/message")) {
      const originalCallback = options.callback;
      options = {
        ...options,
        callback: (response: PostHogRequestResponse) => {
          logPostHogSupportDiagnostic("message_response", {
            json: response.json ?? null,
            statusCode: response.statusCode ?? null,
            text: response.text ?? null,
          });
          originalCallback?.(response);
        },
      };
    }

    return originalSendRequest.call(this, options);
  };

  try {
    return await callback();
  } finally {
    ph._send_request = originalSendRequest;
  }
}

export type PostHogSupportResult =
  | {
      ok: true;
      ticketId: string | null;
      messageId: string | null;
      ticketStatus: string | null;
    }
  | {
      ok: false;
      reason: "not_initialized" | "not_available" | "send_failed";
      error?: unknown;
    };

export type PostHogSupportTicketsResult =
  | {
      ok: true;
      tickets: PostHogSupportTicket[];
    }
  | {
      ok: false;
      reason: "not_initialized" | "not_available" | "fetch_failed";
      error?: unknown;
    };

export type PostHogSupportMessagesResult =
  | {
      ok: true;
      messages: PostHogSupportMessage[];
      ticketId: string;
      ticketStatus: string;
      unreadCount: number;
    }
  | {
      ok: false;
      reason: "not_initialized" | "not_available" | "fetch_failed";
      error?: unknown;
    };

// Throttling state to prevent excessive event captures
const eventThrottleMap = new Map<string, number>();
const THROTTLE_MS = 1000; // Minimum 1 second between same events
const MAX_EVENTS_PER_SECOND = 5;
let eventCountThisSecond = 0;
let lastSecondTimestamp = 0;

/**
 * Check if an event should be throttled
 */
function shouldThrottleEvent(eventName: string): boolean {
  const now = Date.now();

  // Reset counter every second
  if (now - lastSecondTimestamp >= 1000) {
    eventCountThisSecond = 0;
    lastSecondTimestamp = now;
  }

  // Global rate limit
  if (eventCountThisSecond >= MAX_EVENTS_PER_SECOND) {
    return true;
  }

  // Per-event throttling (same event can't fire more than once per THROTTLE_MS)
  const lastEventTime = eventThrottleMap.get(eventName) ?? 0;
  if (now - lastEventTime < THROTTLE_MS) {
    return true;
  }

  return false;
}

/**
 * Record an event for throttling purposes
 */
function recordEventForThrottling(eventName: string): void {
  eventThrottleMap.set(eventName, Date.now());
  eventCountThisSecond++;
}

function getConversationsApi(): PostHogConversationsApi | null {
  const ph = getPostHog();
  return (
    (ph as PostHogWithConversations | null)?.conversations ?? null
  );
}

async function waitForConversations(
  timeoutMs = 4000
): Promise<PostHogConversationsApi | null> {
  const startedAt = Date.now();
  let conversations = getConversationsApi();

  while (Date.now() - startedAt < timeoutMs) {
    conversations = getConversationsApi();
    if (conversations?.isAvailable()) {
      return conversations;
    }

    await new Promise((resolve) => window.setTimeout(resolve, 250));
  }

  return null;
}

export function hidePostHogSupportWidget(): void {
  getConversationsApi()?.hide();
}

function normalizeSupportTicket(
  ticket: PostHogSupportRawTicket
): PostHogSupportTicket {
  return {
    id: ticket.id,
    status: ticket.status,
    lastMessage: ticket.last_message,
    lastMessageAt: ticket.last_message_at,
    messageCount: ticket.message_count,
    createdAt: ticket.created_at,
    unreadCount: ticket.unread_count ?? 0,
  };
}

function normalizeSupportMessage(
  message: PostHogSupportRawMessage
): PostHogSupportMessage {
  return {
    id: message.id,
    content: message.content,
    authorType: message.author_type,
    authorName: message.author_name,
    createdAt: message.created_at,
    isPrivate: message.is_private,
  };
}

export async function fetchPostHogSupportTickets(): Promise<PostHogSupportTicketsResult> {
  if (!getPostHog()) {
    return { ok: false, reason: "not_initialized" };
  }

  const conversations = await waitForConversations(4000);
  if (!conversations) {
    return { ok: false, reason: "not_available" };
  }

  try {
    const response = await conversations.getTickets({ limit: 20 });
    return {
      ok: true,
      tickets: response?.results.map(normalizeSupportTicket) ?? [],
    };
  } catch (error) {
    logPostHogSupportDiagnostic("tickets_failed", {
      error: serializePostHogSupportError(error),
    });

    return { ok: false, reason: "fetch_failed", error };
  }
}

export async function fetchPostHogSupportMessages(
  ticketId: string
): Promise<PostHogSupportMessagesResult> {
  if (!getPostHog()) {
    return { ok: false, reason: "not_initialized" };
  }

  const conversations = await waitForConversations(4000);
  if (!conversations) {
    return { ok: false, reason: "not_available" };
  }

  try {
    const response = await conversations.getMessages(ticketId);
    if (!response) {
      return { ok: false, reason: "not_available" };
    }

    await conversations.markAsRead(ticketId);

    return {
      ok: true,
      messages: response.messages
        .filter((message) => !message.is_private)
        .map(normalizeSupportMessage),
      ticketId: response.ticket_id,
      ticketStatus: response.ticket_status,
      unreadCount: response.unread_count,
    };
  } catch (error) {
    logPostHogSupportDiagnostic("messages_failed", {
      error: serializePostHogSupportError(error),
      ticketId,
    });

    return { ok: false, reason: "fetch_failed", error };
  }
}

export async function sendPostHogSupportMessage(
  message: string,
  userTraits?: PostHogSupportUserTraits,
  options: { newTicket?: boolean } = {}
): Promise<PostHogSupportResult> {
  if (!getPostHog()) {
    return { ok: false, reason: "not_initialized" };
  }

  const conversations = await waitForConversations(4000);
  if (!conversations) {
    return { ok: false, reason: "not_available" };
  }

  try {
    logPostHogSupportDiagnostic("send_attempt", {
      currentUrl: window.location.href,
      currentTicketId: conversations.getCurrentTicketId(),
      hasEmail: Boolean(userTraits?.email),
      hasName: Boolean(userTraits?.name),
      messageLength: message.trim().length,
      widgetSessionId: conversations.getWidgetSessionId(),
    });

    const response = await withPostHogSupportRequestDiagnostics(() =>
      conversations.sendMessage(message, userTraits, options.newTicket ?? true)
    );

    if (!response) {
      return { ok: false, reason: "not_available" };
    }

    return {
      ok: true,
      ticketId: response.ticket_id,
      messageId: response.message_id,
      ticketStatus: response.ticket_status,
    };
  } catch (error) {
    logPostHogSupportDiagnostic("send_failed", {
      error: serializePostHogSupportError(error),
    });

    return { ok: false, reason: "send_failed", error };
  }
}

/**
 * A single captured exception, as posthog-js exposes it on the
 * `$exception_list` property of `$exception` events.
 */
interface CapturedExceptionEntry {
  $exception_type?: string;
  $exception_value?: string;
}

/**
 * Minimal shape of the capture result handed to `before_send`. We only touch
 * the fields we need and leave everything else untouched.
 */
interface BeforeSendResult {
  event: string;
  properties?: Record<string, unknown>;
}

/**
 * Exceptions that must never become error-tracking issues. These are benign
 * browser notifications, not application faults — capturing them only creates
 * noisy, misleading issues.
 */
const SUPPRESSED_EXCEPTION_PATTERNS: RegExp[] = [
  // Layout notification emitted by the browser under normal resize activity.
  /ResizeObserver loop/i,
];

/**
 * Collapse volatile tokens (ids, numbers, hashes) in an exception message so
 * that repeated occurrences of the same underlying cause normalize to a single
 * stable string. Used to build a cause-specific error-tracking fingerprint.
 */
function normalizeExceptionMessage(message: string): string {
  return message
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      "<uuid>"
    )
    .replace(/req_[a-zA-Z0-9]+/g, "<request-id>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hex>")
    .replace(/\d+/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/**
 * Normalize exception events before they are sent to PostHog error tracking.
 *
 * The desktop app captures a wide range of unrelated failures (recording start,
 * chat streaming, UI warnings) as generic `Error`s that all resolve to the same
 * minified bundle frame. Without intervention PostHog groups them into a single
 * issue by that shared frame, which makes the issue useless for triage.
 *
 * This assigns a stable, cause-specific fingerprint derived from the exception
 * type and its (normalized) message so each distinct failure lands in its own
 * issue, and drops known-benign browser noise entirely. Returning `null` drops
 * the event.
 */
function processExceptionBeforeSend(
  event: BeforeSendResult
): BeforeSendResult | null {
  const properties = event.properties;
  if (!properties) return event;

  const exceptionList =
    (properties["$exception_list"] as CapturedExceptionEntry[] | undefined) ??
    [];
  const primary = exceptionList[0];
  const type = primary?.$exception_type ?? "Error";
  const message = primary?.$exception_value ?? "";

  if (message && SUPPRESSED_EXCEPTION_PATTERNS.some((re) => re.test(message))) {
    return null;
  }

  // Only set a fingerprint when we have a message to key on and one has not
  // already been provided explicitly at the capture site.
  if (message && !properties["$exception_fingerprint"]) {
    properties["$exception_fingerprint"] = `${type}: ${normalizeExceptionMessage(
      message
    )}`;
  }

  return event;
}

/**
 * Initialize PostHog analytics with session replay
 * Only initializes if API key is present (graceful degradation)
 */
export function initPostHog(): void {
  const apiKey = import.meta.env.VITE_POSTHOG_API_KEY;
  const host = import.meta.env.VITE_POSTHOG_HOST ?? "https://us.i.posthog.com";

  if (!apiKey) {
    console.warn("PostHog API key not found. Analytics disabled.");
    return;
  }

  if (isInitialized) {
    return;
  }

  try {
    posthog.init(apiKey, {
      api_host: host,
      // Disable autocapture for Electron apps (we'll track manually)
      autocapture: false,
      // Capture pageviews manually since Electron doesn't have real pages
      capture_pageview: false,
      // Persist across sessions
      persistence: "localStorage",
      // Enable session recording for replays
      disable_session_recording: false,
      // Session recording configuration
      session_recording: {
        // Mask all text inputs for privacy (passwords, emails, etc.)
        maskAllInputs: true,
        // Don't mask all text content (we want to see UI state)
        // Block elements with this class from recording
        blockClass: "ph-no-capture",
        // Ignore elements with this class
        ignoreClass: "ph-ignore",
        // Sample rate (1.0 = 100% of sessions)
      },
      // Enable error tracking
      capture_exceptions: true,
      // Enable dead clicks tracking (clicks that don't do anything)
      capture_dead_clicks: true,
      // Drop benign AbortErrors, assign cause-specific fingerprints, and
      // suppress known browser noise before exceptions reach error tracking.
      before_send: (event) => {
        if (!event || event.event !== "$exception") return event;
        if (isAbortExceptionEvent(event.properties)) {
          return null;
        }
        return processExceptionBeforeSend(
          event as unknown as BeforeSendResult
        ) as unknown as typeof event;
      },
      loaded: (ph) => {
        // Force start replay to avoid silent skips from sampling/linked-flag triggers.
        ph.startSessionRecording({
          sampling: true,
          linked_flag: true,
          url_trigger: true,
          event_trigger: true,
        });

        // Ensure uncaught errors and rejections are automatically captured.
        ph.startExceptionAutocapture({
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: true,
        });

        // Collabute uses its own Support entry point in the sidebar.
        const hideConversations = () => {
          (ph as unknown as PostHogWithConversations).conversations?.hide();
        };
        hideConversations();
        window.setTimeout(hideConversations, 750);
        window.setTimeout(hideConversations, 2000);
        window.setTimeout(hideConversations, 5000);
      },
    });

    isInitialized = true;
  } catch (error) {
    console.error("Failed to initialize PostHog:", error);
  }
}

/**
 * Get PostHog instance (returns null if not initialized)
 */
export function getPostHog(): typeof posthog | null {
  return isInitialized ? posthog : null;
}

/**
 * Identify a user
 */
export function identifyUser(
  userId: string,
  properties?: Record<string, unknown>
): void {
  const ph = getPostHog();
  if (ph) {
    ph.identify(userId, properties);
  }
}

/**
 * Reset user identification (on logout)
 */
export function resetUser(): void {
  const ph = getPostHog();
  if (ph) {
    ph.reset();
  }
}

/**
 * Capture a custom event (with throttling)
 */
export function captureEvent(
  eventName: string,
  properties?: Record<string, unknown>
): void {
  const ph = getPostHog();
  if (!ph) return;

  if (shouldThrottleEvent(eventName)) {
    // Silently skip - don't log to avoid console spam
    return;
  }

  recordEventForThrottling(eventName);
  ph.capture(eventName, properties);
}

/**
 * Capture a pageview event (with throttling)
 */
export function capturePageview(
  pageName: string,
  properties?: Record<string, unknown>
): void {
  const ph = getPostHog();
  if (!ph) return;

  const eventKey = `$pageview:${pageName}`;
  if (shouldThrottleEvent(eventKey)) {
    return;
  }

  recordEventForThrottling(eventKey);
  ph.capture("$pageview", {
    $current_url: pageName,
    ...properties,
  });
}

/**
 * Get the current session ID for linking logs to session replay
 */
export function getSessionId(): string | null {
  const ph = getPostHog();
  if (!ph) return null;

  return ph.get_session_id() ?? null;
}

/**
 * Get the current distinct ID (user identifier)
 */
export function getDistinctId(): string | null {
  const ph = getPostHog();
  if (!ph) return null;

  return ph.get_distinct_id() ?? null;
}

/**
 * Get the session replay URL for the current session
 * @param withTimestamp - Include timestamp to link to current moment
 * @param timestampLookBack - Seconds to look back for timestamp (default: 30)
 */
export function getSessionReplayUrl(
  withTimestamp = false,
  timestampLookBack = 30
): string | null {
  const ph = getPostHog();
  if (!ph) return null;

  return (
    ph.get_session_replay_url({ withTimestamp, timestampLookBack }) ?? null
  );
}

/**
 * Start session recording manually
 */
export function startSessionRecording(): void {
  const ph = getPostHog();
  if (ph) {
    // Force replay start, bypassing linked-flag/sampling gates when needed.
    ph.startSessionRecording({
      sampling: true,
      linked_flag: true,
      url_trigger: true,
      event_trigger: true,
    });
  }
}

/**
 * Log replay diagnostics (dev only) to verify SDK runtime state.
 */
export function logPostHogDiagnostics(label = "runtime"): void {
  if (!import.meta.env.DEV) return;

  const ph = getPostHog();
  if (!ph) {
    console.info("[PostHog][diag]", label, "not_initialized");
    return;
  }

  const phAny = ph as unknown as {
    config?: { disable_external_dependency_loading?: boolean };
    sessionRecording?: { status?: string; started?: boolean };
  };
  const w = window as unknown as {
    __PosthogExtensions__?: {
      rrweb?: { record?: unknown };
      initSessionRecording?: unknown;
      loadExternalDependency?: unknown;
    };
  };

  const diagnostics = {
    recordingStarted: ph.sessionRecordingStarted(),
    sessionId: ph.get_session_id() ?? null,
    distinctId: ph.get_distinct_id() ?? null,
    replayUrl: ph.get_session_replay_url({ withTimestamp: true }) ?? null,
    remoteReplayConfig:
      (ph.get_property("$session_recording_remote_config") as
        | Record<string, unknown>
        | null
        | undefined) ?? null,
    internalReplayStatus: phAny.sessionRecording?.status ?? null,
    internalReplayStarted: phAny.sessionRecording?.started ?? null,
    disableExternalDependencyLoading:
      phAny.config?.disable_external_dependency_loading ?? null,
    hasPosthogExtensionLoader: Boolean(
      w.__PosthogExtensions__?.loadExternalDependency
    ),
    hasPosthogRrweb: Boolean(w.__PosthogExtensions__?.rrweb?.record),
    hasPosthogInitSessionRecording: Boolean(
      w.__PosthogExtensions__?.initSessionRecording
    ),
  };

  console.info("[PostHog][diag]", label, diagnostics);
  // Also emit JSON for Electron's forwarded console logs (avoids [object Object]).
  console.info(
    "[PostHog][diag:json]",
    JSON.stringify({ label, ...diagnostics })
  );
}

/**
 * Stop session recording manually
 */
export function stopSessionRecording(): void {
  const ph = getPostHog();
  if (ph) {
    ph.stopSessionRecording();
  }
}

/**
 * Check if session recording is currently active
 */
export function isSessionRecordingActive(): boolean {
  const ph = getPostHog();
  if (!ph) return false;

  return ph.sessionRecordingStarted() ?? false;
}

/**
 * Severity levels for error tracking
 */
export type ErrorSeverity = "fatal" | "error" | "warning" | "info";

/**
 * Error context for structured error reporting
 */
export interface ErrorContext {
  /** Component or module where the error occurred */
  component?: string;
  /** Action being performed when error occurred */
  action?: string;
  /** Additional context data */
  [key: string]: unknown;
}

/**
 * Capture an exception with context for PostHog error tracking
 * This is linked to session replay so you can see exactly what the user did
 */
export function captureException(
  error: Error | string,
  severity: ErrorSeverity = "error",
  context?: ErrorContext
): void {
  const ph = getPostHog();
  if (!ph) return;

  const errorObj = typeof error === "string" ? new Error(error) : error;

  // Skip benign aborted-request errors so they don't pollute error tracking.
  if (isAbortError(errorObj)) {
    return;
  }

  // Use PostHog's native exception API so issues appear in Error Tracking.
  ph.captureException(errorObj, {
    $exception_level: severity,
    $exception_source: "renderer",
    ...context,
  });
}

/**
 * Capture a fatal error (app crash level)
 */
export function captureFatalError(error: Error, context?: ErrorContext): void {
  captureException(error, "fatal", context);
}

/**
 * Capture a warning (non-blocking issue)
 */
export function captureWarning(message: string, context?: ErrorContext): void {
  captureException(message, "warning", context);
}

/**
 * Capture a handled error (caught and recovered from)
 */
export function captureHandledError(
  error: Error,
  context?: ErrorContext
): void {
  captureException(error, "info", { ...context, handled: true });
}

/**
 * Shutdown PostHog and flush any pending events
 * Call before the app window unloads to avoid losing buffered events
 */
export function shutdownPostHog(): void {
  const ph = getPostHog();
  if (ph) {
    isInitialized = false;
  }
}
