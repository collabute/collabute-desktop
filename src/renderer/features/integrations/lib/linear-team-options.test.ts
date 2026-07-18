import { describe, expect, it } from "bun:test";
import type { LinearTeam } from "@shared/types";
import { toLinearTeamOptions } from "./linear-team-options";

// The gateway returns teams as { id, teamId, name, key } where `id` is the
// gateway's internal linear_teams row id (cuid) and `teamId` is the Linear
// team UUID. POST /api/linear/teams/default matches on the Linear UUID, so
// the option value MUST be teamId — sending the row id 400s with
// "Linear team not found" and the default team never persists.
describe("toLinearTeamOptions", () => {
  const gatewayTeam: LinearTeam = {
    id: "bjaczbrxr2hzhhlm6enit8sc",
    teamId: "3f8f61be-6a58-4dd2-91f1-6d2f6f5f2f11",
    name: "Collabute",
    key: "COL",
  };

  it("uses the Linear team UUID (teamId) as the option value, never the gateway row id", () => {
    const [option] = toLinearTeamOptions([gatewayTeam]);

    expect(option.value).toBe("3f8f61be-6a58-4dd2-91f1-6d2f6f5f2f11");
    expect(option.value).not.toBe("bjaczbrxr2hzhhlm6enit8sc");
  });

  it("falls back to id when teamId is absent (legacy gateway response)", () => {
    const legacy = {
      id: "3f8f61be-6a58-4dd2-91f1-6d2f6f5f2f11",
      name: "Collabute",
      key: "COL",
    } as LinearTeam;

    const [option] = toLinearTeamOptions([legacy]);

    expect(option.value).toBe("3f8f61be-6a58-4dd2-91f1-6d2f6f5f2f11");
  });

  it("labels options as 'Name (KEY)'", () => {
    const [option] = toLinearTeamOptions([gatewayTeam]);

    expect(option.label).toBe("Collabute (COL)");
  });
});
