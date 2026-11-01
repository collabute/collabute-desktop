/**
 * Three things to ask Flow first, picked from the role the person gave
 * during onboarding. Preset roles are stored in English; custom roles are
 * matched by the words they contain.
 */
export function firstAsksForRole(role: string | null | undefined): string[] {
  const value = role?.trim().toLowerCase() ?? "";

  if (/engineer|developer|cto|devops|programmer/.test(value)) {
    return [
      "What’s waiting on my review?",
      "Open a Linear ticket for the bug I describe next.",
      "Start a coding task on this Mac to fix a failing test.",
    ];
  }

  if (/product|designer|design|pm\b/.test(value)) {
    return [
      "Draft a Linear ticket from what I say next.",
      "What was decided in my last meeting?",
      "What did I miss in Slack since yesterday?",
    ];
  }

  if (/ceo|founder|owner|director|head|lead|manager/.test(value)) {
    return [
      "What did I miss in Slack since yesterday?",
      "Prep me for my next meeting.",
      "Draft a short update for the team on this week.",
    ];
  }

  return [
    "What did I miss since yesterday?",
    "Prep me for my next meeting.",
    "Draft a reply to the last message I got.",
  ];
}
