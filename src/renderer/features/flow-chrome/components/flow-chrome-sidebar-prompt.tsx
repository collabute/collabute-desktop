import { useEffect, useState } from "react";
import { Cancel01Icon, ChromeIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { FLOW_CHROME_EVENTS } from "@renderer/lib/analytics/events";
import {
  useFlowChromeConnect,
  useFlowChromeStatus,
  useTrackFlowChromePromptShown,
} from "../hooks/use-flow-chrome-status";
import {
  dismissFlowChromePrompt,
  isFlowChromePromptSnoozed,
} from "../lib/sidebar-prompt-dismissal";
import {
  FlowChromeConnectButton,
  FlowChromeConnectError,
} from "./flow-chrome-connect-button";

function promptStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * A small card at the foot of the sidebar until Chrome is paired. Dismiss
 * hides it for seven days. The sidebar decides where it fits; this decides
 * whether it's needed.
 */
export function FlowChromeSidebarPrompt({
  userId,
  className,
}: {
  userId?: string | null;
  className?: string;
}) {
  const { state, loaded } = useFlowChromeStatus();
  const connection = useFlowChromeConnect("sidebar", state);
  const [snoozed, setSnoozed] = useState(() => {
    const storage = promptStorage();
    return storage ? isFlowChromePromptSnoozed(storage, userId) : false;
  });

  useEffect(() => {
    const storage = promptStorage();
    setSnoozed(storage ? isFlowChromePromptSnoozed(storage, userId) : false);
  }, [userId]);

  const visible = loaded && state === "not-connected" && !snoozed;
  useTrackFlowChromePromptShown("sidebar", visible);

  if (!visible) return null;

  const dismiss = () => {
    const storage = promptStorage();
    if (storage) dismissFlowChromePrompt(storage, userId);
    setSnoozed(true);
    trackEvent(FLOW_CHROME_EVENTS.DISMISSED, { surface: "sidebar" });
  };

  return (
    <div className={cn("shrink-0 px-2 py-2", className)}>
      <div className="relative rounded-2xl bg-card px-4 py-3">
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("Dismiss")}
          title={t("Dismiss")}
          className="absolute end-2 top-2 inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={12} />
        </button>
        <div className="flex items-start gap-2.5 pe-5">
          <HugeiconsIcon
            icon={ChromeIcon}
            size={16}
            className="mt-px shrink-0 text-foreground"
          />
          <div className="flex min-w-0 flex-col text-start leading-tight">
            <span className="text-small font-medium text-foreground">
              {t("Flow in Chrome")}
            </span>
            <span className="mt-0.5 text-caption text-muted-foreground">
              {t("Let Flow work on sites you're signed in to.")}
            </span>
          </div>
        </div>
        <FlowChromeConnectButton
          state={state}
          connection={connection}
          className="mt-2.5 w-full"
        />
        <FlowChromeConnectError
          error={connection.error}
          className="mt-2 text-caption"
        />
      </div>
    </div>
  );
}
