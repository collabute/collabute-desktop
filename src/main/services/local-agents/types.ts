import type { MacToolName } from "../mac-control/catalogue";
import type {
  MacCallOptions,
  MacControlResponse,
} from "../mac-control/executor";

/**
 * Agent CLIs on the user's Mac that Flow can hand work to (Codex, Claude,
 * Grok Build). Each runs on the user's own plan and login.
 */

export type LocalAgentId = "codex" | "claude" | "grok";

export const LOCAL_AGENT_LABELS: Record<LocalAgentId, string> = {
  codex: "Codex",
  // Agent SDK branding rules: "Claude" or "Claude Agent", never "Claude Code".
  claude: "Claude",
  grok: "Grok",
};

export type LocalAgentStatus = {
  id: LocalAgentId;
  installed: boolean;
  path?: string;
  version?: string;
  /** null when we couldn't tell. */
  signedIn: boolean | null;
  /** Account label for Settings, e.g. "ChatGPT Plus" or an email. */
  account?: string;
  error?: string;
};

export type ApprovalKind =
  | "command"
  | "edit"
  | "tool"
  | "network"
  | "send"
  | "other";

export type ApprovalRequest = {
  id: string;
  kind: ApprovalKind;
  /** One line for the notch: "Run `bun test upload.spec.ts`". */
  title: string;
  detail?: string;
  /** Whether "allow for the rest of this run" makes sense for this request. */
  canAllowForRun: boolean;
  /** The shell line, for a command: Flow lets plain reads through. */
  command?: string;
  /** Files an edit touches: Flow can let edits inside the project through. */
  paths?: string[];
};

export type ApprovalDecision = "allow" | "allow_for_run" | "deny";

export type StepKind =
  | "command"
  | "edit"
  | "read"
  | "search"
  | "tool"
  | "think"
  | "other";
export type StepStatus = "started" | "completed" | "failed";

export type RunEvent =
  | {
      type: "started";
      sessionId?: string;
      model?: string;
      /** How the CLI authenticated, when it says. */ auth?: string;
    }
  | { type: "message"; text: string }
  | {
      type: "step";
      id: string;
      kind: StepKind;
      title: string;
      status: StepStatus;
      detail?: string;
    }
  | { type: "approval"; request: ApprovalRequest }
  | { type: "approval_resolved"; id: string; decision: ApprovalDecision }
  | {
      type: "usage";
      inputTokens?: number;
      outputTokens?: number;
      costUsd?: number;
    }
  /** Something degraded but the run goes on, e.g. Flow's tools didn't connect. */
  | { type: "warning"; text: string }
  | { type: "done"; result: RunResult };

export type RunStatus = "completed" | "interrupted" | "failed";

export type RunResult = {
  status: RunStatus;
  /** The agent's last message, for Flow to read out. */
  summary?: string;
  error?: string;
  sessionId?: string;
};

/** Flow in Chrome's browser tools, as the meeting-service names them. */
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

export type BrowserCallRequest = {
  runId: string;
  name: BrowserToolName;
  arguments: Record<string, unknown>;
  /** Only Flow sets this, after the user OK'd a Send/Submit click. */
  confirm?: {
    tabId: string;
    ref: string;
    label: string;
    /** The paused result's pauseId, so the OK releases only that pause. */
    pauseId?: string;
  };
};

export type BrowserCallResponse =
  | {
      ok: true;
      result: Record<string, unknown>;
      image?: { data: string; mediaType: string };
    }
  | { ok: false; error: { code: string; message: string } };

/** The user's Chrome through Flow (POST /api/chat/browser-call). */
export type FlowBrowser = {
  call(
    request: BrowserCallRequest,
    signal?: AbortSignal
  ): Promise<BrowserCallResponse>;
};

/**
 * The user's Mac, as Flow's mac_* tools drive it (services/mac-control):
 * read windows, screenshots, clicks, keys, menus, AppleScript. A call that
 * would send, pay or delete answers NEEDS_APPROVAL until it's sent again
 * with `approved`.
 */
export type FlowMacApps = {
  call(
    tool: MacToolName,
    args: Record<string, unknown>,
    options?: MacCallOptions
  ): Promise<MacControlResponse>;
};

/** Host callbacks Flow's tools (notch, voice, browser, Mac apps) are backed by. */
export type FlowToolsHost = {
  notify(text: string): void;
  askUser(question: string, options: string[]): Promise<string>;
  /** Present when the user's Chrome can be reached through Flow. */
  browser?: FlowBrowser;
  /** Present in computer mode: the user's Mac. */
  mac?: FlowMacApps;
};

export type RunOptions = {
  /** Set by LocalAgentsService; adapters make one up when it's missing. */
  runId?: string;
  task: string;
  /** Absolute project folder the agent works in. */
  cwd: string;
  /** A session from an earlier run to continue, with everything it knew. */
  resume?: string;
  /** Extra instructions for the agent, e.g. how to talk to the user. */
  instructions?: string;
  tools: FlowToolsHost;
  approve(
    request: ApprovalRequest,
    signal: AbortSignal
  ): Promise<ApprovalDecision>;
  /** Stop the run if it goes longer than this. */
  timeoutMs?: number;
  /**
   * The user lets runs go ahead without asking: the CLI's own sandbox and
   * prompts are off. Flow's tools still hold a send or payment for their OK.
   */
  unattended?: boolean;
};

export interface LocalRun {
  readonly agent: LocalAgentId;
  readonly events: AsyncIterable<RunEvent>;
  readonly done: Promise<RunResult>;
  /** Add instructions to the running turn ("also add a test"). */
  steer(text: string): Promise<void>;
  interrupt(): Promise<void>;
}

export interface LocalAgent {
  readonly id: LocalAgentId;
  detect(): Promise<LocalAgentStatus>;
  start(options: RunOptions): Promise<LocalRun>;
}
