import { execFile } from "node:child_process";
import { shell } from "electron";

const CHROME_BUNDLE_ID = "com.google.Chrome";

/**
 * Opens a URL in Google Chrome, where Flow in Chrome lives, rather than the
 * default browser. No URL just opens (or focuses) Chrome. Without Chrome,
 * a web URL falls back to the default browser.
 */
export function openInChrome(url?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile("open", ["-b", CHROME_BUNDLE_ID, ...(url ? [url] : [])], (error) => {
      if (!error) {
        resolve();
        return;
      }
      if (url && /^https?:/i.test(url)) {
        shell.openExternal(url).then(resolve, reject);
        return;
      }
      reject(new Error("Google Chrome isn't installed."));
    });
  });
}
