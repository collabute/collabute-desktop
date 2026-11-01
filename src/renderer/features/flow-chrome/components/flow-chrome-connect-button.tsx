import { CheckmarkCircle01Icon, ChromeIcon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t, translateServerLabel } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type { FlowChromeConnection } from "../hooks/use-flow-chrome-status";
import type { FlowChromeConnectionState } from "../lib/flow-chrome-status";

export function flowChromeStateLabel(state: FlowChromeConnectionState): string {
  switch (state) {
    case "connected":
      return t("Connected");
    case "chrome-closed":
      return t("Chrome closed");
    default:
      return t("Not connected");
  }
}

/**
 * The one Connect Chrome button every surface uses: Connect Chrome when it
 * was never paired, Reconnect when Chrome is closed, Connected once it's up.
 */
export function FlowChromeConnectButton({
  state,
  connection,
  appearance = "pill",
  className,
}: {
  state: FlowChromeConnectionState;
  connection: FlowChromeConnection;
  /** `primary` is the large onboarding button. */
  appearance?: "pill" | "primary";
  className?: string;
}) {
  if (state === "connected") {
    return (
      <span
        role="status"
        className={cn(
          "inline-flex items-center gap-1.5 font-medium text-foreground",
          appearance === "primary" ? "h-11 text-[14px]" : "h-7 text-small",
          className
        )}
      >
        <HugeiconsIcon
          icon={CheckmarkCircle01Icon}
          className="size-4 text-[var(--tone-mint)]"
        />
        {t("Connected")}
      </span>
    );
  }

  const label = connection.connecting
    ? t("Connecting…")
    : state === "chrome-closed"
      ? t("Reconnect")
      : t("Connect Chrome");

  if (appearance === "primary") {
    return (
      <button
        type="button"
        disabled={connection.connecting}
        onClick={() => void connection.connect()}
        className={cn(
          "inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-[opacity,scale] duration-150 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100",
          className
        )}
      >
        <HugeiconsIcon icon={ChromeIcon} className="size-4" />
        {label}
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn("rounded-full", className)}
      disabled={connection.connecting}
      onClick={() => void connection.connect()}
    >
      {label}
    </Button>
  );
}

/** The last Connect Chrome failure, in the app language when we have it. */
export function FlowChromeConnectError({
  error,
  className,
}: {
  error: string | null;
  className?: string;
}) {
  if (!error) return null;
  return (
    <p role="alert" className={cn("text-small text-destructive", className)}>
      {translateServerLabel(error)}
    </p>
  );
}

/** Chrome's mark in the same frame as the other app logos. */
export function FlowChromeLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-[#1a73e8] shadow-sm",
        className
      )}
    >
      <HugeiconsIcon icon={ChromeIcon} className="size-5" />
    </div>
  );
}
