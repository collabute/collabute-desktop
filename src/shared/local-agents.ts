/**
 * "Agents on this Mac" in Settings: the coding agents Flow can hand work to
 * (Codex, Claude, Grok Build), the folders they work in, and how much they
 * may do without asking. Shared by main (LocalAgentsService) and Settings.
 */

export type LocalAgentKind = "codex" | "claude" | "grok";

export const LOCAL_AGENT_KINDS: readonly LocalAgentKind[] = [
  "claude",
  "codex",
  "grok",
];

/** Agent SDK branding: "Claude", never "Claude Code". */
export const LOCAL_AGENT_NAMES: Record<LocalAgentKind, string> = {
  codex: "Codex",
  claude: "Claude",
  grok: "Grok",
};

/** Where to get each CLI when it isn't installed. */
export const LOCAL_AGENT_INSTALL_URLS: Record<LocalAgentKind, string> = {
  codex: "https://developers.openai.com/codex/cli",
  claude: "https://docs.claude.com/en/docs/claude-code/setup",
  grok: "https://docs.x.ai/build/overview",
};

/**
 * "sends" (default): agents work without asking; only a press that sends,
 * posts, pays, books or deletes for the user still waits for their OK.
 * Someone talking to Flow can't answer a question for every command.
 * "commands": edits inside the project go ahead; commands, pushes and PRs
 * ask. "edits": edits and commands ask. Plain reads never ask.
 */
export type LocalAgentsAutonomy = "sends" | "commands" | "edits";

export interface LocalAgentsSettings {
  /** Agents the user turned off aren't offered to Flow. */
  disabled: LocalAgentKind[];
  preferred: LocalAgentKind | "auto";
  autonomy: LocalAgentsAutonomy;
  /** Also look for projects in Documents and Desktop (macOS asks once). */
  searchProtected: boolean;
}

export const DEFAULT_LOCAL_AGENTS_SETTINGS: LocalAgentsSettings = {
  disabled: [],
  preferred: "auto",
  autonomy: "sends",
  searchProtected: false,
};

export interface LocalAgentRow {
  id: LocalAgentKind;
  installed: boolean;
  version?: string;
  /** null when we couldn't tell. */
  signedIn: boolean | null;
  account?: string;
  enabled: boolean;
  error?: string;
}

export interface LocalAgentProjectRow {
  name: string;
  path: string;
  repo: string | null;
  source: "added" | "found";
}

export interface LocalAgentsState {
  agents: LocalAgentRow[];
  projects: LocalAgentProjectRow[];
  settings: LocalAgentsSettings;
  /** Runs going right now. */
  running: number;
  /** Documents and Desktop are already searched for projects. */
  searchesDocuments: boolean;
}

/** Fills in anything missing or malformed from a stored or IPC value. */
export function normalizeLocalAgentsSettings(
  value: unknown
): LocalAgentsSettings {
  const raw =
    value && typeof value === "object"
      ? (value as Partial<LocalAgentsSettings>)
      : {};
  const isKind = (id: unknown): id is LocalAgentKind =>
    LOCAL_AGENT_KINDS.includes(id as LocalAgentKind);
  return {
    disabled: Array.isArray(raw.disabled)
      ? [...new Set(raw.disabled.filter(isKind))]
      : [],
    preferred:
      raw.preferred === "auto" || isKind(raw.preferred)
        ? raw.preferred
        : "auto",
    autonomy:
      raw.autonomy === "edits" || raw.autonomy === "commands"
        ? raw.autonomy
        : "sends",
    searchProtected: raw.searchProtected === true,
  };
}
