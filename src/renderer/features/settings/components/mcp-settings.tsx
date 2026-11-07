import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { createNumberFormat, getIntlLocale, t } from "@renderer/lib/i18n";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import {
  useApiKeys,
  useMcpConnections,
  useRevokeApiKey,
  useRevokeMcpConnection,
} from "../hooks/use-agent-access-queries";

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
  steps: InstructionStep[];
}

const AGENT_GUIDES: AgentGuide[] = [
  {
    id: "codex",
    name: "Codex",
    logo: "/mcp-agents/codex.png",
    steps: [
      {
        id: "add-server",
        text: t("Add Collabute MCP server."),
        snippets: [
          {
            id: "codex-add",
            label: t("Add server"),
            code: "codex mcp add collabute --url https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: t(
          "Open Codex MCP management and approve OAuth in browser when prompted."
        ),
      },
      {
        id: "verify",
        text: t("Verify the MCP server is connected."),
        snippets: [
          {
            id: "codex-list",
            label: t("Verify"),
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
    steps: [
      {
        id: "config",
        text: t("Add Collabute to {path}.", { path: "~/.hermes/config.yaml" }),
        snippets: [
          {
            id: "hermes-config",
            label: t("Hermes config"),
            code: `mcp_servers:
  collabute:
    url: https://api.collabute.ai/api/mcp
    auth: oauth`,
          },
        ],
      },
      {
        id: "oauth",
        text: t(
          "Reload MCP servers, then complete OAuth approval in the browser when Hermes prompts you."
        ),
        snippets: [
          {
            id: "hermes-reload",
            label: t("Inside Hermes"),
            code: "/reload-mcp",
          },
        ],
      },
      {
        id: "verify",
        text: t("Test tool discovery after approval."),
        snippets: [
          {
            id: "hermes-test",
            label: t("Verify"),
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
    steps: [
      {
        id: "add-server",
        text: t("Add Collabute MCP server."),
        snippets: [
          {
            id: "claude-add",
            label: t("Add server"),
            code: "claude mcp add --transport http collabute https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "open-mcp",
        text: t("Start a Claude Code session and run the MCP menu command."),
        snippets: [
          {
            id: "claude-mcp",
            label: t("Inside Claude session"),
            code: "/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: t("Complete OAuth approval in browser."),
      },
      {
        id: "verify",
        text: t("Verify the MCP server is connected."),
        snippets: [
          {
            id: "claude-list",
            label: t("Verify"),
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
    steps: [
      {
        id: "settings",
        text: t("Open Cursor MCP settings and add a remote server."),
        bullets: [
          t("Name: {value}", { value: "collabute" }),
          t("URL: {value}", { value: MCP_URL }),
        ],
      },
      {
        id: "json-option",
        text: t("Or use URL-based config."),
        snippets: [
          {
            id: "cursor-json",
            label: t("Cursor config"),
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
        text: t(
          "Open a Cursor chat/tooling session and approve OAuth in browser."
        ),
      },
    ],
  },
  {
    id: "opencode",
    name: "OpenCode",
    logo: "/mcp-agents/opencode.png",
    steps: [
      {
        id: "add-server",
        text: t("Start OpenCode MCP setup."),
        snippets: [
          {
            id: "opencode-add",
            label: t("Start setup"),
            code: "opencode mcp add",
          },
        ],
      },
      {
        id: "answers",
        text: t("Use these values in the prompts."),
        bullets: [
          t("Location: {value} (or your preferred scope)", {
            value: "Current project",
          }),
          t("Server name: {value}", { value: "collabute" }),
          t("Server type: {value}", { value: "Remote / HTTP" }),
          t("Server URL: {value}", { value: MCP_URL }),
          t("OAuth authentication: {value}", { value: "Yes" }),
          t("Pre-registered client ID: {value} (recommended)", { value: "No" }),
        ],
      },
      {
        id: "client-id",
        text: t("If a client ID is required, use a stable local value."),
        snippets: [
          {
            id: "opencode-client-id",
            label: t("Client ID"),
            code: "opencode-collabute-local",
          },
        ],
      },
      {
        id: "verify",
        text: t("Authenticate and verify connection."),
        snippets: [
          {
            id: "opencode-auth",
            label: t("Auth (if needed)"),
            code: "opencode mcp auth collabute",
          },
          {
            id: "opencode-list",
            label: t("Verify"),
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
    steps: [
      {
        id: "add-server",
        text: t("Add Collabute MCP as a remote HTTP server."),
        snippets: [
          {
            id: "openclaw-add",
            label: t("Add server"),
            code: "mcporter config add --transport http collabute https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: t("Run MCP OAuth login for the server."),
        snippets: [
          {
            id: "openclaw-login",
            label: t("OAuth login"),
            code: "mcporter config login collabute",
          },
        ],
      },
      {
        id: "verify",
        text: t("Verify server and tool discovery."),
        bullets: [
          t("Do not set manual Authorization headers for Collabute MCP."),
          t("If prompted by your client, keep transport as remote HTTP."),
        ],
        snippets: [
          {
            id: "openclaw-verify",
            label: t("Verify"),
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
    steps: [
      {
        id: "add-server",
        text: t("Add Collabute MCP server."),
        snippets: [
          {
            id: "amp-add",
            label: t("Add server"),
            code: "amp mcp add collabute https://api.collabute.ai/api/mcp",
          },
        ],
      },
      {
        id: "oauth",
        text: t("Complete OAuth approval in browser when prompted."),
      },
      {
        id: "verify",
        text: t("Verify the MCP server is connected."),
        snippets: [
          {
            id: "amp-list",
            label: t("Verify"),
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
  copyError,
  onCopy,
}: {
  snippet: InstructionSnippet;
  isCopied: boolean;
  copyError?: string;
  onCopy: (snippet: InstructionSnippet) => void;
}) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-border bg-foreground/[0.03]">
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
        <span className="text-micro font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {snippet.label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => onCopy(snippet)}
          className="h-6 gap-1 rounded-full px-2 text-caption"
        >
          <HugeiconsIcon
            icon={isCopied ? CheckmarkCircle01Icon : Copy01Icon}
            className={cn("size-3", isCopied && "text-[var(--tone-mint)]")}
          />
          {isCopied ? t("Copied") : t("Copy")}
        </Button>
      </div>
      <pre
        dir="ltr"
        className="overflow-x-auto px-3 py-2.5 font-mono text-meta text-foreground"
      >
        <code>{snippet.code}</code>
      </pre>
      {copyError ? (
        <InlineNotice tone="error" className="m-3 mt-0">
          {copyError}
        </InlineNotice>
      ) : null}
    </div>
  );
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(getIntlLocale(), {
    dateStyle: "medium",
  }).format(new Date(value));
}

function RevokeButton({
  pending,
  onClick,
}: {
  pending: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="rounded-full"
      disabled={pending}
      onClick={onClick}
    >
      {pending ? t("Revoking…") : t("Revoke")}
    </Button>
  );
}

function ConnectedApps() {
  const connections = useMcpConnections();
  const revoke = useRevokeMcpConnection();

  return (
    <SettingsSection
      label={t("Connected apps")}
      description={t(
        "Apps you’ve approved to use Collabute over MCP. Revoke one to sign it out right away."
      )}
    >
      {connections.isLoading ? (
        <SettingsRow title={t("Loading…")} />
      ) : connections.isError ? (
        <div className="px-5 py-4">
          <InlineNotice tone="error">{connections.error.message}</InlineNotice>
        </div>
      ) : connections.data && connections.data.length > 0 ? (
        connections.data.map((connection) => (
          <SettingsRow
            key={connection.id}
            title={connection.clientName ?? connection.clientId}
            description={[
              connection.lastUsedAt
                ? t("Last used {date}", {
                    date: formatDate(connection.lastUsedAt),
                  })
                : t("Not used yet"),
              t("Connected {date}", { date: formatDate(connection.grantedAt) }),
            ].join(" · ")}
            control={
              <RevokeButton
                pending={revoke.isPending && revoke.variables === connection.id}
                onClick={() => revoke.mutate(connection.id)}
              />
            }
          />
        ))
      ) : (
        <SettingsRow title={t("No apps are connected yet.")} />
      )}
      {revoke.isError ? (
        <div className="px-5 py-4">
          <InlineNotice tone="error">{revoke.error.message}</InlineNotice>
        </div>
      ) : null}
    </SettingsSection>
  );
}

/** Hidden when there are no active keys; the app doesn't create them. */
function ApiKeys() {
  const keys = useApiKeys();
  const revoke = useRevokeApiKey();

  if (!keys.data || keys.data.length === 0) return null;

  return (
    <SettingsSection label={t("API keys")}>
      {keys.data.map((key) => (
        <SettingsRow
          key={key.id}
          title={key.name}
          description={[
            key.tokenPrefix,
            key.lastUsedAt
              ? t("Last used {date}", { date: formatDate(key.lastUsedAt) })
              : t("Not used yet"),
            t("Expires {date}", { date: formatDate(key.expiresAt) }),
          ].join(" · ")}
          control={
            <RevokeButton
              pending={revoke.isPending && revoke.variables === key.id}
              onClick={() => revoke.mutate(key.id)}
            />
          }
        />
      ))}
      {revoke.isError ? (
        <div className="px-5 py-4">
          <InlineNotice tone="error">{revoke.error.message}</InlineNotice>
        </div>
      ) : null}
    </SettingsSection>
  );
}

export function McpSettings() {
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>("codex");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const copiedTimeoutRef = useRef<number | null>(null);

  const selectedAgent =
    AGENT_GUIDES.find((agent) => agent.id === selectedAgentId) ??
    AGENT_GUIDES[0];

  const handleCopy = useCallback(async (snippet: InstructionSnippet) => {
    try {
      await copyText(snippet.code);
      setCopyError(null);
      setCopiedKey(snippet.id);
      if (copiedTimeoutRef.current) {
        window.clearTimeout(copiedTimeoutRef.current);
      }
      copiedTimeoutRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 1400);
    } catch (error) {
      console.error("[McpSettings] Failed to copy command:", error);
      setCopyError({
        key: snippet.id,
        message: t("Couldn't copy this command. Select it and copy manually."),
      });
    }
  }, []);

  const handleCopyMcpUrl = useCallback(async () => {
    try {
      await copyText(MCP_URL);
      setCopyError(null);
      setCopiedKey("mcp-url");
      if (copiedTimeoutRef.current) {
        window.clearTimeout(copiedTimeoutRef.current);
      }
      copiedTimeoutRef.current = window.setTimeout(() => {
        setCopiedKey(null);
      }, 1400);
    } catch (error) {
      console.error("[McpSettings] Failed to copy MCP URL:", error);
      setCopyError({
        key: "mcp-url",
        message: t("Couldn't copy the MCP URL. Select it and copy manually."),
      });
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
    <div className="space-y-10">
      <SettingsSection
        label={t("Server")}
        description={t(
          "One address for every coding agent. Approve Collabute’s sign-in when your agent asks; personal access tokens aren’t used."
        )}
      >
        <SettingsRow
          title={
            <span dir="ltr" className="break-all font-mono text-small">
              {MCP_URL}
            </span>
          }
          control={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full"
              onClick={handleCopyMcpUrl}
            >
              <HugeiconsIcon
                icon={
                  copiedKey === "mcp-url" ? CheckmarkCircle01Icon : Copy01Icon
                }
                className={cn(
                  "size-3.5",
                  copiedKey === "mcp-url" && "text-[var(--tone-mint)]"
                )}
              />
              {copiedKey === "mcp-url" ? t("Copied") : t("Copy")}
            </Button>
          }
        >
          {copyError?.key === "mcp-url" ? (
            <InlineNotice tone="error" className="mt-3">
              {copyError.message}
            </InlineNotice>
          ) : null}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection label={t("1 · Pick your agent")}>
        <div className="grid grid-cols-2 gap-1 p-2 sm:grid-cols-3">
          {AGENT_GUIDES.map((agent) => {
            const selected = selectedAgentId === agent.id;
            return (
              <button
                key={agent.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setSelectedAgentId(agent.id)}
                className={cn(
                  "flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-start transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected ? "bg-lavender/[0.1]" : "hover:bg-foreground/[0.04]"
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-white ring-1 ring-black/5">
                  <img
                    src={agent.logo}
                    alt=""
                    className="size-6 object-contain"
                  />
                </span>
                <span className="min-w-0 flex-1 truncate text-[14px] text-foreground">
                  {agent.name}
                </span>
                {selected ? (
                  <HugeiconsIcon
                    icon={CheckmarkCircle01Icon}
                    className="size-4 shrink-0 text-lavender"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        label={t("2 · Set up {agent}", { agent: selectedAgent.name })}
        description={t(
          "Then ask your agent for something simple, like finding a recent meeting, to check it can see your workspace."
        )}
      >
        <AnimatePresence mode="wait">
          <motion.ol
            key={selectedAgent.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="space-y-5 px-5 py-5"
          >
            {selectedAgent.steps.map((step, index) => (
              <li key={step.id} className="space-y-2.5">
                <div className="flex gap-3">
                  <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-lavender/15 font-mono text-caption text-lavender">
                    {createNumberFormat().format(index + 1)}
                  </span>
                  <p className="text-[14px] leading-relaxed text-foreground">
                    {step.text}
                  </p>
                </div>
                {step.bullets && step.bullets.length > 0 ? (
                  <ul className="ms-8 space-y-1">
                    {step.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex gap-2 text-small text-muted-foreground"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-[9px] size-1 shrink-0 rounded-full bg-muted-foreground/60"
                        />
                        {bullet}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {step.snippets && step.snippets.length > 0 ? (
                  <div className="ms-8 space-y-2">
                    {step.snippets.map((snippet) => (
                      <CommandSnippet
                        key={snippet.id}
                        snippet={snippet}
                        isCopied={copiedKey === snippet.id}
                        copyError={
                          copyError?.key === snippet.id
                            ? copyError.message
                            : undefined
                        }
                        onCopy={handleCopy}
                      />
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </motion.ol>
        </AnimatePresence>
      </SettingsSection>

      <ConnectedApps />
      <ApiKeys />
    </div>
  );
}
