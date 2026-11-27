import { describe, expect, it } from "bun:test";
import type { DetectedAction } from "../types";
import {
  actionIdsToDismiss,
  dedupeDetectedActions,
  groupDuplicateActions,
  normalizeActionTitle,
} from "./detected-action-dedupe";

function action(
  overrides: Partial<DetectedAction> & Pick<DetectedAction, "id">
): DetectedAction {
  return {
    meetingId: "m1",
    intent: "COMMITMENT",
    confidence: 0.9,
    routing: "DIRECT",
    status: "PENDING",
    span: { segmentId: null, startTime: null, endTime: null, quote: "quote" },
    proposal: { kind: "CREATE_TASK", title: "Send the deck" },
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("normalizeActionTitle", () => {
  it("lowercases, strips punctuation and collapses whitespace", () => {
    expect(normalizeActionTitle("  Send   the deck, to Ana!  ")).toBe(
      "send the deck to ana"
    );
    expect(normalizeActionTitle("Café — résumé?")).toBe("café résumé");
    expect(normalizeActionTitle(null)).toBe("");
  });
});

describe("dedupeDetectedActions", () => {
  it("collapses same intent + normalized title and keeps the earliest", () => {
    const result = dedupeDetectedActions([
      action({ id: "b", createdAt: "2026-01-01T00:00:05.000Z" }),
      action({
        id: "a",
        createdAt: "2026-01-01T00:00:01.000Z",
        proposal: { kind: "CREATE_TASK", title: "send the DECK." },
      }),
      action({ id: "c", createdAt: "2026-01-01T00:00:09.000Z" }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["a"]);
  });

  it("keeps different intents and different titles apart", () => {
    const result = dedupeDetectedActions([
      action({ id: "a" }),
      action({ id: "b", intent: "FOLLOW_UP" }),
      action({
        id: "c",
        proposal: { kind: "CREATE_TASK", title: "Book the room" },
      }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps different proposal kinds apart", () => {
    const result = dedupeDetectedActions([
      action({ id: "task" }),
      action({
        id: "note",
        proposal: { kind: "SAVE_NOTE", title: "Send the deck" },
      }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["task", "note"]);
  });

  it("lets a pending duplicate beat an earlier dismissed one", () => {
    const result = dedupeDetectedActions([
      action({
        id: "dismissed",
        status: "DISMISSED",
        createdAt: "2026-01-01T00:00:01.000Z",
      }),
      action({ id: "pending", createdAt: "2026-01-01T00:00:05.000Z" }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["pending"]);
  });

  it("represents a fully dismissed group by its earliest member", () => {
    const result = dedupeDetectedActions([
      action({
        id: "late",
        status: "DISMISSED",
        createdAt: "2026-01-01T00:00:05.000Z",
      }),
      action({
        id: "early",
        status: "DISMISSED",
        createdAt: "2026-01-01T00:00:01.000Z",
      }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["early"]);
  });

  it("never collapses untitled actions", () => {
    const result = dedupeDetectedActions([
      action({ id: "a", proposal: { kind: "CREATE_TASK", title: "" } }),
      action({ id: "b", proposal: { kind: "CREATE_TASK", title: "?!" } }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("prefers a duplicate that was already acted on", () => {
    const result = dedupeDetectedActions([
      action({ id: "early", createdAt: "2026-01-01T00:00:01.000Z" }),
      action({
        id: "done",
        status: "EXECUTED",
        createdAt: "2026-01-01T00:00:05.000Z",
      }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["done"]);
  });

  it("keeps input order for ties and unparseable timestamps", () => {
    const result = dedupeDetectedActions([
      action({ id: "first" }),
      action({ id: "second" }),
      action({ id: "bad", createdAt: "not a date" }),
    ]);
    expect(result.map((item) => item.id)).toEqual(["first"]);
  });
});

describe("groupDuplicateActions", () => {
  it("returns every member, earliest first, in first-seen group order", () => {
    const groups = groupDuplicateActions([
      action({
        id: "other",
        proposal: { kind: "CREATE_TASK", title: "Book the room" },
      }),
      action({ id: "late", createdAt: "2026-01-01T00:00:09.000Z" }),
      action({ id: "early", createdAt: "2026-01-01T00:00:01.000Z" }),
    ]);
    expect(groups.map((group) => group.primary.id)).toEqual([
      "other",
      "early",
    ]);
    expect(groups[1]!.members.map((member) => member.id)).toEqual([
      "early",
      "late",
    ]);
  });
});

describe("actionIdsToDismiss", () => {
  it("dismisses the shown action and every pending duplicate", () => {
    const [group] = groupDuplicateActions([
      action({ id: "a", createdAt: "2026-01-01T00:00:01.000Z" }),
      action({ id: "b", createdAt: "2026-01-01T00:00:02.000Z" }),
      action({
        id: "c",
        status: "DISMISSED",
        createdAt: "2026-01-01T00:00:03.000Z",
      }),
      action({ id: "d", createdAt: "2026-01-01T00:00:04.000Z" }),
    ]);
    expect(group!.primary.id).toBe("a");
    expect(actionIdsToDismiss(group!)).toEqual(["a", "b", "d"]);
  });
});
