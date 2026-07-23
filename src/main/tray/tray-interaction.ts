/**
 * macOS renders an attached Tray context menu as the tray interaction surface.
 * Dispatching the click to the app as well would open the retired custom
 * popover on top of that native menu.
 */
export function shouldDispatchTrayPress(platform = process.platform): boolean {
  return platform !== "darwin";
}
