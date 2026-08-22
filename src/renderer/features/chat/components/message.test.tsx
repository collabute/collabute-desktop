import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "@renderer/lib/theme/theme-provider";
import { MessageResponse } from "./message";

const TEAMS_EXAMPLE = `Your Teams integration looks connected, but it's very quiet right now.

So the clear signal is: the integration is working enough to read the channel.

If you want, I can next:

1. check whether the Teams app is installed / what the channel setup looks like,
2. search Teams for a specific topic or person,
3. summarize the recent conversation thread if you want more detail.`;

describe("MessageResponse follow-up chips", () => {
  it("skips in-message SuggestedActions when structured follow-ups exist", () => {
    const withStructured = renderToStaticMarkup(
      <ThemeProvider>
        <MessageResponse
          onSuggestionSelect={() => {}}
          hasStructuredFollowUps
        >
          {TEAMS_EXAMPLE}
        </MessageResponse>
      </ThemeProvider>
    );
    const withoutStructured = renderToStaticMarkup(
      <ThemeProvider>
        <MessageResponse onSuggestionSelect={() => {}}>
          {TEAMS_EXAMPLE}
        </MessageResponse>
      </ThemeProvider>
    );

    expect(withoutStructured).toContain("not-prose");
    expect(withoutStructured).toContain("If you want, I can next:");
    expect(withStructured).not.toContain("not-prose");
    expect(withStructured).toContain("very quiet right now");
  });
});
