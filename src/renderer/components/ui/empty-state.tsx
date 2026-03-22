import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";

interface EmptyStateProps {
  icon?: React.ElementType | IconSvgElement;
  title?: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  variant?: "default" | "compact" | "minimal";
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = "default",
}: EmptyStateProps) {
  const isCompact = variant === "compact";
  const isMinimal = variant === "minimal";
  const isSvgIcon = Array.isArray(icon);
  const IconComponent = (isSvgIcon ? null : icon) as React.ElementType | null;

  if (isMinimal) {
    return (
      <div className="py-8 text-center">
        {description && (
          <p className="text-muted-foreground text-sm">{description}</p>
        )}
      </div>
    );
  }

  const iconClassName = isCompact
    ? "text-muted-foreground/60"
    : "text-muted-foreground";

  return (
    <div
      className={
        isCompact
          ? "flex flex-col items-center py-4 text-center px-2"
          : "flex flex-col items-center justify-center py-16"
      }
    >
      {icon && (
        <div
          className={
            isCompact
              ? "mb-2"
              : "w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4"
          }
        >
          {isSvgIcon ? (
            <HugeiconsIcon
              icon={icon}
              size={isCompact ? 32 : 24}
              weight="fill"
              className={iconClassName}
            />
          ) : IconComponent ? (
            <IconComponent
              size={isCompact ? 32 : 24}
              weight="fill"
              className={iconClassName}
            />
          ) : null}
        </div>
      )}
      {title && (
        <h3
          className={
            isCompact
              ? "text-[11px] text-muted-foreground mb-3 leading-relaxed"
              : "text-lg font-medium text-foreground mb-1"
          }
        >
          {title}
        </h3>
      )}
      {description && (
        <p
          className={
            isCompact
              ? "text-[11px] text-muted-foreground mb-3"
              : "text-sm text-muted-foreground text-center max-w-sm"
          }
        >
          {description}
        </p>
      )}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground text-[12px] font-medium rounded-md transition-colors"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
