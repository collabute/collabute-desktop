// Built-in browser the chat agent can drive.
// Contract: docs/superpowers/specs/2026-10-12-browser-agent-design.md ("Phase 1 contract").

export type BrowserToolName =
  | "browserListTabs"
  | "browserOpen"
  | "browserSnapshot"
  | "browserRead"
  | "browserFill"
  | "browserClick"
  | "browserScroll"
  | "browserWaitFor"
  | "browserWaitForUser";

export interface ClientToolCall {
  callId: string;
  toolCallId: string;
  name: BrowserToolName;
  arguments: Record<string, unknown>;
  timeoutMs: number;
}

export type ClientToolErrorCode =
  | "NO_TAB"
  | "NAVIGATION_FAILED"
  | "REF_NOT_FOUND"
  | "SUBMIT_REQUIRES_USER"
  | "SENSITIVE_FIELD"
  | "ORIGIN_NOT_ALLOWED"
  | "STOPPED_BY_USER"
  | "TIMEOUT"
  | "BROWSER_DISABLED"
  | "INTERNAL";

export type ClientToolResult =
  | { callId: string; ok: true; result: unknown }
  | { callId: string; ok: false; error: { code: ClientToolErrorCode; message: string } };

export interface BrowserClientCapability {
  version: 1;
  activeTab?: { tabId: string; url: string; title: string } | null;
  paneOpen: boolean;
}

export interface ClientCapabilities {
  browser?: BrowserClientCapability;
}

export interface BrowserTabState {
  tabId: string;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface BrowserState {
  tabs: BrowserTabState[];
  activeTabId: string | null;
  // action is a short status line, e.g. "Reading page", "Filling 12 fields".
  agent: {
    active: boolean;
    tabId: string | null;
    action: string | null;
    // Set while the agent waits for the user to do a step only they can do
    // (sign in, solve a captcha). The pane shows `message` with a Done button.
    waitingForUser?: { reason: UserStepReason; message: string } | null;
  };
}

export type UserStepReason = "sign_in" | "captcha" | "verification" | "other";

export interface BrowserWaitForUserResult {
  tabId: string;
  status: "done" | "cancelled" | "timeout";
  url: string;
  title: string;
}

export interface BrowserViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type FillFieldKind = "text" | "textarea" | "select" | "radio" | "checkbox" | "other";

export interface FillReviewField {
  ref: string;
  label: string;
  kind: FillFieldKind;
  proposed: string;
  current: string;
  maxLength?: number;
  wordLimit?: number;
  required?: boolean;
  options?: string[];
  source?: string;
}

export interface FillReviewRequest {
  reviewId: string;
  tabId: string;
  url: string;
  fields: FillReviewField[];
  refused: { ref: string; label: string; reason: string }[];
}

export interface FillReviewResponse {
  reviewId: string;
  decision: "approve" | "decline";
  fields: { ref: string; value: string; action: "fill" | "skip" | "ask" }[];
}

export interface BrowserFillResult {
  tabId: string;
  status: "filled" | "declined";
  filled: { ref: string; label: string; value: string }[];
  edited: { ref: string; label: string; proposed: string; final: string }[];
  skipped: { ref: string; label: string }[];
  askUser: { ref: string; label: string }[];
  refused: { ref: string; label: string; reason: string }[];
  // The page's Next/Continue button after a fill, for multi-page forms.
  nextButton?: { ref: string; label: string };
}

export interface BrowserAPI {
  getState: () => Promise<BrowserState>;
  onState: (cb: (state: BrowserState) => void) => () => void;
  // Fired when an agent call arrives while the pane is closed.
  onRevealRequest: (cb: () => void) => () => void;
  // Window-relative bounds of the page area; null hides the native view.
  setBounds: (bounds: BrowserViewBounds | null) => Promise<void>;
  navigate: (url: string, tabId?: string) => Promise<void>;
  newTab: (url?: string) => Promise<string>;
  closeTab: (tabId: string) => Promise<void>;
  activateTab: (tabId: string) => Promise<void>;
  back: (tabId?: string) => Promise<void>;
  forward: (tabId?: string) => Promise<void>;
  reload: (tabId?: string) => Promise<void>;
  stopAgent: () => Promise<void>;
  // The user finished the step the agent is waiting on (browserWaitForUser).
  finishUserStep: () => Promise<void>;
  onFillReview: (cb: (request: FillReviewRequest) => void) => () => void;
  respondFillReview: (response: FillReviewResponse) => Promise<void>;
  // Reviews still waiting for an answer (for a pane that mounts late).
  getPendingFillReviews: () => Promise<FillReviewRequest[]>;
  // A review was answered, stopped, timed out, or its chat stream ended.
  onFillReviewEnded: (cb: (reviewId: string) => void) => () => void;
}
