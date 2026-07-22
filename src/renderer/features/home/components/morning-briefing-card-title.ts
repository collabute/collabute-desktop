import type { ProactiveCard } from "@shared/types";

export function getMorningBriefingCardTitle(card: ProactiveCard): string {
  return card.title.replace(/\s+/g, " ").trim();
}
