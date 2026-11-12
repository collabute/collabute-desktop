import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import {
  buildLoadedHomeChatMessages,
  buildPersistableHomeChat,
  buildPersistableHomeChatMessages,
  buildPastedTextDisplayParts,
  buildUserDisplayParts,
  RESTORED_APPROVAL_REGENERATION_MESSAGE,
} from "./home-chat-persistence";
import { appendConfirmationContinuationMessage } from "./chat-confirmation";
import { getLatestPendingChatAction } from "@renderer/features/chat/components/action-tray/types";

describe("home chat display-part persistence", () => {
  it("builds exact optimistic sent-state metadata from pasted text", () => {
    expect(
      buildPastedTextDisplayParts([
        {
          label: "Transcript",
          text: "  exact body\nwith spacing  ",
        },
      ])
    ).toEqual([
      {
        type: "pasted_text",
        label: "Transcript",
        text: "  exact body\nwith spacing  ",
      },
    ]);
    expect(buildPastedTextDisplayParts()).toBeUndefined();
  });

  it("shows attached documents on the sent message and keeps them on reload", () => {
    const displayParts = buildUserDisplayParts(
      [{ label: "Notes", text: "body" }],
      [{ id: "doc_0123456789abcdef0123456789abcdef", name: "context.pdf" }]
    );
    expect(displayParts).toEqual([
      {
        type: "attached_document",
        documentId: "doc_0123456789abcdef0123456789abcdef",
        name: "context.pdf",
      },
      { type: "pasted_text", label: "Notes", text: "body" },
    ]);
    expect(buildUserDisplayParts()).toBeUndefined();

    const [synced] = buildPersistableHomeChatMessages(
      [
        {
          id: "user-1",
          role: "user",
          content: "Save this to my context",
          displayParts,
          timestamp: 1,
        },
      ],
      {}
    );
    expect(synced.displayParts).toEqual(displayParts);
    const [loaded] = buildLoadedHomeChatMessages([
      { id: "1", createdAt: new Date(1).toISOString(), ...synced },
    ]);
    expect(loaded.displayParts).toEqual(displayParts);
  });

  it("syncs exact pasted display metadata separately from message content", () => {
    const pastedText =
      "  Speaker 1: leading space\n\nSpeaker 2: trailing space  ";
    const messages: ChatMessage[] = [
      {
        id: "user-1",
        role: "user",
        content: "  Attach this to my memory  ",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: pastedText,
          },
        ],
        timestamp: 1,
      },
      {
        id: "assistant-1",
        role: "assistant",
        content: "Saved",
        timestamp: 2,
        isStreaming: true,
      },
    ];

    expect(
      buildPersistableHomeChatMessages(
        messages,
        { "assistant-1": " to memory" },
        "assistant-1"
      )
    ).toEqual([
      {
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: pastedText,
          },
        ],
      },
      {
        role: "assistant",
        content: "Saved to memory",
      },
    ]);
  });

  it("reconstructs pasted display metadata when a home session is loaded", () => {
    const loaded = buildLoadedHomeChatMessages([
      {
        id: "server-message-1",
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: "Exact transcript body",
          },
        ],
        createdAt: "2026-07-29T09:00:00.000Z",
      },
    ]);

    expect(loaded).toEqual([
      {
        id: "user-server-message-1",
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: "Exact transcript body",
          },
        ],
        timestamp: Date.parse("2026-07-29T09:00:00.000Z"),
      },
    ]);
  });

  it("never persists assistant display metadata", () => {
    const messages: ChatMessage[] = [
      {
        id: "assistant-1",
        role: "assistant",
        content: "Done",
        displayParts: [
          {
            type: "pasted_text",
            label: "Unexpected",
            text: "Must not be persisted",
          },
        ],
        timestamp: 1,
      },
    ];

    expect(buildPersistableHomeChatMessages(messages, {})).toEqual([
      { role: "assistant", content: "Done" },
    ]);
  });

  it("persists the post-confirmation assistant receipt for reload", () => {
    const messages = appendConfirmationContinuationMessage(
      [
        {
          id: "assistant-preview",
          role: "assistant",
          content: "Review the company-brain import preview.",
          timestamp: 1,
          assistantParts: [
            {
              id: "tool-result-brain-1",
              type: "tool_result",
              toolCallId: "tool-brain-1",
              toolName: "prepareCompanyBrainIngestion",
            },
            {
              id: "text-review-brain-1",
              type: "text_chunk",
              text: "Review the company-brain import preview.",
            },
          ],
          artifacts: [
            {
              id: "tool-brain-1",
              type: "company_brain_preview",
              status: "complete",
              toolName: "prepareCompanyBrainIngestion",
              data: {
                type: "company_brain_preview",
                pendingId: "pending-brain-1",
                confirmationState: "done",
                confirmationResult: {
                  type: "company_brain_executed",
                  status: "ready",
                },
              },
            },
          ],
        },
      ],
      "pending-brain-1",
      {
        pendingId: "pending-brain-1",
        state: "succeeded",
        message: "Saved to company brain: Planning transcript.",
        retryable: false,
        completedAt: "2026-07-29T20:00:00.000Z",
      }
    );

    const persisted = buildPersistableHomeChatMessages(messages, {});
    expect(persisted).toEqual([
      {
        role: "assistant",
        content: "Saved to company brain: Planning transcript.",
        displayParts: [
          {
            type: "assistant_confirmation_receipt",
            pendingId: "pending-brain-1",
            state: "succeeded",
            retryable: false,
          },
        ],
      },
    ]);

    const loaded = buildLoadedHomeChatMessages([
      {
        id: "server-receipt-1",
        role: "assistant",
        content: persisted[0]!.content,
        displayParts: persisted[0]!.displayParts,
        createdAt: "2026-07-29T20:00:00.000Z",
      },
    ]);
    expect(loaded).toEqual([
      {
        id: "assistant-server-receipt-1",
        role: "assistant",
        content: "Saved to company brain: Planning transcript.",
        displayParts: [
          {
            type: "assistant_confirmation_receipt",
            pendingId: "pending-brain-1",
            state: "succeeded",
            retryable: false,
          },
        ],
        confirmationReceipt: {
          pendingId: "pending-brain-1",
          state: "succeeded",
          retryable: false,
        },
        timestamp: Date.parse("2026-07-29T20:00:00.000Z"),
      },
    ]);
  });

  it("persists and restores a minimal pending assistant confirmation", () => {
    const persisted = buildPersistableHomeChatMessages(
      [
        {
          id: "assistant-preview",
          role: "assistant",
          content: "Review the company-brain import preview.",
          timestamp: 1,
          artifacts: [
            {
              id: "tool-brain-1",
              type: "company_brain_preview",
              status: "complete",
              toolName: "prepareCompanyBrainIngestion",
              data: {
                type: "company_brain_preview",
                action: "ingest",
                pendingId: "pending-brain-1",
                source: { title: "Planning transcript" },
                requiresConfirmation: true,
              },
            },
          ],
        },
      ],
      {}
    );

    expect(persisted).toEqual([
      {
        role: "assistant",
        content: "Review the company-brain import preview.",
        displayParts: [
          {
            type: "assistant_confirmation",
            pendingId: "pending-brain-1",
            artifactType: "company_brain_preview",
            toolName: "prepareCompanyBrainIngestion",
            preview: {
              action: "ingest",
              title: "Planning transcript",
              requiresConfirmation: true,
            },
            confirmationState: "pending",
          },
        ],
      },
    ]);

    const loaded = buildLoadedHomeChatMessages([
      {
        id: "server-assistant-preview",
        role: "assistant",
        content: persisted[0]!.content,
        displayParts: persisted[0]!.displayParts,
        createdAt: "2026-07-29T20:00:00.000Z",
      },
    ]);

    expect(loaded[0]?.artifacts).toEqual([
      {
        id: "restored-confirmation-pending-brain-1",
        type: "company_brain_preview",
        status: "complete",
        toolName: "prepareCompanyBrainIngestion",
        data: {
          type: "company_brain_preview",
          action: "ingest",
          pendingId: "pending-brain-1",
          confirmationState: "pending",
          requiresConfirmation: true,
          source: { title: "Planning transcript" },
        },
      },
    ]);
    expect(getLatestPendingChatAction(loaded)).toMatchObject({
      kind: "confirm",
      pendingId: "pending-brain-1",
      title: "Add this source to the company brain?",
      description: "Planning transcript",
    });
  });

  it("never restores lossy task, calendar, email, or Notion approvals as actionable", () => {
    const lossyTypes = [
      "task_preview",
      "bulk_task_preview",
      "calendar_event_preview",
      "schedule_preview",
      "email_preview",
      "notion_page_preview",
    ] as const;

    for (const artifactType of lossyTypes) {
      const loaded = buildLoadedHomeChatMessages([
        {
          id: `server-${artifactType}`,
          role: "assistant",
          content: "Review this preview.",
          displayParts: [
            {
              type: "assistant_confirmation",
              pendingId: `pending-${artifactType}`,
              artifactType,
              toolName: `prepare-${artifactType}`,
              preview: {
                action:
                  artifactType === "notion_page_preview" ? "append" : "create",
                title: `Pending ${artifactType}`,
                requiresConfirmation: true,
              },
              confirmationState: "pending",
            },
          ],
          createdAt: "2026-07-29T20:00:00.000Z",
        },
      ]);

      expect(getLatestPendingChatAction(loaded)).toBeNull();
      expect(loaded[0]?.artifacts).toBeUndefined();
      expect(loaded[0]?.content).toBe(
        `Review this preview.\n\n${RESTORED_APPROVAL_REGENERATION_MESSAGE}`
      );
    }
  });

  it("persists pending CalDAV delete and booking approvals for the sync allowlist", () => {
    const persisted = buildPersistableHomeChatMessages(
      [
        {
          id: "assistant-booking",
          role: "assistant",
          content: "Here are the changes.",
          timestamp: 1,
          artifacts: [
            {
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
            },
            {
              id: "tool-cancel",
              type: "booking_action_preview",
              status: "complete",
              toolName: "prepareCancelBooking",
              data: {
                type: "booking_action_preview",
                action: "cancel",
                provider: "calendly",
                destructive: true,
                pendingId: "pending-cancel",
                requiresConfirmation: true,
                bookingTitle: "Intro with Jane",
              },
            },
            {
              id: "tool-link",
              type: "booking_action_preview",
              status: "complete",
              toolName: "prepareCreateSchedulingLink",
              data: {
                type: "booking_action_preview",
                action: "create_scheduling_link",
                provider: "calcom",
                destructive: false,
                pendingId: "pending-link",
                requiresConfirmation: true,
                eventTypeName: "30 Minute Intro",
              },
            },
          ],
        },
      ],
      {}
    );

    expect(persisted[0]?.displayParts).toEqual([
      {
        type: "assistant_confirmation",
        pendingId: "pending-delete",
        artifactType: "calendar_event_preview",
        toolName: "prepareDeleteCalendarEvent",
        preview: {
          action: "delete",
          title: "Dentist",
          destructive: true,
          requiresConfirmation: true,
        },
        confirmationState: "pending",
      },
      {
        type: "assistant_confirmation",
        pendingId: "pending-cancel",
        artifactType: "booking_action_preview",
        toolName: "prepareCancelBooking",
        preview: {
          action: "cancel",
          title: "Intro with Jane",
          destructive: true,
          requiresConfirmation: true,
        },
        confirmationState: "pending",
      },
      {
        type: "assistant_confirmation",
        pendingId: "pending-link",
        artifactType: "booking_action_preview",
        toolName: "prepareCreateSchedulingLink",
        preview: {
          action: "create_scheduling_link",
          title: "30 Minute Intro",
          requiresConfirmation: true,
        },
        confirmationState: "pending",
      },
    ]);
  });

  it("persists and reloads structured follow-up suggestions", () => {
    const persisted = buildPersistableHomeChatMessages(
      [
        {
          id: "assistant-1",
          role: "assistant",
          content: "Here is the recap.",
          timestamp: 1,
          followUpSuggestions: ["Draft a ticket", "Check Vercel"],
        },
      ],
      {}
    );

    expect(persisted).toEqual([
      {
        role: "assistant",
        content: "Here is the recap.",
        displayParts: [
          {
            type: "follow_up_suggestions",
            suggestions: ["Draft a ticket", "Check Vercel"],
          },
        ],
      },
    ]);

    const loaded = buildLoadedHomeChatMessages([
      {
        id: "msg-1",
        role: "assistant",
        content: "Here is the recap.",
        displayParts: persisted[0]?.displayParts,
        createdAt: "2026-08-22T20:00:00.000Z",
      },
    ]);

    expect(loaded[0]?.followUpSuggestions).toEqual([
      "Draft a ticket",
      "Check Vercel",
    ]);
  });
});

