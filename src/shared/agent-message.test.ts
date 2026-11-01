import { describe, expect, it } from "bun:test";
import {
  getAgentMessageSenderLabel,
  isHighPriorityAgentMessage,
  parseAgentMessageMetadata,
  resolveAgentMessageAction,
  toAgentSafeDeepLink,
} from "./agent-message";

describe("parseAgentMessageMetadata", () => {
  it("reads a well-formed agent and priority", () => {
    expect(
      parseAgentMessageMetadata({
        agent: { id: "agent_1", label: "Claude Code" },
        priority: "high",
      })
    ).toEqual({
      agent: { id: "agent_1", label: "Claude Code" },
      priority: "high",
    });
  });

  it("defaults when metadata is missing", () => {
    for (const metadata of [null, undefined, {}]) {
      expect(parseAgentMessageMetadata(metadata)).toEqual({
        agent: null,
        priority: "normal",
      });
    }
  });

  it("never throws on malformed metadata", () => {
    const malformed: unknown[] = [
      "agent",
      42,
      [],
      { agent: "Claude Code" },
      { agent: [] },
      { agent: { id: 7, label: 9 } },
      { agent: { id: "a", label: "   " } },
      { agent: null, priority: "URGENT" },
      { priority: 1 },
    ];
    for (const metadata of malformed) {
      const parsed = parseAgentMessageMetadata(metadata);
      expect(parsed.agent).toBeNull();
      expect(parsed.priority).toBe("normal");
    }
  });

  it("keeps a label whose id is missing", () => {
    expect(parseAgentMessageMetadata({ agent: { label: "Codex" } })).toEqual({
      agent: { id: "", label: "Codex" },
      priority: "normal",
    });
  });

  it("strips control characters and caps very long labels", () => {
    expect(
      parseAgentMessageMetadata({
        agent: { id: "a", label: " Co\ndex\u0000 " },
      }).agent?.label
    ).toBe("Co dex");
    const label = parseAgentMessageMetadata({
      agent: { id: "a", label: "x".repeat(500) },
    }).agent?.label;
    expect(label?.length).toBe(80);
    expect(label?.endsWith("…")).toBe(true);
  });

  it("strips bidi controls so a label can't pose as another sender", () => {
    // U+202E (right-to-left override) would render "Flow\u202Etxt.exe" reversed.
    expect(
      parseAgentMessageMetadata({
        agent: { id: "a", label: "Flow\u202Etxt.exe" },
      }).agent?.label
    ).toBe("Flowtxt.exe");
    expect(
      parseAgentMessageMetadata({
        agent: {
          id: "a",
          label:
            "\u200eA\u200fB\u202aC\u202bD\u202cE\u202dF\u2066G\u2067H\u2068I\u2069",
        },
      }).agent?.label
    ).toBe("ABCDEFGHI");
    expect(
      parseAgentMessageMetadata({
        agent: { id: "a", label: "\u202e\u2066 \u2069" },
      }).agent
    ).toBeNull();
  });
});

describe("getAgentMessageSenderLabel", () => {
  it("uses the agent label from metadata", () => {
    expect(
      getAgentMessageSenderLabel({
        sourceId: "flow",
        metadata: { agent: { id: "x", label: "Claude Code" } },
      })
    ).toBe("Claude Code");
  });

  it("falls back to Flow when Flow sent it", () => {
    expect(
      getAgentMessageSenderLabel({ sourceId: "flow", metadata: null })
    ).toBe("Flow");
  });

  it("falls back to a generic agent otherwise", () => {
    expect(
      getAgentMessageSenderLabel({ sourceId: null, metadata: { agent: 1 } })
    ).toBe("An agent");
    expect(
      getAgentMessageSenderLabel({ sourceId: "agent_9", metadata: null })
    ).toBe("An agent");
  });
});

describe("isHighPriorityAgentMessage", () => {
  it("is only true for high-priority agent messages", () => {
    expect(
      isHighPriorityAgentMessage({
        type: "AGENT_MESSAGE",
        metadata: { priority: "high" },
      })
    ).toBe(true);
    expect(
      isHighPriorityAgentMessage({
        type: "AGENT_MESSAGE",
        metadata: { priority: "normal" },
      })
    ).toBe(false);
    expect(
      isHighPriorityAgentMessage({
        type: "TASK_CREATED",
        metadata: { priority: "high" },
      })
    ).toBe(false);
  });
});

