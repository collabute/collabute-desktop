import type { LinearTeam } from "@shared/types";

export type LinearTeamOption = {
  /** Value submitted to POST /api/linear/teams/default */
  value: string;
  label: string;
};

export function toLinearTeamOptions(teams: LinearTeam[]): LinearTeamOption[] {
  return teams.map((team) => ({
    value: team.teamId ?? team.id,
    label: `${team.name} (${team.key})`,
  }));
}
