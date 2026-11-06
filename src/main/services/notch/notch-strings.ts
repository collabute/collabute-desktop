import { tMain } from "../../i18n";

/**
 * Words the Mac helper draws on its own, in the app's language. The helper
 * keeps English for any it isn't sent.
 */
export interface NotchStrings {
  /** A recipient mark on a letter. To is unmarked today; sent for later use. */
  to: string;
  cc: string;
  bcc: string;
  /** While Flow listens and nothing has been heard yet. */
  listening: string;
  /** While Flow works and has no status line. */
  working: string;
}

export function notchStrings(): NotchStrings {
  return {
    to: tMain("To"),
    cc: tMain("Cc"),
    bcc: tMain("Bcc"),
    listening: tMain("Listening…"),
    working: tMain("Working…"),
  };
}
