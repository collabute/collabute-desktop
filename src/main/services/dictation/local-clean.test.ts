import { describe, expect, it } from "bun:test";
import {
  countWords,
  dropLastClause,
  endsSentence,
  lastListItem,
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
    expect(clean("  a   lot\tof   space ")).toBe("A lot of space");
  });

  it("returns empty for empty input", () => {
    expect(clean("   ")).toBe("");
    expect(clean("\n")).toBe("");
  });
});

describe("localCleanDictation: lines and lists", () => {
  it("keeps a gateway list as it is", () => {
    const list =
      "Here's what we need:\n1. Milk\n2. Eggs, um, and bread\n- Cheese";
    expect(clean(list, { spokenLists: false })).toBe(
      "Here's what we need:\n1. Milk\n2. Eggs, and bread\n- Cheese"
    );
    expect(clean("Groceries:\n1. Milk\n2. Eggs")).toBe(
      "Groceries:\n1. Milk\n2. Eggs"
    );
  });

  it("keeps a leading line break and trims the spaces around lines", () => {
    expect(clean("\n2. bread  \n  3. jam", { sentenceStart: false })).toBe(
      "\n2. Bread\n3. Jam"
    );
    expect(clean("  \n\nthen we left")).toBe("\nThen we left");
  });

  it("keeps a blank line the model wrote, never adds one", () => {
    expect(clean("one\n\ntwo")).toBe("One\n\nTwo");
    expect(clean("ok\num\nfine")).toBe("Ok\nFine");
  });

  it("capitalises after a line break and a list marker", () => {
    expect(
      clean("we need\nmilk\n- eggs\n3) jam", { sentenceStart: false })
    ).toBe("we need\nMilk\n- Eggs\n3) Jam");
  });

  it("turns spoken numbers into a list", () => {
    expect(clean("number one buy milk number two call mom")).toBe(
      "1. Buy milk\n2. Call mom"
    );
    expect(
      clean(
        "we need three things, number one, milk, number 2 eggs number three um bread."
      )
    ).toBe("We need three things:\n1. Milk\n2. Eggs\n3. Bread.");
  });

  it("keeps a lead-in's sentence end and colons the rest", () => {
    expect(clean("Here's the plan. number one milk number two eggs")).toBe(
      "Here's the plan.\n1. Milk\n2. Eggs"
    );
    expect(clean("Ready? number one milk number two eggs")).toBe(
      "Ready?\n1. Milk\n2. Eggs"
    );
    expect(clean("we need; number one milk number two eggs")).toBe(
      "We need:\n1. Milk\n2. Eggs"
    );
  });

  it("lists spoken numbers even when the item starts with a word like priority", () => {
    expect(
      clean("number one priority is hiring number two is onboarding")
    ).toBe("1. Priority is hiring\n2. Is onboarding");
  });

  it("turns spoken bullet points into a list", () => {
    expect(
      clean("Notes: bullet point ship it bullet point tell the team")
    ).toBe("Notes:\n- Ship it\n- Tell the team");
  });

  it("carries a list on from the text before", () => {
    expect(
      clean("number three bread", { afterItem: 2, sentenceStart: false })
    ).toBe("3. Bread");
    expect(clean("bullet point jam", { afterItem: "-" })).toBe("- Jam");
    expect(clean("and number three bread", { afterItem: 2 })).toBe(
      "And number three bread"
    );
  });

  it("leaves numbers in ordinary sentences alone", () => {
    for (const prose of [
      "We were number one and they were number two last year",
      "He is number one",
      "I have two kids and three dogs",
      "number two then number three",
      "number one priority",
      "number one, number two",
      "the bullet point is fine",
    ]) {
      expect(clean(prose, { sentenceStart: false })).toBe(prose);
    }
  });

  it("makes no lists in code style or when told not to", () => {
    expect(clean("number one foo number two bar", { style: "code" })).toBe(
      "number one foo number two bar"
    );
    expect(clean("number one foo number two bar", { spokenLists: false })).toBe(
      "Number one foo number two bar"
    );
    expect(clean("x = 1\n  y = 2", { style: "code" })).toBe("x = 1\ny = 2");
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
    expect(dropLastClause("We need:\n1. Milk\n2. Eggs")).toBe(
      "We need:\n1. Milk"
    );
  });

  it("finds the last list item", () => {
    expect(lastListItem("We need:\n1. Milk\n2. Eggs")).toBe(2);
    expect(lastListItem("Notes:\n- Ship")).toBe("-");
    expect(lastListItem("Step 2. Done")).toBeUndefined();
  });

  it("knows a sentence end", () => {
    expect(endsSentence("We need:\n")).toBe(true);
    expect(endsSentence("We need:\n1.")).toBe(true);
    expect(endsSentence("1. Milk")).toBe(false);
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
