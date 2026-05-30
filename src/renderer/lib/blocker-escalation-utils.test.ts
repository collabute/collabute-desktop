import { describe, expect, it } from "bun:test";
import {
  extractCreatedTicketFromConfirmResult,
  getBlockerEscalationProviderLabel,
} from "./blocker-escalation-utils";

describe("blocker escalation utils", () => {
  it("extracts created ticket key, url, and title from confirm result", () => {
    const ticket = extractCreatedTicketFromConfirmResult(
      {
        type: "task_executed",
        task: {
          key: "PROJ-123",
          url: "https://linear.app/acme/issue/PROJ-123",
          title: "Unblock vendor API integration",
        },
      },
      "Fallback title"
    );

    expect(ticket).toEqual({
      key: "PROJ-123",
      url: "https://linear.app/acme/issue/PROJ-123",
      title: "Unblock vendor API integration",
    });
  });

  it("falls back to externalKey and draft title when needed", () => {
    const ticket = extractCreatedTicketFromConfirmResult(
      {
        task: {
          externalKey: "ENG-45",
        },
      },
      "Draft blocker ticket"
    );

    expect(ticket).toEqual({
      key: "ENG-45",
      url: undefined,
      title: "Draft blocker ticket",
    });
  });

  it("returns provider-aware labels for ticket step copy", () => {
    expect(getBlockerEscalationProviderLabel("linear")).toBe("Linear ticket");
    expect(getBlockerEscalationProviderLabel("jira")).toBe("Jira issue");
    expect(getBlockerEscalationProviderLabel(undefined)).toBe("Linear ticket");
  });
});
