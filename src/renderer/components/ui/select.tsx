import { CaretDownIcon } from "@renderer/lib/hugeicons";
import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { cn } from "@renderer/lib/utils";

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
      "group flex h-8 w-full items-center justify-between rounded-[var(--radius-control)] border border-input bg-card px-3 py-1 text-[13px] text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 data-[placeholder]:text-muted-foreground disabled:bg-input/50 disabled:cursor-not-allowed disabled:opacity-50",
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
        "ui-popover relative z-50 max-h-64 min-w-[8rem] overflow-hidden rounded-[var(--radius-panel)] border border-border/80 bg-popover text-foreground shadow-[var(--shadow-floating)] outline-none backdrop-blur-xl",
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
      "flex min-h-[38px] w-full cursor-default select-none items-center overflow-hidden rounded-[12px] border border-transparent px-3 py-2 text-[13px] text-foreground outline-none",
      "transition-[background-color,border-color,box-shadow] duration-150 ease-out",
      "hover:border-border/60 hover:bg-muted/60 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]",
      "focus:border-border/60 focus:bg-muted focus:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]",
      "data-[highlighted]:border-border/60 data-[highlighted]:bg-muted data-[highlighted]:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]",
      "data-[state=checked]:border-border/50 data-[state=checked]:bg-muted/50 data-[state=checked]:font-medium",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    {...props}
  >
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
