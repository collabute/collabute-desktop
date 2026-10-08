/**
 * osascript checks in with LaunchServices as a Foreground app under our bundle
 * id the moment it sends an Apple Event. The Dock then shows each run as a
 * second Collabute icon, so polling every few seconds keeps adding tiles.
 * Switching the process to the Prohibited activation policy first keeps it
 * BackgroundOnly, which the Dock ignores. Automation and Accessibility grants
 * are unchanged because osascript still runs on Collabute's behalf.
 */
const BACKGROUND_PREAMBLE = [
  'use framework "AppKit"',
  "use scripting additions",
  "current application's NSApplication's sharedApplication()'s setActivationPolicy:(current application's NSApplicationActivationPolicyProhibited)",
];

export function backgroundOsascriptArgs(script: string): string[] {
  return [...BACKGROUND_PREAMBLE, script].flatMap((line) => ["-e", line]);
}
