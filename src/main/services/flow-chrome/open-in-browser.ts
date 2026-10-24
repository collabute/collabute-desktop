import { execFile } from "node:child_process";
import { shell } from "electron";
import { parseDefaultBrowser } from "./default-browser";

function defaultBrowser(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "defaults",
      ["read", "com.apple.LaunchServices/com.apple.launchservices.secure", "LSHandlers"],
      (error, stdout) => resolve(error ? null : parseDefaultBrowser(stdout))
    );
  });
}

/**
 * Opens a URL in the user's browser, where Flow in Chrome lives (any
 * Chromium browser: Chrome, Arc, Brave, Edge, Aside…). Web pages go through
 * the default handler; an extension page or no URL (bring the browser up)
 * goes to the default browser by bundle id.
 */
export async function openInBrowser(url?: string): Promise<void> {
  if (url && /^https?:/i.test(url)) {
    await shell.openExternal(url);
    return;
  }
  const browser = (await defaultBrowser()) ?? "com.google.Chrome";
  await new Promise<void>((resolve, reject) => {
    execFile("open", ["-b", browser, ...(url ? [url] : [])], (error) =>
      error ? reject(new Error(`Couldn't open ${browser}.`)) : resolve()
    );
  });
}
