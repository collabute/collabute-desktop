import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Globe02Icon } from "@hugeicons/core-free-icons";
import { FOLLOW_UP_CHIP_CLASSNAME } from "@renderer/features/chat/components/follow-up-chips";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { useBrowserPaneOpen } from "../lib/browser-pane-store";
import { useBrowserAgentEnabled } from "../lib/browser-preference";
import type { BrowserState } from "@shared/types/browser";
import {
  activeBrowserTab,
  useBrowserStateSelector,
} from "../hooks/use-browser-state";

/** Sent as the user's own chat message, so it reads in their language. */
export const FILL_THIS_PAGE_MESSAGE = t(
  "Fill out the form on this page using what you know about me and the company."
);

function hasFillablePage(state: BrowserState): boolean {
  const url = activeBrowserTab(state)?.url;
  return !state.agent.active && Boolean(url && url !== "about:blank");
}

/** True when the browser pane is open on a real page the agent could fill. */
export function useFillThisPageAvailable(): boolean {
  const enabled = useBrowserAgentEnabled();
  const open = useBrowserPaneOpen();
  const hasPage = useBrowserStateSelector(hasFillablePage, enabled && open);
  return enabled && open && hasPage;
}

export function FillThisPageChip({
  onSelect,
}: {
  onSelect: (message: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(FILL_THIS_PAGE_MESSAGE)}
      className={cn(FOLLOW_UP_CHIP_CLASSNAME, "gap-1.5")}
    >
      <HugeiconsIcon icon={Globe02Icon} size={14} className="shrink-0" />
      <span className="truncate">{t("Fill this page")}</span>
    </button>
  );
}
