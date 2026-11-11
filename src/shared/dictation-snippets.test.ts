import { describe, expect, it } from "bun:test";
import {
  applyDictationSnippets,
  DICTATION_SNIPPET_CUE_CHARS,
  DICTATION_SNIPPET_TEXT_CHARS,
  DICTATION_SNIPPETS_LIMIT,
  parseDictationSnippets,
  type DictationSnippet,
} from "./dictation-snippets";

function snippet(cue: string, text: string, id = cue): DictationSnippet {
  return { id, cue, text };
}

const CALENDAR = snippet("my calendar link", "https://cal.com/behrooz");

describe("applyDictationSnippets", () => {
  it("replaces the cue ignoring case", () => {
    expect(applyDictationSnippets("Here is My Calendar Link for you", [CALENDAR])).toBe(
      "Here is https://cal.com/behrooz for you"
    );
  });

  it("tolerates punctuation clean-up adds around and between the cue's words", () => {
    expect(applyDictationSnippets("Book a time: my calendar, link", [CALENDAR])).toBe(
      "Book a time: https://cal.com/behrooz"
    );
    expect(applyDictationSnippets("(My calendar link.)", [CALENDAR])).toBe(
      "(https://cal.com/behrooz.)"
    );
    expect(applyDictationSnippets("my calendar-link", [CALENDAR])).toBe(
      "https://cal.com/behrooz"
    );
  });

  it("keeps trailing punctuation unless the snippet ends a sentence itself", () => {
    expect(applyDictationSnippets("Use my calendar link.", [CALENDAR])).toBe(
      "Use https://cal.com/behrooz."
    );
    const intro = snippet("my intro", "Hi, I'm Behrooz.\nI build Collabute.");
    expect(applyDictationSnippets("Hello. My intro.", [intro])).toBe(
      "Hello. Hi, I'm Behrooz.\nI build Collabute."
    );
  });

  it("inserts multi-line text exactly", () => {
    const address = snippet("my address", "1 Main St\nApt 2\n\nLondon $1");
    expect(applyDictationSnippets("Send it to my address, thanks", [address])).toBe(
      "Send it to 1 Main St\nApt 2\n\nLondon $1, thanks"
    );
  });

  it("replaces a cue inside a list line", () => {
    expect(applyDictationSnippets("Links:\n1. My calendar link\n2. Notes", [CALENDAR])).toBe(
      "Links:\n1. https://cal.com/behrooz\n2. Notes"
    );
  });

  it("never matches inside a longer word", () => {
    const sig = snippet("sig", "— Behrooz");
    expect(applyDictationSnippets("A signal and a design, sig", [sig])).toBe(
      "A signal and a design, — Behrooz"
    );
    expect(applyDictationSnippets("my calendar linkage", [CALENDAR])).toBe(
      "my calendar linkage"
    );
    expect(applyDictationSnippets("use my_calendar_link", [CALENDAR])).toBe(
      "use my_calendar_link"
    );
    const site = snippet("my site", "https://behrooz.dev");
    expect(applyDictationSnippets("visit my.site.com", [site])).toBe("visit my.site.com");
    expect(applyDictationSnippets("open notes.my site", [site])).toBe("open notes.my site");
    expect(applyDictationSnippets("See my site.", [site])).toBe("See https://behrooz.dev.");
  });

  it("never matches across a sentence or line break", () => {
    const thanks = snippet("thank you", "Thanks so much!");
    for (const text of ["I said thank. You know", "thank! You", "thank?\nyou", "thank\nyou", "thank… you"]) {
      expect(applyDictationSnippets(text, [thanks])).toBe(text);
    }
    expect(applyDictationSnippets("Thank, you.", [thanks])).toBe("Thanks so much!");
  });

  it("matches a Persian cue, including one with a half-space", () => {
    const link = snippet("لینک تقویم", "https://cal.com/behrooz");
    expect(applyDictationSnippets("این لینک تقویم من است", [link])).toBe(
      "این https://cal.com/behrooz من است"
    );
    const want = snippet("می‌خواهم", "X");
    expect(applyDictationSnippets("من می‌خواهم بروم", [want])).toBe("من X بروم");
    expect(applyDictationSnippets("نمی‌خواهم", [snippet("خواهم", "X")])).toBe("نمی‌خواهم");
  });

  it("replaces several snippets and a repeated cue in one pass", () => {
    const snippets = [
      CALENDAR,
      snippet("my calendar", "CAL"),
      snippet("my email", "me@collabute.ai"),
      snippet("cal", "my email"),
    ];
    expect(
      applyDictationSnippets(
        "My email, my calendar link, my calendar, cal, and my email again",
        snippets
      )
    ).toBe(
      "me@collabute.ai, https://cal.com/behrooz, CAL, my email, and me@collabute.ai again"
    );
  });

  it("leaves text without snippets alone", () => {
    expect(applyDictationSnippets("Nothing here.", [])).toBe("Nothing here.");
    expect(applyDictationSnippets("", [CALENDAR])).toBe("");
  });
});

describe("parseDictationSnippets", () => {
  it("drops bad, empty and duplicate entries", () => {
    expect(
      parseDictationSnippets([
        null,
        { id: "a", cue: "  My   Calendar Link ", text: "  https://cal.com/a\nsee you  \n" },
        { id: "b", cue: "my calendar, link", text: "dup" },
        { id: "c", cue: "...", text: "no words" },
        { id: "d", cue: "empty", text: "   " },
        { id: "", cue: "no id", text: "x" },
        { id: "e", cue: 1, text: "x" },
      ])
    ).toEqual([{ id: "a", cue: "My Calendar Link", text: "https://cal.com/a\nsee you" }]);
    expect(parseDictationSnippets("nope")).toEqual([]);
  });

  it("caps the list, the cue and the text", () => {
    const many = Array.from({ length: DICTATION_SNIPPETS_LIMIT + 5 }, (_, index) => ({
      id: `id-${index}`,
      cue: `cue ${index}`,
      text: "x".repeat(DICTATION_SNIPPET_TEXT_CHARS + 10),
    }));
    many[0].cue = "c".repeat(DICTATION_SNIPPET_CUE_CHARS + 10);
    const parsed = parseDictationSnippets(many);
    expect(parsed).toHaveLength(DICTATION_SNIPPETS_LIMIT);
    expect(parsed[0].cue).toHaveLength(DICTATION_SNIPPET_CUE_CHARS);
    expect(parsed[1].text).toHaveLength(DICTATION_SNIPPET_TEXT_CHARS);
  });
});
