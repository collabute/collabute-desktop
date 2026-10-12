import { t } from "@renderer/lib/i18n";
import { forwardRef } from "react";
import { cn } from "@renderer/lib/utils";

type IntegrationSettingsIconProps = {
  className?: string;
};

/** Two-track sliders icon — matches integration settings affordance */
export function IntegrationSettingsIcon({
  className,
}: IntegrationSettingsIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground", className)}
    >
      <line
        x1="5"
        y1="4.75"
        x2="13"
        y2="4.75"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="5" cy="4.75" r="1.35" fill="currentColor" />
      <line
        x1="3"
        y1="11.25"
        x2="11"
        y2="11.25"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="11" cy="11.25" r="1.35" fill="currentColor" />
    </svg>
  );
}

type IntegrationSettingsIconButtonProps = {
  onClick?: () => void;
  className?: string;
  "aria-label"?: string;
};

export const IntegrationSettingsIconButton = forwardRef<
  HTMLButtonElement,
  IntegrationSettingsIconButtonProps
>(function IntegrationSettingsIconButton(
  { onClick, className, "aria-label": ariaLabel = t("Integration settings") },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground",
        className
      )}
    >
      <IntegrationSettingsIcon />
    </button>
  );
});
