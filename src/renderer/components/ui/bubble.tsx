import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@renderer/lib/utils"

function BubbleGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="bubble-group"
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    />
  )
}

const bubbleFrameVariants = cva(
  "group/bubble relative flex w-fit min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end",
  {
    variants: {
      align: {
        start: "",
        end: "self-end",
      },
      width: {
        default: "max-w-[min(82%,72rem)]",
        wide: "max-w-[min(100%,40rem)]",
        full: "w-full max-w-full",
      },
    },
    defaultVariants: {
      align: "start",
      width: "default",
    },
  }
)

/** Surface styles live on BubbleContent directly — TW/shadcn descendant selectors are unreliable. */
export const bubbleContentVariants = cva(
  "flex w-fit max-w-full min-w-0 flex-col overflow-hidden break-words text-sm leading-relaxed [&_[data-slot=button]]:relative [&_[data-slot=button]]:z-[1] [&_[data-slot=button]]:cursor-pointer [a]:transition-colors [a]:outline-none [a]:focus-visible:border-ring [a]:focus-visible:ring-1 [a]:focus-visible:ring-ring/50",
  {
    variants: {
      surface: {
        user: "rounded-[24px] rounded-br-lg bg-accent px-4 py-2.5 text-[14px] leading-[22px] tracking-[-0.25px] text-accent-foreground shadow-sm",
        assistant:
          "w-full overflow-visible rounded-2xl rounded-bl-md border border-border/45 bg-muted/40 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground [&_.chat-markdown]:min-w-0",
        caption:
          "w-full overflow-visible px-0.5 pt-1 text-[13px] leading-relaxed text-muted-foreground [&_.chat-markdown]:min-w-0",
        status:
          "rounded-xl border border-border/40 bg-muted/70 px-3 py-2 text-[11px] leading-none text-muted-foreground",
      },
    },
    defaultVariants: {
      surface: "assistant",
    },
  }
)

function Bubble({
  align = "start",
  width = "default",
  className,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof bubbleFrameVariants>) {
  return (
    <div
      data-slot="bubble"
      data-align={align}
      className={cn(bubbleFrameVariants({ align, width }), className)}
      {...props}
    />
  )
}

function BubbleContent({
  surface = "assistant",
  className,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof bubbleContentVariants>) {
  return (
    <div
      data-slot="bubble-content"
      data-surface={surface}
      className={cn(bubbleContentVariants({ surface }), className)}
      {...props}
    />
  )
}

const bubbleReactionsVariants = cva(
  "absolute z-10 flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-sm ring-3 ring-card has-[button]:p-0",
  {
    variants: {
      side: {
        top: "top-0 -translate-y-3/4",
        bottom: "bottom-0 translate-y-3/4",
      },
      align: {
        start: "left-3",
        end: "right-3",
      },
    },
    defaultVariants: {
      side: "bottom",
      align: "end",
    },
  }
)

function BubbleReactions({
  side = "bottom",
  align = "end",
  className,
  ...props
}: React.ComponentProps<"div"> & {
  align?: "start" | "end"
  side?: "top" | "bottom"
}) {
  return (
    <div
      data-slot="bubble-reactions"
      data-align={align}
      data-side={side}
      className={cn(bubbleReactionsVariants({ side, align }), className)}
      {...props}
    />
  )
}

export {
  BubbleGroup,
  Bubble,
  BubbleContent,
  BubbleReactions,
  bubbleFrameVariants,
}
