import { randomBytes, timingSafeEqual } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
// The MCP SDK publishes subpath exports eslint-plugin-import can't resolve.
// eslint-disable-next-line import/no-unresolved
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
// eslint-disable-next-line import/no-unresolved
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { FlowToolsHost } from "./types";

/** MCP server name the agents see; Claude calls the tools `mcp__flow__<name>`. */
export const FLOW_TOOLS_SERVER = "flow";

type ToolText = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

const text = (value: string, isError = false): ToolText => ({
  content: [{ type: "text", text: value }],
  ...(isError ? { isError } : {}),
});

/**
 * Flow's own tools, offered to every agent run. The agent thinks; these let it
 * talk to the user through Flow (notch and voice). Browser and Mac tools join
 * in L2 and L6.
 */
export const FLOW_TOOLS = {
  notify: {
    description:
      "Show the user a short progress line in Flow (one sentence, under 80 characters). Use it at milestones, not for every step.",
    inputSchema: { text: z.string().min(1).max(200) },
    run: (host: FlowToolsHost, args: { text: string }) => {
      host.notify(args.text);
      return text("Shown to the user.");
    },
  },
  ask_user: {
    description:
      "Ask the user a question through Flow and wait for the answer. Use it for decisions only the user can make. Offer 2-4 short options when you can.",
    inputSchema: {
      question: z.string().min(1).max(300),
      options: z.array(z.string().min(1).max(60)).max(4).optional(),
    },
    run: async (
      host: FlowToolsHost,
      args: { question: string; options?: string[] }
    ) => {
      const answer = await host.askUser(args.question, args.options ?? []);
      return text(
        answer ? `The user answered: ${answer}` : "The user didn't answer."
      );
    },
  },
} as const;

/** What every agent is told about working for Flow. */
export const FLOW_AGENT_INSTRUCTIONS = [
  "You were started by Flow, the user's voice assistant, on the user's Mac.",
  "The user is probably not watching your output. Use the `flow` tools to reach them:",
  "`notify` for a short progress line at milestones, `ask_user` for a decision only they can make.",
  "End with one to three plain sentences saying what you did and what's left. Flow reads them aloud,",
  "so no markdown, code blocks or file lists in that final message.",
].join(" ");

function buildServer(host: FlowToolsHost): McpServer {
  const server = new McpServer({ name: FLOW_TOOLS_SERVER, version: "1.0.0" });
  server.registerTool(
    "notify",
    {
      description: FLOW_TOOLS.notify.description,
      inputSchema: FLOW_TOOLS.notify.inputSchema,
    },
    async (args) => FLOW_TOOLS.notify.run(host, args)
  );
  server.registerTool(
    "ask_user",
    {
      description: FLOW_TOOLS.ask_user.description,
      inputSchema: FLOW_TOOLS.ask_user.inputSchema,
    },
    async (args) => FLOW_TOOLS.ask_user.run(host, args)
  );
  return server;
}

export type FlowToolsEndpoint = {
  url: string;
  /** Bearer token the agent must send; one per run. */
  token: string;
  close(): Promise<void>;
};

function tokenMatches(header: string | undefined, token: string): boolean {
  const presented = Buffer.from(header?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(token);
  return (
    presented.length === expected.length && timingSafeEqual(presented, expected)
  );
}

/**
 * Streamable-HTTP MCP endpoint on 127.0.0.1 for agents that take MCP servers
 * by URL (Codex, Grok). One per run: random port, random token, closed when
 * the run ends.
 */
export async function startFlowToolsEndpoint(
  host: FlowToolsHost
): Promise<FlowToolsEndpoint> {
  const token = randomBytes(32).toString("hex");
  const httpServer = http.createServer(async (req, res) => {
    if (!req.url?.startsWith("/mcp")) {
      res.writeHead(404).end();
      return;
    }
    if (!tokenMatches(req.headers.authorization, token)) {
      res.writeHead(401).end();
      return;
    }
    // Stateless: a fresh server and transport per request.
    const server = buildServer(host);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (error) {
      if (!res.headersSent) res.writeHead(500).end(String(error));
    }
  });
  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(0, "127.0.0.1", () => resolve());
  });
  const { port } = httpServer.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    token,
    close: () =>
      new Promise((resolve) => {
        httpServer.closeAllConnections();
        httpServer.close(() => resolve());
      }),
  };
}
