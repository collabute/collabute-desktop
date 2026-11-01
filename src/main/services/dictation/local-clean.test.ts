import { describe, expect, it } from "bun:test";
import {
  countWords,
  dropLastClause,
  endsSentence,
  localCleanDictation as clean,
  splitLeadingScratch,
} from "./local-clean";

describe("localCleanDictation: fillers", () => {
  it("drops standalone fillers", () => {
    expect(clean("so um I think uh we should go")).toBe(
      "So I think we should go"
    );
  });

  it("keeps one comma around a filler", () => {
    expect(clean("So, um, I think we should go.")).toBe(
      "So, I think we should go."
    );
  });

  it("keeps the sentence end a filler carried", () => {
    expect(clean("I think, um.")).toBe("I think.");
    expect(clean("Is it ready, uh?")).toBe("Is it ready?");
  });

  it("capitalises the word after a leading filler", () => {
    expect(clean("Um, we ship on Monday.")).toBe("We ship on Monday.");
  });

  it("drops filler variants and casing", () => {
    expect(clean("Hmm. Erm, okay then. UMM yes")).toBe("Okay then. Yes");
  });

  it("leaves words that only contain a filler", () => {
    expect(clean("the umbrella and the error and Uhura")).toBe(
      "The umbrella and the error and Uhura"
    );
  });

  it("drops Persian and Arabic hesitation sounds", () => {
    expect(clean("امم فردا جلسه داریم")).toBe("فردا جلسه داریم");
    expect(clean("أمم سأرسل الملف")).toBe("سأرسل الملف");
  });

  it("returns empty for filler-only speech", () => {
    expect(clean("um uh")).toBe("");
  });
});

describe("localCleanDictation: repeats", () => {
  it("collapses stuttered function words", () => {
    expect(clean("send the the file to to Sam")).toBe("Send the file to Sam");
    expect(clean("I I think so")).toBe("I think so");
  });

  it("keeps doubles that can be meant", () => {
    expect(clean("I like like it")).toBe("I like like it");
    expect(clean("I know that that works")).toBe("I know that that works");
    expect(clean("what it is is fine")).toBe("What it is is fine");
    expect(clean("he had had enough")).toBe("He had had enough");
    expect(clean("it was very very good")).toBe("It was very very good");
    expect(clean("I told you you were right")).toBe(
      "I told you you were right"
    );
  });

  it("keeps a repeat split by punctuation", () => {
    expect(clean("pick a, a red one")).toBe("Pick a, a red one");
  });

  it("collapses Persian stutters", () => {
    expect(clean("من و و تو")).toBe("من و تو");
  });
});

describe("localCleanDictation: scratch that", () => {
  it("removes the clause before it", () => {
    expect(clean("I'll come at five, scratch that, at six")).toBe("At six");
  });

  it("removes the previous sentence only", () => {
    expect(
      clean("Notes are ready. Ship it today. Scratch that. Ship it Monday.")
    ).toBe("Notes are ready. Ship it Monday.");
  });

  it("can end the text", () => {
    expect(clean("Notes are ready. We ship today, scratch that.")).toBe(
      "Notes are ready."
    );
  });

  it("leaves 'scratch that' used as words", () => {
    expect(clean("don't scratch that table")).toBe("Don't scratch that table");
  });
});

describe("localCleanDictation: corrections", () => {
  it("replaces the words before 'no wait'", () => {
    expect(clean("let's meet on Tuesday, no wait, Wednesday.")).toBe(
      "Let's meet on Wednesday."
    );
    expect(clean("call me at 5 pm, no, wait, 6 pm")).toBe("Call me at 6 pm");
  });

  it("replaces the words before 'I mean'", () => {
    expect(clean("send it to John, I mean, Jane")).toBe("Send it to Jane");
    expect(clean("I want the blue one, I mean, the red one.")).toBe(
      "I want the red one."
    );
  });

  it("keeps the rest of the sentence after the correction", () => {
    expect(clean("book Friday, no wait, Saturday, for the offsite")).toBe(
      "Book Saturday, for the offsite"
    );
  });

  it("leaves 'I mean' as a discourse marker", () => {
    expect(clean("It's fine, I mean, it works.")).toBe(
      "It's fine, I mean, it works."
    );
    expect(clean("I mean, it's great")).toBe("I mean, it's great");
    expect(clean("you know I mean it")).toBe("You know I mean it");
  });

  it("leaves 'no wait' as words", () => {
    expect(clean("there's no wait at the clinic")).toBe(
      "There's no wait at the clinic"
    );
  });

  it("does not drop a whole short clause", () => {
    expect(clean("John, I mean, Jane")).toBe("John, I mean, Jane");
  });

  it("does not replace with a long phrase", () => {
    expect(clean("we go Monday, no wait, we should go on a later day")).toBe(
      "We go Monday, no wait, we should go on a later day"
    );
  });
});

describe("localCleanDictation: spacing and case", () => {
  it("fixes spaces before punctuation", () => {
    expect(clean("hello , world . how are you ?")).toBe(
      "Hello, world. How are you?"
    );
  });

  it("fixes Persian and Arabic punctuation spacing", () => {
    expect(clean("سلام ، خوبی ؟")).toBe("سلام، خوبی؟");
  });

  it("capitalises sentence starts and a lone i", () => {
    expect(clean("hello there. i'm here! and i think so")).toBe(
      "Hello there. I'm here! And I think so"
    );
  });

  it("leaves mixed-case words alone", () => {
    expect(clean("iPhone is out. eBay too")).toBe("iPhone is out. eBay too");
  });

  it("does not capitalise after an abbreviation", () => {
    expect(clean("bring snacks, e.g. chips")).toBe("Bring snacks, e.g. chips");
  });

  it("does not capitalise a segment that continues a sentence", () => {
    expect(clean("and then we left", { sentenceStart: false })).toBe(
      "and then we left"
    );
  });

  it("skips capitalisation in code style", () => {
    expect(clean("um run npm install . then i commit", { style: "code" })).toBe(
      "run npm install . then i commit"
    );
  });

  it("collapses whitespace", () => {
    expect(clean("  a   lot\nof   space ")).toBe("A lot of space");
  });

  it("returns empty for empty input", () => {
    expect(clean("   ")).toBe("");
  });
});

describe("helpers", () => {
  it("splits a leading scratch that", () => {
    expect(splitLeadingScratch("Scratch that. Ship Monday.")).toEqual({
      scratch: true,
      rest: "Ship Monday.",
    });
    expect(splitLeadingScratch("Ship Monday.")).toEqual({
      scratch: false,
      rest: "Ship Monday.",
    });
  });

  it("drops the last clause", () => {
    expect(dropLastClause("Notes are ready. Ship today.")).toBe(
      "Notes are ready."
    );
    expect(dropLastClause("Ship today")).toBe("");
    expect(dropLastClause("Ready, ship today,")).toBe("Ready");
  });

  it("knows a sentence end", () => {
    expect(endsSentence("Done.")).toBe(true);
    expect(endsSentence("Done")).toBe(false);
    expect(endsSentence("like e.g.")).toBe(false);
    expect(endsSentence("")).toBe(true);
    expect(endsSentence("آماده؟")).toBe(true);
  });

  it("counts words", () => {
    expect(countWords("  one two  three ")).toBe(3);
  });
});
