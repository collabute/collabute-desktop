import type { ReactNode } from "react";
import { Input } from "@renderer/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@renderer/components/ui/select";
import { cn } from "@renderer/lib/utils";

const quietControlClassName =
  "h-7 min-w-0 max-w-[14rem] rounded-sm border-border/50 bg-transparent px-2 text-[12px] shadow-none";

const quietItemClassName =
  "min-h-7 rounded-sm border-transparent px-2 py-1 text-[12px] shadow-none hover:border-transparent hover:bg-muted hover:shadow-none focus:border-transparent focus:bg-muted focus:shadow-none data-[highlighted]:border-transparent data-[highlighted]:bg-muted data-[highlighted]:shadow-none data-[state=checked]:border-transparent data-[state=checked]:bg-muted/80 data-[state=checked]:shadow-none";

export function QuietSelect({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  "aria-label": string;
  className?: string;
}) {
  const selected = options.find((option) => option.value === value);

  return (
    <Select
      value={value || undefined}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          quietControlClassName,
          "w-auto gap-1 [&_svg]:size-3",
          className
        )}
      >
        {selected?.label ??
          (value || (
            <span className="text-muted-foreground">
              {placeholder ?? "Choose"}
            </span>
          ))}
      </SelectTrigger>
      <SelectContent className="rounded-md border-border/50 bg-popover shadow-sm backdrop-blur-none">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            className={quietItemClassName}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function QuietInput({
  value,
  onChange,
  onEnter,
  disabled,
  placeholder,
  invalid,
  describedBy,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  disabled?: boolean;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  "aria-label": string;
  className?: string;
}) {
  return (
    <Input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        onEnter?.();
      }}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      className={cn(quietControlClassName, className)}
    />
  );
}

export function QuietFieldRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
  );
}
