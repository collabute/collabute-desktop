import { describe, expect, it } from "bun:test";
import type { LinearTeamMember } from "../../shared/types";
import {
  buildLinearMemberDirectoryContext,
  shouldAttachLinearMemberContext,
} from "./linear-member-chat-context";

const ACTIVE_MEMBER: LinearTeamMember = {
  id: "1",
  name: "Sadi Rahimi",
  displayName: "Sadi",
  email: "sadi@collabute.com",
  active: true,
  externalId: "usr_sadi",
};

describe("shouldAttachLinearMemberContext", () => {
  it("enables member context for task mutation prompts", () => {
    expect(
      shouldAttachLinearMemberContext("wanna bulk create few tasks on linear")
    ).toBe(true);
    expect(
      shouldAttachLinearMemberContext(
        "1. create a plan for marketing incentives (assign to sadi)"
      )
    ).toBe(true);
    expect(shouldAttachLinearMemberContext("assign ENG-42 to behrooz")).toBe(
      true
    );
  });

  it("skips member context for non-mutation prompts", () => {
    expect(
      shouldAttachLinearMemberContext("what happened in yesterday's meeting?")
    ).toBe(false);
    expect(shouldAttachLinearMemberContext("hey")).toBe(false);
  });
});

describe("buildLinearMemberDirectoryContext", () => {
  it("formats active members into a compact directory", () => {
    const context = buildLinearMemberDirectoryContext([
      ACTIVE_MEMBER,
      {
        id: "2",
        name: "Behrooz Evans",
        email: "behrooz@collabute.com",
        active: true,
        externalId: "usr_behrooz",
      },
    ]);

    expect(context).toContain("[linear_member_directory]");
    expect(context.toLowerCase()).toContain(
      "use that member's email for assigneeemail"
    );
    expect(context).toContain("- Behrooz Evans <behrooz@collabute.com>");
    expect(context).toContain(
      "- Sadi <sadi@collabute.com> | also: Sadi Rahimi"
    );
  });

  it("filters inactive members and returns empty string when nothing is usable", () => {
    expect(
      buildLinearMemberDirectoryContext([
        {
          id: "3",
          name: "Former Teammate",
          email: "former@collabute.com",
          active: false,
        },
      ])
    ).toBe("");
  });
});
