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
        providerType: "LINEAR",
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

  it("labels native Collabute task proposals without Linear branding", () => {
    const artifact: Artifact = {
      id: "tool-bulk-collabute",
      type: "bulk_task_preview",
      status: "complete",
      toolName: "prepareBulkCreateTasks",
      data: {
        type: "bulk_task_preview",
        action: "create",
        pendingId: "pending-bulk-collabute",
        providerType: "COLLABUTE",
        tasks: [
          { title: "Fix duplicated features on the landing page" },
          { title: "Clarify waitlist availability" },
        ],
        count: 2,
        requiresConfirmation: true,
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer
        artifact={artifact}
        onConfirmAction={async () => ({ success: true })}
      />
    );

    expect(html).toContain("Create 2 tasks");
    expect(html).toContain("Collabute");
    expect(html).not.toContain("Linear");
  });

  it("keeps Linear branding on Linear task proposals", () => {
    const artifact: Artifact = {
      id: "tool-bulk-linear",
      type: "bulk_task_preview",
      status: "complete",
      toolName: "prepareBulkCreateTasks",
      data: {
        type: "bulk_task_preview",
        action: "create",
        pendingId: "pending-bulk-linear",
        providerType: "LINEAR",
        tasks: [{ title: "Ship onboarding" }, { title: "Fix login" }],
        count: 2,
        requiresConfirmation: true,
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer
        artifact={artifact}
        onConfirmAction={async () => ({ success: true })}
      />
    );

    expect(html).toContain("Create 2 issues");
    expect(html).toContain("Linear");
  });

  it("uses neutral task wording when the preview has no provider", () => {
    const artifact: Artifact = {
      id: "tool-task-no-provider",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      data: {
        type: "task_preview",
        action: "create",
        pendingId: "pending-task-no-provider",
        task: { title: "Persist meeting decisions" },
        requiresConfirmation: true,
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer
        artifact={artifact}
        onConfirmAction={async () => ({ success: true })}
      />
    );

    expect(html).toContain("Create task");
    expect(html).not.toContain("Linear");
  });

  it("labels an auto-executed Collabute task failure without Linear branding", () => {
    const artifact: Artifact = {
      id: "tool-task-auto-failed",
      type: "task_preview",
      status: "complete",
      toolName: "prepareCreateTask",
      data: {
        type: "task_executed",
        action: "create",
        providerType: "COLLABUTE",
        requiresConfirmation: false,
        error: "Title is too long",
        errorCode: "validation_error",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain("Collabute");
    expect(html).not.toContain("Linear");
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
    expect(html).not.toContain('aria-label="Connect Google Calendar"');
    expect(html).toContain("Can&#x27;t create events yet");
    expect(html).toContain('aria-label="Connect Outlook Calendar"');
    expect(html).not.toContain("Connect Outlook Calendar</button>");
    expect(html).not.toContain("go connect");
    expect(html).toContain("CalDAV Calendar");
    expect(html).not.toContain('aria-label="Connect CalDAV Calendar"');
    expect(html).not.toContain("Calendly");
  });

  it("does not render a CalDAV connect chip from a background read", () => {
    const artifact: Artifact = {
      id: "tool-caldav",
      type: "connect_prompt",
      status: "complete",
      toolName: "getUpcomingCalendarEvents",
      data: {
        type: "connect_prompt",
        notConnected: true,
        integrationType: "caldav_calendar",
        integrationName: "CalDAV Calendar",
        message: "CalDAV Calendar is not connected.",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toBe("");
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

describe("ArtifactRenderer calendar and booking writes", () => {
  const onConfirmAction = async () => ({ success: true });

  it("renders a booking approval card", () => {
    const artifact: Artifact = {
      id: "tool-book",
      type: "booking_action_preview",
      status: "complete",
      toolName: "prepareBookMeeting",
      data: {
        type: "booking_action_preview",
        action: "book_meeting",
        provider: "calendly",
        destructive: false,
        pendingId: "pending-book",
        requiresConfirmation: true,
        eventTypeName: "30 Minute Intro",
        startTime: "2026-10-21T15:00:00.000Z",
        endTime: "2026-10-21T15:30:00.000Z",
        invitee: { name: "Jane Doe", email: "jane@acme.com" },
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer artifact={artifact} onConfirmAction={onConfirmAction} />
    );

    expect(html).toContain("Book meeting");
    expect(html).toContain("30 Minute Intro");
    expect(html).toContain("With Jane Doe (jane@acme.com)");
  });

  it("keeps the booking fallback on a terminal failure instead of the generic card", () => {
    const artifact: Artifact = {
      id: "tool-book-failed",
      type: "booking_action_preview",
      status: "complete",
      toolName: "prepareBookMeeting",
      data: {
        type: "booking_action_preview",
        action: "book_meeting",
        provider: "calendly",
        pendingId: "pending-book-failed",
        confirmationState: "cancelled",
        confirmationError: "Calendly needs a paid plan to book directly.",
        confirmationResult: {
          type: "booking_executed",
          action: "book_meeting",
          provider: "calendly",
          code: "plan_required",
          error: "Calendly needs a paid plan to book directly.",
          disabled: true,
          fallback: "create_scheduling_link",
        },
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer
        artifact={artifact}
        onConfirmAction={onConfirmAction}
        onSendFollowUp={() => {}}
      />
    );

    expect(html).not.toContain("Action could not be completed");
    expect(html).toContain("Calendly needs a paid plan to book directly.");
    expect(html).toContain("Send a scheduling link instead");
  });

  it("renders the Calendly reschedule link without an approval", () => {
    const artifact: Artifact = {
      id: "tool-reschedule",
      type: "booking_reschedule_link",
      status: "complete",
      toolName: "prepareRescheduleBooking",
      data: {
        type: "booking_reschedule_link",
        provider: "calendly",
        bookingId: "bk_1",
        bookingTitle: "Intro with Jane",
        currentStartTime: "2026-10-21T15:00:00.000Z",
        rescheduleUrl: "https://calendly.com/reschedulings/abc",
      },
    };

    const html = renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />);

    expect(html).toContain("Open reschedule page");
    expect(html).not.toContain("Needs approval");
  });

  it("renders a CalDAV delete preview as destructive", () => {
    const artifact: Artifact = {
      id: "tool-delete",
      type: "calendar_event_preview",
      status: "complete",
      toolName: "prepareDeleteCalendarEvent",
      data: {
        type: "calendar_event_preview",
        action: "delete",
        provider: "caldav",
        calendarName: "Home",
        applyToSeries: false,
        destructive: true,
        pendingId: "pending-delete",
        requiresConfirmation: true,
        event: {
          title: "Dentist",
          startTime: "2026-10-21T15:00:00.000Z",
          endTime: "2026-10-21T16:00:00.000Z",
        },
      },
    };

    const html = renderToStaticMarkup(
      <ArtifactRenderer artifact={artifact} onConfirmAction={onConfirmAction} />
    );

    expect(html).toContain("Delete this event from your calendar?");
    expect(html).toContain("Home · CalDAV");
  });

  it("renders nothing for read-only booking results", () => {
    for (const [toolName, data] of [
      [
        "listBookingEventTypes",
        { type: "booking_event_types", eventTypes: [] },
      ],
      [
        "getBookingAvailableTimes",
        { type: "booking_available_times", slots: [] },
      ],
    ] as const) {
      const artifact: Artifact = {
        id: `tool-${toolName}`,
        type: "provider_result",
        status: "complete",
        toolName,
        data,
      };
      expect(
        renderToStaticMarkup(<ArtifactRenderer artifact={artifact} />)
      ).toBe("");
    }
  });
});
