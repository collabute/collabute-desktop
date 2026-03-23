import { CaretDownIcon, HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckListIcon } from "@hugeicons/core-free-icons";
import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { cn } from "../../lib/utils";

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      "group flex h-8 w-full items-center justify-between rounded-[var(--radius)] border border-input bg-input/30 px-2.5 py-1 text-xs text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 data-[placeholder]:text-muted-foreground disabled:bg-input/50 disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <CaretDownIcon
        className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground"
        weight="bold"
      />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = "SelectTrigger";

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      className={cn(
        "relative z-50 max-h-64 min-w-[8rem] overflow-hidden rounded-[18px] border border-border/80 bg-popover/95 text-foreground shadow-[0_18px_48px_-24px_rgba(0,0,0,0.55)] outline-none backdrop-blur-xl",
        "animate-popover-in",
        className
      )}
      position={position}
      {...props}
    >
      <SelectPrimitive.Viewport className="p-1.5">
        {children}
      </SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
SelectContent.displayName = "SelectContent";

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex min-h-[38px] w-full cursor-default select-none items-center overflow-hidden rounded-[12px] border border-transparent py-2 pl-8 pr-3 text-[13px] text-foreground outline-none",
      "transition-[background-color,border-color,box-shadow] duration-150 ease-out",
      "hover:border-border/60 hover:bg-white/[0.035] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]",
      "focus:border-border/60 focus:bg-white/[0.04] focus:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]",
      "data-[highlighted]:border-border/60 data-[highlighted]:bg-white/[0.04] data-[highlighted]:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]",
      "data-[state=checked]:border-border/50 data-[state=checked]:bg-muted/50",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    {...props}
  >
    <span className="absolute left-2.5 flex items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <HugeiconsIcon icon={CheckListIcon} className="text-foreground" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = "SelectItem";

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
};
