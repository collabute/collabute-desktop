import { execFile } from "node:child_process";
import type { VoiceTurnContext } from "../../../shared/voice-agent";

/**
 * Name of the app in front when the user spoke. Uses lsappinfo, which needs
 * no extra permission; window titles and selected text come later via AX.
 */
export function captureVoiceContext(): Promise<VoiceTurnContext> {
  if (process.platform !== "darwin") return Promise.resolve({});
  return new Promise((resolve) => {
    execFile(
      "/bin/sh",
      ["-c", 'lsappinfo info -only name "$(lsappinfo front)"'],
      { timeout: 500 },
      (error, stdout) => {
        if (error) return resolve({});
        const appName = parseLsappinfoName(stdout);
        resolve(appName && appName !== "Collabute" ? { appName } : {});
      }
    );
  });
}

/** `"Mail" ASN:0x0-0x34034: …` (or `"LSDisplayName"="Mail"`) → `Mail`. */
export function parseLsappinfoName(output: string): string | undefined {
  const match =
    output.match(/^\s*"([^"]+)"\s+ASN:/m) ??
    output.match(/"LSDisplayName"\s*=\s*"([^"]+)"/i);
  return match?.[1]?.trim() || undefined;
}
