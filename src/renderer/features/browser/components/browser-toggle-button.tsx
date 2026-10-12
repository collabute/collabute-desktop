import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Globe02Icon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";
import {
  toggleBrowserPane,
  useBrowserPaneOpen,
} from "../lib/browser-pane-store";
import { useBrowserAgentEnabled } from "../lib/browser-preference";

/** Header button that shows or hides the browser beside the chat. */
export function BrowserToggleButton() {
  const enabled = useBrowserAgentEnabled();
  const open = useBrowserPaneOpen();
  if (!enabled) return null;

  return (
    <button
      type="button"
      onClick={toggleBrowserPane}
      aria-pressed={open}
      title={open ? "Hide browser" : "Show browser"}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-small transition-colors focus-visible:outline-2 focus-visible:outline-ring",
        open
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      <HugeiconsIcon icon={Globe02Icon} size={16} />
      Browser
    </button>
  );
}
