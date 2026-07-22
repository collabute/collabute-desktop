import { describe, expect, it } from "bun:test";
import type { ProactiveCard } from "@shared/types";
import { getMorningBriefingCardTitle } from "./morning-briefing-card-title";

describe("getMorningBriefingCardTitle", () => {
  it("keeps the actionable title instead of replacing it with the project name", () => {
    const card = {
      title: "Collabute: 79 unattended tasks need triage",
      richContent: {
        projectTask: {
          projectName: "Collabute",
        },
      },
    } as ProactiveCard;

    expect(getMorningBriefingCardTitle(card)).toBe(
      "Collabute: 79 unattended tasks need triage"
    );
  });
});
