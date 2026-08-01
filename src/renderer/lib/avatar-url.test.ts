import { describe, expect, it } from "bun:test";
import { getSafeAvatarUrl } from "./avatar-url";

describe("getSafeAvatarUrl", () => {
  it("keeps WorkOS CDN profile image URLs that include an image path", () => {
    const avatarUrl =
      "https://workoscdn.com/images/v1/users/user_123/profile-picture.png";

    expect(getSafeAvatarUrl(avatarUrl)).toBe(avatarUrl);
  });

  it("rejects the broken bare WorkOS CDN origin", () => {
    expect(getSafeAvatarUrl("https://workoscdn.com")).toBeNull();
    expect(getSafeAvatarUrl("https://workoscdn.com/")).toBeNull();
  });

  it("returns null for empty values and trims usable URLs", () => {
    expect(getSafeAvatarUrl(null)).toBeNull();
    expect(getSafeAvatarUrl("   ")).toBeNull();
    expect(getSafeAvatarUrl("  https://example.com/avatar.png  ")).toBe(
      "https://example.com/avatar.png"
    );
  });
});
