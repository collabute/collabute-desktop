import { describe, expect, it } from "bun:test";
import {
  MEETING_NOTES_MAX_BYTES,
  isMeetingNotesTooLarge,
  mergeNoteText,
  sameServerTimestamp,
  utf8ByteLength,
} from "./meeting-notes-merge";

describe("mergeNoteText", () => {
  it("keeps local when remote is empty or already inside local", () => {
    expect(mergeNoteText({ local: "mine", remote: "", base: null })).toBe(
      "mine"
    );
    expect(
      mergeNoteText({
        local: "intro\nagent line",
        remote: "agent line",
        base: null,
      })
    ).toBe("intro\nagent line");
  });

  it("takes remote when local is already inside it", () => {
    expect(
      mergeNoteText({ local: "mine", remote: "mine\n\nagent", base: null })
    ).toBe("mine\n\nagent");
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

  it("does not add the suffix twice", () => {
    expect(
      mergeNoteText({
        local: "base edited\n\nagent append",
        remote: "base\n\nagent append",
        base: "base",
      })
    ).toBe("base edited\n\nagent append");
  });

  it("keeps a local deletion when the remote did not change", () => {
    expect(mergeNoteText({ local: "a", remote: "a b", base: "a b" })).toBe("a");
  });

  it("takes remote when local did not change", () => {
    expect(mergeNoteText({ local: "a", remote: "a b", base: "a" })).toBe("a b");
  });

  it("keeps both texts when neither contains the other", () => {
    expect(mergeNoteText({ local: "mine", remote: "theirs", base: null })).toBe(
      "mine\n\ntheirs"
    );
    expect(
      mergeNoteText({ local: "mine\n", remote: "theirs", base: "other" })
    ).toBe("mine\n\ntheirs");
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
