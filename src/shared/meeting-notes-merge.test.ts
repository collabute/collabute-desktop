import { describe, expect, it } from "bun:test";
import {
  MEETING_NOTES_MAX_BYTES,
  isMeetingNotesTooLarge,
  mergeNoteText,
  sameServerTimestamp,
  utf8ByteLength,
} from "./meeting-notes-merge";

describe("mergeNoteText", () => {
  it("keeps local when remote is empty", () => {
    expect(mergeNoteText({ local: "mine", remote: "", base: null })).toBe(
      "mine"
    );
    expect(mergeNoteText({ local: "mine", remote: "", base: "old" })).toBe(
      "mine"
    );
  });

  it("with an empty base treats all of remote as appended", () => {
    expect(
      mergeNoteText({ local: "Bob", remote: "Ask Bob about Q3", base: "" })
    ).toBe("Bob\n\nAsk Bob about Q3");
  });

  it("with an unknown base keeps both unless they are equal", () => {
    // Old local-only note vs an agent-created server note.
    expect(
      mergeNoteText({ local: "Bob", remote: "Ask Bob about Q3", base: null })
    ).toBe("Bob\n\nAsk Bob about Q3");
    expect(
      mergeNoteText({ local: "mine", remote: "mine\n\nagent", base: null })
    ).toBe("mine\n\nmine\n\nagent");
    expect(mergeNoteText({ local: "a\nb", remote: "b", base: null })).toBe(
      "a\nb\n\nb"
    );
    expect(mergeNoteText({ local: "same", remote: "same", base: null })).toBe(
      "same"
    );
  });

  it("appends only the remote's new suffix when remote grew from the base", () => {
    expect(
      mergeNoteText({
        local: "base edited locally",
        remote: "base\n\nagent append",
        base: "base",
      })
    ).toBe("base edited locally\n\nagent append");
  });

  it("keeps an append whose text already appears inside a local line", () => {
    expect(
      mergeNoteText({
        local: "Agenda\n- Follow up with Sam",
        remote: "Agenda\n\nFollow up with Sam",
        base: "Agenda",
      })
    ).toBe("Agenda\n- Follow up with Sam\n\nFollow up with Sam");
  });

  it("is idempotent when the same remote is merged again", () => {
    const remote = "Agenda\n\nFollow up with Sam";
    const once = mergeNoteText({
      local: "Agenda\n- Follow up with Sam",
      remote,
      base: "Agenda",
    });
    // Same base again (merge retried before the base advanced).
    expect(mergeNoteText({ local: once, remote, base: "Agenda" })).toBe(once);
    // Base advanced to the remote that was merged.
    expect(mergeNoteText({ local: once, remote, base: remote })).toBe(once);
  });

  it("keeps a local deletion when the remote did not change", () => {
    expect(mergeNoteText({ local: "a", remote: "a b", base: "a b" })).toBe("a");
  });

  it("takes remote when local did not change", () => {
    expect(mergeNoteText({ local: "a", remote: "a b", base: "a" })).toBe("a b");
  });

  it("keeps both when the remote was rewritten", () => {
    expect(
      mergeNoteText({ local: "mine", remote: "theirs", base: "other" })
    ).toBe("mine\n\ntheirs");
    expect(
      mergeNoteText({ local: "mine\n", remote: "theirs", base: "other" })
    ).toBe("mine\n\ntheirs");
    // A short local note is never swallowed by a remote that contains it.
    expect(
      mergeNoteText({ local: "Bob", remote: "Ask Bob", base: "other" })
    ).toBe("Bob\n\nAsk Bob");
  });
});

describe("meeting notes size", () => {
  it("counts UTF-8 bytes, not characters", () => {
    expect(utf8ByteLength("é")).toBe(2);
    expect(isMeetingNotesTooLarge("a".repeat(MEETING_NOTES_MAX_BYTES))).toBe(
      false
    );
    expect(
      isMeetingNotesTooLarge("é".repeat(MEETING_NOTES_MAX_BYTES / 2 + 1))
    ).toBe(true);
  });
});

describe("sameServerTimestamp", () => {
  it("compares instants to the millisecond", () => {
    expect(
      sameServerTimestamp(
        "2026-12-06T10:00:00.123Z",
        "2026-12-06T10:00:00.123Z"
      )
    ).toBe(true);
    expect(
      sameServerTimestamp(
        "2026-12-06T10:00:00.123Z",
        "2026-12-06T11:00:00.123+01:00"
      )
    ).toBe(true);
    expect(
      sameServerTimestamp(
        "2026-12-06T10:00:00.123Z",
        "2026-12-06T10:00:00.124Z"
      )
    ).toBe(false);
    expect(sameServerTimestamp(null, "2026-12-06T10:00:00.123Z")).toBe(false);
  });
});
