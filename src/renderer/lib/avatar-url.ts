export function getSafeAvatarUrl(
  value: string | null | undefined
): string | null {
  const url = value?.trim();
  if (!url) return null;

  if (isKnownBrokenWorkOSAvatar(url)) {
    return null;
  }

  return url;
}

function isKnownBrokenWorkOSAvatar(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === "workoscdn.com" && parsed.pathname === "/";
  } catch {
    return false;
  }
}
