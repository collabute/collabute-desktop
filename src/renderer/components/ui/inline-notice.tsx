import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  AlertCircleIcon,
  CheckmarkCircle01Icon,
  InformationCircleIcon,
  UserWarning01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";

const inlineNoticeVariants = cva(
  "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed",
  {
    variants: {
      tone: {
        info: "border-border bg-muted/40 text-foreground",
        success: "border-success/25 bg-success/10 text-success",
        warning: "border-warning/30 bg-warning/10 text-warning",
        error: "border-destructive/25 bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: {
      tone: "info",
    },
  }
);

type InlineNoticeTone = NonNullable<
  VariantProps<typeof inlineNoticeVariants>["tone"]
>;

const DEFAULT_ICONS: Record<InlineNoticeTone, IconSvgElement> = {
  info: InformationCircleIcon,
  success: CheckmarkCircle01Icon,
  warning: UserWarning01Icon,
  error: AlertCircleIcon,
};

export type InlineNoticeProps = ComponentProps<"div"> &
  VariantProps<typeof inlineNoticeVariants> & {
    /** Replaces the tone's default icon. Pass null to render without an icon. */
    icon?: IconSvgElement | null;
  };

export function InlineNotice({
  tone = "info",
  icon,
  className,
  children,
  role,
  "aria-live": ariaLive,
  ...props
}: InlineNoticeProps) {
  const resolvedTone = tone ?? "info";
  const resolvedIcon = icon === undefined ? DEFAULT_ICONS[resolvedTone] : icon;
  const isError = resolvedTone === "error";

  return (
    <div
      data-slot="inline-notice"
      data-tone={resolvedTone}
      role={role ?? (isError ? "alert" : "status")}
      aria-live={ariaLive ?? (isError ? "assertive" : "polite")}
      aria-atomic="true"
      className={cn(inlineNoticeVariants({ tone: resolvedTone }), className)}
      {...props}
    >
      {resolvedIcon ? (
        <HugeiconsIcon
          icon={resolvedIcon}
          weight="regular"
          className="mt-0.5 h-3.5 w-3.5 shrink-0"
          aria-hidden="true"
        />
      ) : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
