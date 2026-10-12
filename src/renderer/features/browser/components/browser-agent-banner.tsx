import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";

interface BrowserAgentBannerProps {
  action: string | null;
  onStop: () => void;
  onTakeOver: () => void;
}

/** "Collabute is working" strip above the page while the agent drives a tab. */
export function BrowserAgentBanner({
  action,
  onStop,
  onTakeOver,
}: BrowserAgentBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 border-b border-lavender/20 bg-lavender/[0.07] px-3 py-1.5 animate-fade-in"
    >
      <span aria-hidden="true" className="relative flex size-2 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-lavender/50 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-lavender" />
      </span>
      <p className="min-w-0 flex-1 truncate text-small text-foreground">
        {t("Collabute is working")}
        {action ? (
          <span dir="auto" className="text-muted-foreground">
            {" "}
            — {action}
          </span>
        ) : null}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="xs"
          className="rounded-full px-2.5"
          onClick={onTakeOver}
        >
          {t("Take over")}
        </Button>
        <Button
          variant="outline"
          size="xs"
          className="rounded-full px-2.5"
          onClick={onStop}
        >
          {t("Stop")}
        </Button>
      </div>
    </div>
  );
}
