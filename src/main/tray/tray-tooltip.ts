/**
 * The tray icon's resting tooltip. On Windows it is the app's own name, so a
 * test build installed next to Collabute reads "Collabute Dev". macOS keeps
 * "Collabute".
 */
export function idleTrayTooltip(
  platform: NodeJS.Platform,
  productName: string
): string {
  return platform === "darwin" ? "Collabute" : productName || "Collabute";
}