describe("Mac job cards across a reopen", () => {
  const messages: ChatMessage[] = [
    {
      id: "user-1",
      role: "user",
      content: "fix the upload test",
      timestamp: 1,
    },
    {
      id: "assistant-1",
      role: "assistant",
      content: "Claude is on it on your Mac.",
      timestamp: 2,
      artifacts: [
        {
          id: "call-1",
          type: "mac_agent_job",
          status: "complete",
          toolName: "delegateToAgent",
          data: {
            title: "Fix the upload test",
            started: true,
            jobId: "job-1",
            agent: "Claude Code",
            project: "desktop",
          },
        },
      ],
    },
  ];

  it("keeps the job each saved reply started, and puts it back on load", () => {
    const { messages: saved, macAgentJobAnchors } = buildPersistableHomeChat(
      messages,
      {}
    );
    expect(saved).toEqual([
      { role: "user", content: "fix the upload test" },
      { role: "assistant", content: "Claude is on it on your Mac." },
    ]);
    expect(macAgentJobAnchors).toHaveLength(1);

    const loaded = buildLoadedHomeChatMessages(
      saved.map((message, index) => ({
        id: `m${index}`,
        role: message.role,
        content: message.content,
        createdAt: "2026-11-12T10:00:00.000Z",
      })),
      macAgentJobAnchors
    );
    expect(loaded[0]?.artifacts).toBeUndefined();
    expect(loaded[1]?.artifacts).toEqual([
      {
        id: "restored-mac-job-job-1",
        type: "mac_agent_job",
        status: "complete",
        toolName: "delegateToAgent",
        data: {
          jobId: "job-1",
          agent: "Claude Code",
          project: "desktop",
          title: "Fix the upload test",
          restored: true,
        },
      },
    ]);

    // Saved again after the reopen: the restored card keeps its anchor.
    expect(buildPersistableHomeChat(loaded, {}).macAgentJobAnchors).toEqual(
      macAgentJobAnchors
    );
  });

  it("puts the card on the reply that started the job, not an earlier one with the same text", () => {
    const steer = "On it, Claude has it.";
    const chat: ChatMessage[] = [
      { id: "u1", role: "user", content: "also fix the lint", timestamp: 1 },
      { id: "a1", role: "assistant", content: steer, timestamp: 2 },
      { id: "u2", role: "user", content: "now open a PR", timestamp: 3 },
      {
        id: "a2",
        role: "assistant",
        content: steer,
        timestamp: 4,
        artifacts: [
          {
            id: "call-2",
            type: "mac_agent_job",
            status: "complete",
            toolName: "followUpAgentJob",
            data: { started: true, jobId: "job-2", agent: "Claude Code" },
          },
        ],
      },
    ];
    const { messages: saved, macAgentJobAnchors } = buildPersistableHomeChat(
      chat,
      {}
    );
    expect(macAgentJobAnchors.map((anchor) => anchor.assistantIndex)).toEqual([
      1,
    ]);
    const loaded = buildLoadedHomeChatMessages(
      saved.map((message, index) => ({
        id: `m${index}`,
        role: message.role,
        content: message.content,
        createdAt: "2026-11-12T10:00:00.000Z",
      })),
      macAgentJobAnchors
    );
    expect(loaded[1]?.artifacts).toBeUndefined();
    expect(loaded[3]?.artifacts?.map((artifact) => artifact.id)).toEqual([
      "restored-mac-job-job-2",
    ]);
  });

  it("loads as before without anchors", () => {
    const loaded = buildLoadedHomeChatMessages([
      {
        id: "m1",
        role: "assistant",
        content: "Claude is on it on your Mac.",
        createdAt: "2026-11-12T10:00:00.000Z",
      },
    ]);
    expect(loaded[0]?.artifacts).toBeUndefined();
  });
});
