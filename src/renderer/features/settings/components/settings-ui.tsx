import type { ReactNode } from "react";
import { cn } from "@renderer/lib/utils";

/**
 * Settings building blocks, after collabute.ai: a serif headline with an
 * italic turn, eyebrow-labelled sections, and framed cards whose rows are
 * split by hairlines.
 */

export function SettingsHeadline({
  title,
  turn,
  className,
}: {
  title: string;
  turn: string;
  className?: string;
}) {
  return (
    <h1
      className={cn(
        "headline-arrive font-display text-[44px] leading-[1.02] tracking-[-0.03em] text-foreground",
        className
      )}
    >
      {title}
      <span className="block italic text-foreground/90">{turn}</span>
    </h1>
  );
}

export function SettingsSection({
  label,
  description,
  action,
  children,
  className,
  bare = false,
}: {
  label: string;
  description?: ReactNode;
  /** Sits on the right of the label: a refresh or "Add" button. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Skip the frame for content that brings its own (a list of cards). */
  bare?: boolean;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex min-h-7 items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-eyebrow">{label}</h2>
          {description ? (
            <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {bare ? children : <SettingsCard>{children}</SettingsCard>}
    </section>
  );
}

export function SettingsCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card",
        className
      )}
    >
      {children}
    </div>
  );
}

export function SettingsRow({
  title,
  description,
  control,
  children,
  className,
  dir,
}: {
  /** Force a direction, e.g. "ltr" for identity rows with Latin names. */
  dir?: "ltr" | "rtl";
  title: ReactNode;
  description?: ReactNode;
  /** A switch, button or value on the right. */
  control?: ReactNode;
  /** Extra content under the title, full width (an error, a list). */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div dir={dir} className={cn("px-5 py-4", className)}>
      <div className="flex items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="text-[15px] leading-snug text-foreground">
            {title}
          </div>
          {description ? (
            <div className="mt-1 text-small leading-relaxed text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>
        {control ? (
          <div className="flex shrink-0 items-center gap-2">{control}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export interface SettingsChoiceOption<T extends string> {
  id: T;
  label: string;
  /** Shown as a tooltip. */
  description?: string;
}

/** A small set of mutually exclusive options, as one pill. */
export function SettingsChoice<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled,
  className,
}: {
  options: readonly SettingsChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex rounded-full border border-border bg-foreground/[0.03] p-0.5",
        className
      )}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.description}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              "h-7 flex-1 whitespace-nowrap rounded-full px-3 text-meta font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:cursor-not-allowed disabled:opacity-60",
              active
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
