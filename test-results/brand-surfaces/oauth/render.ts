// Writes the OAuth callback pages to static HTML for screenshots.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  renderOAuthErrorPage,
  renderOAuthSuccessPage,
} from "../../../src/main/services/oauth-callback-server";

const dir = import.meta.dir;
const pages: Record<string, string> = {
  "google-success": renderOAuthSuccessPage("google"),
  "microsoft-success": renderOAuthSuccessPage("microsoft"),
  "unknown-success": renderOAuthSuccessPage(undefined),
  "google-declined": renderOAuthErrorPage("google", "access_denied"),
  "microsoft-error": renderOAuthErrorPage("microsoft", "server_error"),
};
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(join(dir, `${name}.html`), html);
}
