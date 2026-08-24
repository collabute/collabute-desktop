import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Artifact } from "@renderer/features/chat/components/types";
import { ArtifactRenderer } from "./artifact-renderer";

describe("ArtifactRenderer task execution results", () => {
  it("renders auto-executed task success under the retained preview type", () => {
    const artifact: Artifact = {
      id: "tool-1",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      defaultExpanded: true,
      data: {
        type: "task_executed",
        action: "create",
        requiresConfirmation: false,
        task: {
          key: "COL-537",
          title: "Trust bank model",
        },
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain(
      "Completed automatically based on your trust setting."
    );
    expect(html).toContain("Trust bank model");
  });

  it("renders auto-executed task errors instead of returning null", () => {
    const artifact: Artifact = {
      id: "tool-1",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      defaultExpanded: true,
      data: {
        type: "task_executed",
        action: "create",
        requiresConfirmation: false,
        error: "Default team missing",
        code: "default_team_missing",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain("Set a default Linear team");
    expect(html).toContain("Default team missing");
  });

  it("renders a non-retryable confirmation failure instead of a cancelled card", () => {
    const artifact: Artifact = {
      id: "tool-1",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      data: {
        type: "task_preview",
        action: "create",
        pendingId: "pending-1",
        requiresConfirmation: true,
        confirmationState: "cancelled",
        confirmationError: "You no longer have permission to create this task.",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain("Action could not be completed");
    expect(html).toContain(
      "You no longer have permission to create this task."
    );
    expect(html).not.toContain("Task action cancelled");
  });

  it("keeps terminal confirmation failures visible across every review surface", () => {
    const artifactTypes = [
      "task_preview",
      "bulk_task_preview",
      "calendar_event_preview",
      "schedule_preview",
      "email_preview",
      "notion_page_preview",
    ] as const;

    for (const type of artifactTypes) {
      const artifact: Artifact = {
        id: `tool-${type}`,
        type,
        status: "complete",
        toolName: "confirmAction",
        data: {
          type,
          pendingId: `pending-${type}`,
          confirmationState: "cancelled",
          confirmationError: `Terminal ${type} failure`,
        },
      };

      const html = renderToStaticMarkup(
        <ArtifactRenderer artifact={artifact} />
      );

      expect(html).toContain("Action could not be completed");
      expect(html).toContain(`Terminal ${type} failure`);
      expect(html).not.toContain("<button");
    }
  });

  it("announces the executing state without requiring motion", () => {
    const artifact: Artifact = {
      id: "tool-task-executing",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      data: {
        type: "task_preview",
        action: "create",
        pendingId: "pending-task-executing",
        confirmationState: "executing",
        task: { title: "Persist meeting decisions" },
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer
        artifact={artifact}
        onConfirmAction={async () => ({ success: true })}
      />
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-confirmation-state="executing"');
    expect(html).toContain("motion-reduce:animate-none");
    expect(html).toContain("Creating task in Linear...");
  });
});

describe("ArtifactRenderer company-brain confirmation results", () => {
  it("renders a durable success state after an approved import executes", () => {
    const artifact: Artifact = {
      id: "tool-company-brain-1",
      type: "company_brain_preview",
      status: "complete",
      toolName: "prepareCompanyBrainIngestion",
      defaultExpanded: true,
      data: {
        type: "company_brain_preview",
        action: "ingest",
        pendingId: "pending-company-brain-1",
        requiresConfirmation: true,
        confirmationState: "done",
        confirmationResult: {
          type: "company_brain_executed",
          action: "ingest",
          status: "ready",
          source: {
            id: "source-1",
            title: "Planning transcript",
            sourceType: "meeting_transcript",
            characterCount: 4210,
            chunkCount: 8,
            version: 1,
          },
        },
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-atomic="true"');
    expect(html).toContain('data-confirmation-state="succeeded"');
    expect(html).toContain("motion-reduce:transition-none");
    expect(html).toContain("Saved to company brain");
    expect(html).toContain("Planning transcript");
  });

  it("animates and announces a failed approval in the original result card", () => {
    const artifact: Artifact = {
      id: "tool-company-brain-failed",
      type: "company_brain_preview",
      status: "complete",
      toolName: "prepareCompanyBrainIngestion",
      data: {
        type: "company_brain_preview",
        action: "ingest",
        pendingId: "pending-company-brain-failed",
        requiresConfirmation: true,
        confirmationState: "cancelled",
        confirmationResult: {
          continuation: {
            pendingId: "pending-company-brain-failed",
            state: "failed",
            message: "The transcript could not be saved.",
            retryable: false,
          },
        },
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('data-confirmation-state="failed"');
    expect(html).toContain("Company brain change failed");
    expect(html).toContain("The transcript could not be saved.");
    expect(html).toContain("border-destructive");
  });
});

describe("ArtifactRenderer incidental connect prompts", () => {
  it("does not render a calendar connect chip from a background read", () => {
    const artifact: Artifact = {
      id: "tool-cal",
      type: "connect_prompt",
      status: "complete",
      toolName: "getUpcomingCalendarEvents",
      data: {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "outlook_calendar",
        integrationName: "Outlook Calendar",
        message: "Outlook Calendar is not connected.",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toBe("");
    expect(html).not.toContain("Connect Outlook Calendar");
  });

  it("still renders a connect chip when the user is creating a calendar event", () => {
    const artifact: Artifact = {
      id: "tool-prepare-cal",
      type: "connect_prompt",
      status: "complete",
      toolName: "prepareCreateCalendarEvent",
      data: {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "outlook_calendar",
        integrationName: "Outlook Calendar",
        message: "Connect Outlook Calendar to create this event.",
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer
        artifact={artifact}
        onConnectIntegration={() => {}}
        onSkipConnect={() => {}}
      />
    );

    expect(html).toContain('data-slot="connect-prompt-card"');
    expect(html).toContain("Connect a calendar");
    expect(html).toContain("Google Calendar");
    expect(html).toContain("Outlook Calendar");
    expect(html).toContain("Connect");
    expect(html).toContain("Skip");
    expect(html).toContain('aria-label="Connect Google Calendar"');
    expect(html).toContain('aria-label="Connect Outlook Calendar"');
    expect(html).not.toContain("Connect Outlook Calendar</button>");
    expect(html).not.toContain("go connect");
  });
});

describe("ArtifactRenderer meeting list dumps", () => {
  it("does not render recent-meetings search results as a chat card", () => {
    const artifact: Artifact = {
      id: "tool-meetings",
      type: "meetings",
      status: "complete",
      toolName: "getRecentMeetings",
      data: {
        type: "meetings",
        meetings: [
          {
            id: "m1",
            title: "Google Meet",
            status: "SCHEDULED",
            actualStart: null,
            scheduledStart: "2026-08-21T16:00:00.000Z",
            createdAt: "2026-08-21T16:00:00.000Z",
            participantCount: 2,
            hasTranscription: false,
          },
        ],
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toBe("");
    expect(html).not.toContain("Recent meetings");
    expect(html).not.toContain("Google Meet");
  });
});