describe("resolveAgentMessageAction", () => {
  it("allows app paths", () => {
    expect(resolveAgentMessageAction("/meetings/m_1")).toEqual({
      kind: "app",
      path: "/meetings/m_1",
    });
  });

  it("allows collabute:// links", () => {
    expect(resolveAgentMessageAction("collabute://open")).toEqual({
      kind: "deep-link",
      url: "collabute://open",
    });
  });

  it("allows https:// pages", () => {
    expect(
      resolveAgentMessageAction("https://github.com/collabute/pull/1")
    ).toEqual({
      kind: "external",
      url: "https://github.com/collabute/pull/1",
    });
  });

  it("rejects everything else", () => {
    const rejected: unknown[] = [
      null,
      undefined,
      "",
      42,
      "http://example.com",
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "file:///etc/passwd",
      "data:text/html,<script>alert(1)</script>",
      "//evil.example.com",
      "/\\evil.example.com",
      "https://user:pass@example.com",
      "mailto:someone@example.com",
      "zoommtg://zoom.us/join",
      "meetings/m_1",
      "/meetings/m 1",
      `https://example.com/${"a".repeat(3000)}`,
    ];
    for (const url of rejected) {
      expect(resolveAgentMessageAction(url)).toBeNull();
    }
  });
});

describe("toAgentSafeDeepLink", () => {
  it("passes plain navigation without its query", () => {
    expect(toAgentSafeDeepLink("collabute://open")).toBe("collabute://open");
    expect(
      toAgentSafeDeepLink(
        "collabute://open?integration=mcp_linear&status=pending&claim=x"
      )
    ).toBe("collabute://open");
  });

  it("refuses sign-in, OAuth, claim and pairing routes", () => {
    for (const url of [
      "collabute://auth/callback?code=x",
      "collabute://auth/google/callback?code=x",
      "collabute://integrations/outlook/complete",
      "collabute://integrations/vercel/claim?pendingId=x",
      "collabute://flow-chrome/installed?ext=x",
      "collabute://billing/success",
      "https://example.com",
      "/meetings/m_1",
    ]) {
      expect(toAgentSafeDeepLink(url)).toBeNull();
    }
  });

  it("normalises odd spellings of the open route to the bare link", () => {
    for (const url of [
      "collabute:///open",
      "collabute:open",
      "collabute://open/",
      "COLLABUTE://open",
    ]) {
      expect(toAgentSafeDeepLink(url)).toBe("collabute://open");
    }
  });

  it("rejects credentials, traversal, encoded slashes and other casings", () => {
    for (const url of [
      "collabute://x:y@open",
      "collabute://x@open",
      "collabute://open/../auth/callback",
      "collabute://auth%2Fcallback",
      "collabute://open%2F..%2Fauth%2Fcallback",
      "collabute://OPEN",
      "collabute://Open",
      "collabute://open:80",
      "collabute://open/x",
    ]) {
      expect(toAgentSafeDeepLink(url)).toBeNull();
    }
  });

  it("uses the build's own protocol scheme", () => {
    const previous = process.env.COLLABUTE_PROTOCOL_SCHEME;
    process.env.COLLABUTE_PROTOCOL_SCHEME = "collabute-dev";
    try {
      expect(toAgentSafeDeepLink("collabute-dev://open")).toBe(
        "collabute-dev://open"
      );
      expect(toAgentSafeDeepLink("collabute-dev:///open?x=1")).toBe(
        "collabute-dev://open"
      );
      expect(
        toAgentSafeDeepLink("collabute-dev://auth/callback?code=x")
      ).toBeNull();
      expect(toAgentSafeDeepLink("collabute-dev://x:y@open")).toBeNull();
      expect(toAgentSafeDeepLink("collabute-dev://OPEN")).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.COLLABUTE_PROTOCOL_SCHEME;
      else process.env.COLLABUTE_PROTOCOL_SCHEME = previous;
    }
  });
});
