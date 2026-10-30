import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentSenderLabel } from "./agent-sender-label";

describe("AgentSenderLabel", () => {
  it("isolates the agent's label in <bdi>", () => {
    expect(
      renderToStaticMarkup(
        <AgentSenderLabel
          notification={{
            sourceId: null,
            metadata: { agent: { id: "a", label: "Codex" } },
          }}
        />
      )
    ).toBe("<span>From <bdi>Codex</bdi></span>");
  });

  it("drops bidi overrides from the label it renders", () => {
    const html = renderToStaticMarkup(
      <AgentSenderLabel
        notification={{
          sourceId: null,
          metadata: { agent: { id: "a", label: "Flow‮txt.exe" } },
        }}
      />
    );
    expect(html).toBe("<span>From <bdi>Flowtxt.exe</bdi></span>");
    expect(html).not.toContain("‮");
  });
});
