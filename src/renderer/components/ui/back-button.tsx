import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@renderer/lib/utils";

interface BackButtonProps {
  onClick: () => void;
  "aria-label"?: string;
  label?: string;
  size?: "xs" | "sm" | "default";
  className?: string;
}

export function BackButton({
  onClick,
  "aria-label": ariaLabel = t("Back"),
  label,
  size = "default",
  className,
}: BackButtonProps) {
  const iconClass =
    size === "xs" ? "w-3.5 h-3.5" : size === "sm" ? "w-4 h-4" : "w-5 h-5";
  const paddingClass = size === "xs" ? "p-1" : size === "sm" ? "p-1.5" : "p-1";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        "hover:bg-muted rounded-lg transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        paddingClass,
        className
      )}
    >
      {label ? (
        <span className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            weight="regular"
            className={cn(iconClass, "shrink-0 rtl:-scale-x-100")}
          />
          <span className="text-sm">{label}</span>
        </span>
      ) : (
        <HugeiconsIcon
          icon={ArrowLeft01Icon}
          weight="regular"
          className={cn(iconClass, "text-muted-foreground rtl:-scale-x-100")}
        />
      )}
    </button>
  );
}
