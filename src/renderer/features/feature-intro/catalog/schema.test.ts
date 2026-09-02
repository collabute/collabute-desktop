import { describe, expect, it } from "bun:test";
import {
  isFeatureIntro,
  validateFeatureIntro,
  type FeatureIntro,
} from "./schema";

const numbered: FeatureIntro = {
  id: "2026.34-automations",
  version: "2026.34.0",
  title: "Introducing Automations",
  description: "Trigger on events or schedules.",
  railStyle: "numbered-features",
  eyebrow: "Key features",
  items: [
    {
      title: "Event-based triggers",
      description: "Start from Slack or GitHub.",
      image: "2026.34-automations-1.png",
    },
  ],
};

const bullets: FeatureIntro = {
  id: "2026.35-inbox",
  version: "2026.35.0",
  title: "Inbox",
  description: "One place for follow-ups.",
  railStyle: "bullets",
  image: "2026.35-inbox.png",
  items: [
    {
      title: "Mentions",
      description: "See who needs you.",
      image: "2026.35-inbox.png",
    },
  ],
};

const titleOnly: FeatureIntro = {
  id: "2026.36-search",
  version: "2026.36.0",
  title: "Faster search",
  description: "Find meetings by what was said.",
  railStyle: "title-description",
  image: "2026.36-search.png",
};

describe("validateFeatureIntro", () => {
  it("accepts each rail style", () => {
    expect(isFeatureIntro(numbered)).toBe(true);
    expect(isFeatureIntro(bullets)).toBe(true);
    expect(isFeatureIntro(titleOnly)).toBe(true);
  });

  it("rejects numbered-features without items", () => {
    expect(validateFeatureIntro({ ...numbered, items: undefined })).toContain(
      "numbered-features requires items"
    );
  });

  it("rejects title-description without image", () => {
    expect(validateFeatureIntro({ ...titleOnly, image: undefined })).toContain(
      "title-description requires image"
    );
  });

  it("rejects an invalid rail style", () => {
    expect(
      validateFeatureIntro({ ...titleOnly, railStyle: "carousel" })
    ).toContain("railStyle is invalid");
  });
});
