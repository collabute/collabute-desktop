import type { ReferralGift, ReferralGiftState } from "./types";

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function wholeNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/** Reads GET /api/referral/gift, dropping anything malformed. */
export function parseReferralGiftState(value: unknown): ReferralGiftState | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;

  const gifts: ReferralGift[] = [];
  for (const item of Array.isArray(record.gifts) ? record.gifts : []) {
    if (!item || typeof item !== "object") continue;
    const gift = item as Record<string, unknown>;
    const id = text(gift.id);
    const grantedAt = text(gift.grantedAt);
    if (!id || !grantedAt || (gift.role !== "referrer" && gift.role !== "referred")) continue;
    gifts.push({ id, role: gift.role, friendName: text(gift.friendName), grantedAt });
  }

  let progress: ReferralGiftState["progress"] = null;
  if (record.progress && typeof record.progress === "object") {
    const raw = record.progress as Record<string, unknown>;
    const goal = wholeNumber(raw.goal);
    if (goal > 0) {
      progress = {
        wordsTotal: Math.min(wholeNumber(raw.wordsTotal), goal),
        goal,
        friendName: text(raw.friendName),
      };
    }
  }

  return { gifts, progress };
}
