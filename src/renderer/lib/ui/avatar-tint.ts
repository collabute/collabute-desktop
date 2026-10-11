/** Soft tints from the brand palette; initials stay dark on every one. */
const AVATAR_TINTS = ["#d8ccf7", "#cde9d6", "#f6e3c8", "#cfe0f2", "#f2d4df"];

export const AVATAR_TINT_INK = "#2b2333";

/** Stable tint for a person, keyed by email or name. */
export function avatarTint(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
}
