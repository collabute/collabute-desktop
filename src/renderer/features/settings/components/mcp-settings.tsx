import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckListIcon,
  CheckmarkCircle01Icon,
  Copy01Icon,
  Link01Icon,
} from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { Badge } from "@renderer/components/ui/badge";
import { Button } from "@renderer/components/ui/button";
import { toast } from "@renderer/lib/toast";

const MCP_URL = "https://api.collabute.ai/api/mcp";

type AgentId =
  | "claude"
  | "codex"
  | "hermes"
  | "cursor"
  | "opencode"
  | "openclaw"
  | "amp";

interface InstructionSnippet {
  id: string;
  label: string;
  code: string;
}

interface InstructionStep {
  id: string;
  text: string;
  bullets?: string[];
  snippets?: InstructionSnippet[];
}

interface AgentGuide {
  id: AgentId;
  name: string;
  logo: string;
  subtitle: string;
  description: string;
  steps: InstructionStep[];
}

const AGENT_GUIDES: AgentGuide[] = [
  {
    id: "codex",
    name: "Codex",
    logo: "/mcp-agents/codex.png",
    subtitle: "CLI",
    description: "Fastest setup from terminal with OAuth prompt.",
    steps: [
      {
        id: "add-server",
        text: "Add Collabute MCP server.",
        snippets: [
          {
            id: "codex-add",
            label: "Add server",
            code: "codex mcp add collabute --url https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: "Open Codex MCP management and approve OAuth in browser when prompted.",
      },
      {
        id: "verify",
        text: "Verify the MCP server is connected.",
        snippets: [
          {
            id: "codex-list",
            label: "Verify",
            code: "codex mcp list",
          },
        ],
      },
    ],
  },
  {
    id: "hermes",
    name: "Hermes Agent",
    logo: "/mcp-agents/hermes.png",
    subtitle: "Remote HTTP",
    description:
      "Connect Collabute as a standard Streamable HTTP MCP server with OAuth.",
    steps: [
      {
        id: "config",
        text: "Add Collabute to ~/.hermes/config.yaml.",
        snippets: [
          {
            id: "hermes-config",
            label: "Hermes config",
            code: `mcp_servers:
  collabute:
    url: https://api.collabute.ai/api/mcp
    auth: oauth`,
          },
        ],
      },
      {
        id: "oauth",
        text: "Reload MCP servers, then complete OAuth approval in the browser when Hermes prompts you.",
        snippets: [
          {
            id: "hermes-reload",
            label: "Inside Hermes",
            code: "/reload-mcp",
          },
        ],
      },
      {
        id: "verify",
        text: "Test tool discovery after approval.",
        snippets: [
          {
            id: "hermes-test",
            label: "Verify",
            code: "hermes mcp test collabute",
          },
        ],
      },
    ],
  },
  {
    id: "claude",
    name: "Claude Code",
    logo: "/mcp-agents/claude.svg",
    subtitle: "CLI",
    description: "Remote HTTP MCP setup with Claude command flow.",
    steps: [
      {
        id: "add-server",
        text: "Add Collabute MCP server.",
        snippets: [
          {
            id: "claude-add",
            label: "Add server",
            code: "claude mcp add --transport http collabute https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "open-mcp",
        text: "Start a Claude Code session and run the MCP menu command.",
        snippets: [
          {
            id: "claude-mcp",
            label: "Inside Claude session",
            code: "/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: "Complete OAuth approval in browser.",
      },
      {
        id: "verify",
        text: "Verify the MCP server is connected.",
        snippets: [
          {
            id: "claude-list",
            label: "Verify",
            code: "claude mcp list",
          },
        ],
      },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    logo: "/mcp-agents/cursor.png",
    subtitle: "Desktop app",
    description: "Configure a remote MCP server in Cursor settings.",
    steps: [
      {
        id: "settings",
        text: "Open Cursor MCP settings and add a remote server.",
        bullets: ["Name: collabute", "URL: https://api.collabute.ai/api/mcp"],
      },
      {
        id: "json-option",
        text: "Or use URL-based config.",
        snippets: [
          {
            id: "cursor-json",
            label: "Cursor config",
            code: `{
  "mcpServers": {
    "collabute": {
      "url": "https://api.collabute.ai/api/mcp"
    }
  }
}`,
          },
        ],
      },
      {
        id: "oauth",
        text: "Open a Cursor chat/tooling session and approve OAuth in browser.",
      },
    ],
  },
  {
    id: "opencode",
    name: "OpenCode",
    logo: "/mcp-agents/opencode.png",
    subtitle: "CLI",
    description: "Interactive setup flow with OAuth-first remote MCP.",
    steps: [
      {
        id: "add-server",
        text: "Start OpenCode MCP setup.",
        snippets: [
          {
            id: "opencode-add",
            label: "Start setup",
            code: "opencode mcp add",
          },
        ],
      },
      {
        id: "answers",
        text: "Use these values in the prompts.",
        bullets: [
          "Location: Current project (or preferred scope)",
          "Server name: collabute",
          "Server type: Remote / HTTP",
          "Server URL: https://api.collabute.ai/api/mcp",
          "OAuth authentication: Yes",
          "Pre-registered client ID: No (recommended)",
        ],
      },
      {
        id: "client-id",
        text: "If a client ID is required, use a stable local value.",
        snippets: [
          {
            id: "opencode-client-id",
            label: "Client ID",
            code: "opencode-collabute-local",
          },
        ],
      },
      {
        id: "verify",
        text: "Authenticate and verify connection.",
        snippets: [
          {
            id: "opencode-auth",
            label: "Auth (if needed)",
            code: "opencode mcp auth collabute",
          },
          {
            id: "opencode-list",
            label: "Verify",
            code: "opencode mcp list",
          },
        ],
      },
    ],
  },
  {
    id: "openclaw",
    name: "OpenClaw",
    logo: "/mcp-agents/openclaw.svg",
    subtitle: "CLI (mcporter)",
    description: "Configure Collabute MCP in OpenClaw with OAuth login flow.",
    steps: [
      {
        id: "add-server",
        text: "Add Collabute MCP as a remote HTTP server.",
        snippets: [
          {
            id: "openclaw-add",
            label: "Add server",
            code: "mcporter config add --transport http collabute https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: "Run MCP OAuth login for the server.",
        snippets: [
          {
            id: "openclaw-login",
            label: "OAuth login",
            code: "mcporter config login collabute",
          },
        ],
      },
      {
        id: "verify",
        text: "Verify server and tool discovery.",
        bullets: [
          "Do not set manual Authorization headers for Collabute MCP.",
          "If prompted by your client, keep transport as remote HTTP.",
        ],
        snippets: [
          {
            id: "openclaw-verify",
            label: "Verify",
            code: "mcporter list collabute --schema",
          },
        ],
      },
    ],
  },
  {
    id: "amp",
    name: "Amp",
    logo: "/mcp-agents/amp.svg",
    subtitle: "CLI",
    description: "Simple URL-based MCP setup with OAuth approval.",
    steps: [
      {
        id: "add-server",
        text: "Add Collabute MCP server.",
        snippets: [
          {
            id: "amp-add",
            label: "Add server",
            code: "amp mcp add collabute https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: "Complete OAuth approval in browser when prompted.",
      },
      {
        id: "verify",
        text: "Verify the MCP server is connected.",
        snippets: [
          {
            id: "amp-list",
            label: "Verify",
            code: "amp mcp list",
          },
        ],
      },
    ],
  },
];

async function copyText(value: string) {
  await window.collabute.clipboard.writeText(value);
}

function CommandSnippet({
  snippet,
  isCopied,
  onCopy,
}: {
  snippet: InstructionSnippet;
  isCopied: boolean;
  onCopy: (snippet: InstructionSnippet) => void;
}) {
  return (
    <div className="rounded-lg border border-border bg-background/80 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium">
          {snippet.label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => onCopy(snippet)}
          className="h-6 px-2 text-[11px]"
        >
          {isCopied ? (
            <HugeiconsIcon
              icon={CheckListIcon}
              className="h-3 w-3 text-success"
            />
          ) : (
            <HugeiconsIcon icon={Copy01Icon} className="h-3 w-3" />
          )}
          {isCopied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="p-3 text-xs text-foreground overflow-x-auto">
        <code>{snippet.code}</code>
      </pre>
    </div>
  );
}

export function McpSettings() {
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>("codex");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copiedTimeoutRef = useRef<number | null>(null);

  const selectedAgent =
    AGENT_GUIDES.find((agent) => agent.id === selectedAgentId) ??
    AGENT_GUIDES[0];

  const handleCopy = useCallback(async (snippet: InstructionSnippet) => {
    try {
      await copyText(snippet.code);
      setCopiedKey(snippet.id);
      toast.success("Command copied");
      if (copiedTimeoutRef.current) {
        window.clearTimeout(copiedTimeoutRef.current);
      }
      copiedTimeoutRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 1400);
    } catch (error) {
      console.error("[McpSettings] Failed to copy command:", error);
      toast.error("Failed to copy command");
    }
  }, []);

  const handleCopyMcpUrl = useCallback(async () => {
    try {
      await copyText(MCP_URL);
      setCopiedKey("mcp-url");
      toast.success("MCP URL copied");
      if (copiedTimeoutRef.current) {
        window.clearTimeout(copiedTimeoutRef.current);
      }
      copiedTimeoutRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 1400);
    } catch (error) {
      console.error("[McpSettings] Failed to copy MCP URL:", error);
      toast.error("Failed to copy MCP URL");
    }
  }, []);

  useEffect(() => {
    return () => {
      if (copiedTimeoutRef.current) {
        window.clearTimeout(copiedTimeoutRef.current);
      }
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-foreground">
            MCP Coding Agents
          </h2>
          <Badge className="bg-primary/15 text-primary border-0">
            OAuth-first
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground max-w-[70ch]">
          Pick your coding agent, connect the remote Streamable HTTP server,
          then approve Collabute OAuth. Static PAT headers are not supported.
        </p>
      </section>

      <section className="rounded-xl border border-border bg-card/40 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-md bg-primary/10 text-primary inline-flex items-center justify-center">
              <HugeiconsIcon icon={Link01Icon} className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">MCP URL</p>
              <p className="text-xs text-muted-foreground">
                Use this URL for every supported coding agent.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="h-7 px-2"
            onClick={handleCopyMcpUrl}
          >
            {copiedKey === "mcp-url" ? (
              <HugeiconsIcon
                icon={CheckListIcon}
                className="h-3 w-3 text-success"
              />
            ) : (
              <HugeiconsIcon icon={Copy01Icon} className="h-3 w-3" />
            )}
            {copiedKey === "mcp-url" ? "Copied" : "Copy"}
          </Button>
        </div>
        <div className="rounded-lg bg-background/80 border border-border px-3 py-2 font-mono text-xs text-foreground break-all">
          {MCP_URL}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-foreground">
            Choose your coding agent
          </h3>
          <span className="text-xs text-muted-foreground">Step 1 of 2</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {AGENT_GUIDES.map((agent) => {
            const selected = selectedAgentId === agent.id;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => setSelectedAgentId(agent.id)}
                className={cn(
                  "group rounded-xl border p-3 text-left transition-all",
                  selected
                    ? "border-primary bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/0.45)]"
                    : "border-border bg-card/40 hover:border-primary/40 hover:bg-card/70"
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg border border-border bg-background flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={agent.logo}
                      alt={`${agent.name} logo`}
                      className="w-7 h-7 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground truncate">
                        {agent.name}
                      </p>
                      {selected && (
                        <HugeiconsIcon
                          icon={CheckmarkCircle01Icon}
                          className="h-4 w-4 text-primary shrink-0"
                          weight="fill"
                        />
                      )}
                    </div>
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {agent.subtitle}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {agent.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-foreground">
            Setup instructions
          </h3>
          <span className="text-xs text-muted-foreground">Step 2 of 2</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={selectedAgent.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="rounded-xl border border-border bg-card/40 p-4"
          >
            <div className="flex items-center gap-2 mb-4">
              <img
                src={selectedAgent.logo}
                alt={`${selectedAgent.name} logo`}
                className="w-7 h-7 object-contain rounded-md"
              />
              <div>
                <p className="text-sm font-medium text-foreground">
                  {selectedAgent.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedAgent.subtitle}
                </p>
              </div>
            </div>

            <ol className="space-y-4">
              {selectedAgent.steps.map((step, index) => (
                <li key={step.id} className="space-y-2">
                  <div className="flex gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[11px] font-medium text-foreground shrink-0">
                      {index + 1}
                    </span>
                    <p className="text-sm text-foreground leading-relaxed">
                      {step.text}
                    </p>
                  </div>
                  {step.bullets && step.bullets.length > 0 && (
                    <div className="ml-7 space-y-1">
                      {step.bullets.map((bullet) => (
                        <p
                          key={bullet}
                          className="text-xs text-muted-foreground"
                        >
                          • {bullet}
                        </p>
                      ))}
                    </div>
                  )}
                  {step.snippets && step.snippets.length > 0 && (
                    <div className="ml-7 space-y-2">
                      {step.snippets.map((snippet) => (
                        <CommandSnippet
                          key={snippet.id}
                          snippet={snippet}
                          isCopied={copiedKey === snippet.id}
                          onCopy={handleCopy}
                        />
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </motion.div>
        </AnimatePresence>
      </section>

      <section className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
        <p className="text-xs text-muted-foreground leading-relaxed">
          After setup, ask your agent to run a basic read action (for example
          meeting discovery) to confirm tenant-scoped access.
        </p>
      </section>
    </div>
  );
}
