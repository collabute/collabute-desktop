import { describe, expect, it } from "bun:test";
import {
  classifyConfirmation,
  confirmOutcome,
  parseSseEvents,
  fixSpokenNames,
  isStrayTurn,
} from "./voice-agent";

describe("parseSseEvents", () => {
  it("returns complete events and keeps the unfinished tail", () => {
    const { events, rest } = parseSseEvents<{ type: string }>(
      'data: {"type":"status"}\n\n: keepalive\n\ndata: {"type":"rep'
    );
    expect(events).toEqual([{ type: "status" }]);
    expect(rest).toBe('data: {"type":"rep');
  });

  it("skips malformed events", () => {
    const { events } = parseSseEvents('data: nope\n\ndata: {"a":1}\n\n');
    expect(events).toEqual([{ a: 1 }]);
  });
});

describe("classifyConfirmation", () => {
  it("accepts short clear answers", () => {
    expect(classifyConfirmation("Yes.")).toBe("yes");
    expect(classifyConfirmation("yeah, send it")).toBe("yes");
    expect(classifyConfirmation("Send it!")).toBe("yes");
    expect(classifyConfirmation("no thanks")).toBe("no");
    expect(classifyConfirmation("Cancel")).toBe("no");
  });

  it("never treats a longer sentence as approval", () => {
    expect(
      classifyConfirmation("yes and also tell Sara about the deck")
    ).toBeNull();
    expect(classifyConfirmation("what's the weather")).toBeNull();
    expect(classifyConfirmation("")).toBeNull();
  });
});

describe("what the mic heard", () => {
  it("skips turns with nothing to act on", () => {
    expect(isStrayTurn("are")).toBe(true);
    expect(isStrayTurn("Ja.")).toBe(true);
    expect(isStrayTurn("Okay.")).toBe(true);
    expect(isStrayTurn("uh, um")).toBe(true);
    expect(isStrayTurn("Hello?")).toBe(false);
    expect(isStrayTurn("What's on my schedule?")).toBe(false);
    expect(isStrayTurn("Uh, cancel it")).toBe(false);
  });

  it("fixes the names the speech model mishears", () => {
    expect(fixSpokenNames("Uh, Flo, just tell me what's on my schedule.")).toBe(
      "Uh, Flow, just tell me what's on my schedule."
    );
    expect(fixSpokenNames("check my linear tasks in Colibute")).toBe(
      "check my linear tasks in Collabute"
    );
    expect(fixSpokenNames("Collabute is fine, and Florence too")).toBe(
      "Collabute is fine, and Florence too"
    );
  });
});

describe("fixSpokenNames with the Claude app open", () => {
  const claudeOpen = { runningApps: ["Finder", "Claude", "Slack"] };

  it("hears Cloud as Claude", () => {
    expect(fixSpokenNames("What is Cloud saying?", claudeOpen)).toBe(
      "What is Claude saying?"
    );
    expect(fixSpokenNames("paste this into the cloud app", claudeOpen)).toBe(
      "paste this into the Claude app"
    );
    expect(fixSpokenNames("ask cloud to summarize it", claudeOpen)).toBe(
      "ask Claude to summarize it"
    );
  });

  it("leaves iCloud and the other clouds alone", () => {
    for (const text of [
      "save it to iCloud",
      "open iCloud Drive",
      "upload it to the cloud",
      "check Google Cloud billing",
      "is it in cloud storage",
      "move it to my cloud drive",
    ]) {
      expect(fixSpokenNames(text, claudeOpen)).toBe(text);
    }
  });

  it("doesn't touch cloud when Claude isn't open", () => {
    expect(fixSpokenNames("What is Cloud saying?")).toBe("What is Cloud saying?");
    expect(
      fixSpokenNames("What is Cloud saying?", { runningApps: ["Claude Code"] })
    ).toBe("What is Cloud saying?");
  });
});

describe("confirmOutcome", () => {
  it("reads a Send left to the user as its own outcome, never a retry", () => {
    const body = {
      type: "chrome_click_executed",
      success: false,
      sendLeftToUser: true,
      continuation: { state: "failed", retryable: false },
    };
    expect(confirmOutcome(body)).toBe("leftToUser");
    // After a no, nothing happened either way.
    expect(confirmOutcome(body, false)).toBe("failed");
  });

  it("is done for a click that went through", () => {
    expect(
      confirmOutcome({
        type: "chrome_click_executed",
        success: true,
        continuation: { state: "succeeded", retryable: false },
      })
    ).toBe("done");
  });

  it("is uncertain after a yes when the server states no success", () => {
    expect(confirmOutcome({}, true)).toBe("uncertain");
    expect(confirmOutcome({ continuation: { state: "something_new" } }, true)).toBe(
      "uncertain"
    );
    expect(confirmOutcome({ success: true }, true)).toBe("done");
  });

  it("is done for a declined action and an older server's empty answer", () => {
    expect(
      confirmOutcome(
        { type: "task_cancelled", continuation: { state: "cancelled" } },
        false
      )
    ).toBe("done");
    expect(confirmOutcome({}, false)).toBe("done");
  });

  it("is failed for a disabled action, however polite the status", () => {
    expect(
      confirmOutcome({
        type: "email_executed",
        disabled: true,
        error: "Gmail actions are disabled.",
      })
    ).toBe("failed");
  });

  it("is failed for an error or a failed continuation", () => {
    expect(confirmOutcome({ success: false })).toBe("failed");
    expect(confirmOutcome({ error: "Nope" })).toBe("failed");
    expect(confirmOutcome({ continuation: { state: "failed" } })).toBe("failed");
  });

  it("is never done after a yes that the server didn't carry out", () => {
    const inProgress = {
      type: "confirmation_in_progress",
      continuation: { state: "in_progress" },
    };
    const cancelled = { type: "task_cancelled", continuation: { state: "cancelled" } };
    expect(confirmOutcome(inProgress, true)).toBe("uncertain");
    expect(confirmOutcome(cancelled, true)).toBe("failed");
    expect(confirmOutcome(null, true)).toBe("uncertain");
    expect(confirmOutcome(inProgress, false)).toBe("done");
    expect(confirmOutcome(cancelled, false)).toBe("done");
    expect(confirmOutcome(null, false)).toBe("done");
  });

  it("is uncertain when the server can't tell, which isn't a failure", () => {
    expect(
      confirmOutcome({
        type: "confirmation_outcome_unknown",
        outcomeUncertain: true,
        continuation: { state: "failed", outcomeUncertain: true },
      })
    ).toBe("uncertain");
  });
});
