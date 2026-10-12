// One card system for everything the agent shows in a chat: approvals,
// results, connect prompts, and choices. Spec: collabute-landing plans/chat-redesign/SPEC.md.
// Mirrored in collabute-landing (features/dashboard/assistant/chat-card.tsx).

import type { ComponentProps, ReactNode } from "react";
import {
  Alert02Icon,
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowUpRight01Icon,
  InformationCircleIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@renderer/lib/hugeicons";
import {
  integrationLogoSrc,
  integrationLogoTile,
} from "@renderer/features/chat/components/integration-logos";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

export type ChatCardState =
  | "preparing"
  | "pending"
  | "running"
  | "done"
  | "failed"
  | "cancelled"
  | "expired"
  | "idle";

export type ChatStatusTone =
  | "pending"
  | "running"
  | "success"
  | "danger"
  | "warning"
  | "neutral";

export function ChatCard({
  state = "idle",
  className,
  children,
  ...props
}: ComponentProps<"section"> & { state?: ChatCardState }) {
  return (
    <section
      data-slot="chat-card"
      data-state={state}
      className={cn(
        "group/chat-card not-prose relative w-full min-w-0 overflow-hidden rounded-[14px] border border-border bg-card text-foreground shadow-chat [transition:border-color_200ms_ease,opacity_200ms_ease] focus-within:border-chat-border-strong",
        className
      )}
      {...props}
    >
      {state === "running" ? (
        <span aria-hidden="true" className="chat-card-progress" />
      ) : null}
      {children}
    </section>
  );
}

export function ServiceLogo({
  provider,
  icon,
  className,
}: {
  provider?: string | null;
  icon?: IconSvgElement;
  className?: string;
}) {
  const src = integrationLogoSrc(provider);
  if (src) {
    const tile = integrationLogoTile(provider);
    return (
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 shrink-0 place-items-center overflow-hidden rounded-md",
          tile === "light" && "bg-white ring-1 ring-black/5",
          tile === "linear" && "bg-[#5e6ad2]",
          className
        )}
      >
        <img
          src={src}
          alt=""
          className={cn(
            "object-contain",
            tile ? "size-3" : "size-5",
            tile === "linear" && "brightness-0 invert"
          )}
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-md bg-chat-raised text-muted-foreground",
        className
      )}
    >
      {icon ? <HugeiconsIcon icon={icon} className="size-3.5" /> : null}
    </span>
  );
}

export function ChatSpinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-3.5 shrink-0 rounded-full border-[1.6px] border-chat-border-strong border-t-muted-foreground motion-safe:animate-spin",
        className
      )}
    />
  );
}

const STATUS_TONE_CLASS: Record<ChatStatusTone, string> = {
  pending: "bg-accent/14 text-accent",
  running: "bg-chat-raised text-muted-foreground",
  success: "bg-success/13 text-success",
  danger: "bg-destructive/13 text-destructive",
  warning: "bg-warning/13 text-warning",
  neutral: "bg-chat-raised text-chat-faint",
};

export function StatusPill({
  tone,
  children,
  className,
}: {
  tone: ChatStatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      data-slot="chat-status-pill"
      data-tone={tone}
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-xs font-medium",
        STATUS_TONE_CLASS[tone],
        className
      )}
    >
      {tone === "running" ? (
        <ChatSpinner className="size-3" />
      ) : (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      )}
      {children}
    </span>
  );
}

export const CHAT_STATE_PILL: Record<
  ChatCardState,
  { tone: ChatStatusTone; label: string } | null
> = {
  preparing: { tone: "neutral", label: t("Preparing") },
  pending: { tone: "pending", label: t("Needs approval") },
  running: { tone: "running", label: t("Working") },
  done: { tone: "success", label: t("Done") },
  failed: { tone: "danger", label: t("Failed") },
  cancelled: { tone: "neutral", label: t("Cancelled") },
  expired: { tone: "warning", label: t("Expired") },
  idle: null,
};

export function ChatCardHeader({
  logo,
  verb,
  target,
  status,
  className,
}: {
  logo?: ReactNode;
  verb: ReactNode;
  target?: ReactNode;
  status?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("flex min-w-0 items-center gap-2.5 px-3.5 pt-3", className)}
    >
      {logo}
      <p className="flex min-w-0 flex-1 items-baseline gap-1.5 text-small leading-5">
        <span className="shrink-0 whitespace-nowrap font-medium text-foreground">
          {verb}
        </span>
        {target ? (
          <span className="min-w-0 truncate text-chat-faint">{target}</span>
        ) : null}
      </p>
      {status}
    </header>
  );
}

export function ChatCardBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "px-3.5 pb-3.5 pt-2.5 [transition:opacity_200ms_ease] group-data-[state=cancelled]/chat-card:opacity-55",
        className
      )}
      {...props}
    />
  );
}

export function ChatCardTitle({ className, ...props }: ComponentProps<"h3">) {
  return (
    <h3
      className={cn(
        "text-[15px] font-medium leading-[22px] text-foreground [overflow-wrap:anywhere] group-data-[state=cancelled]/chat-card:line-through group-data-[state=cancelled]/chat-card:decoration-chat-faint",
        className
      )}
      {...props}
    />
  );
}

export function ChatCardDescription({
  className,
  clamp = true,
  ...props
}: ComponentProps<"p"> & { clamp?: boolean }) {
  return (
    <p
      className={cn(
        "mt-1 text-small leading-5 text-muted-foreground",
        clamp && "line-clamp-2",
        className
      )}
      {...props}
    />
  );
}

export function ChatCardMeta({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn("mt-2 text-xs leading-4 text-chat-faint", className)}
      {...props}
    />
  );
}

export function PropList({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("mt-2.5 flex flex-wrap gap-1.5", className)}
      {...props}
    />
  );
}

export function PropChip({
  icon,
  tone = "default",
  className,
  children,
}: {
  icon?: IconSvgElement;
  tone?: "default" | "changed" | "warning";
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-lg border px-2 text-xs",
        tone === "default" &&
          "border-border bg-chat-inset text-muted-foreground",
        tone === "changed" && "border-accent/35 bg-accent/8 text-foreground",
        tone === "warning" && "border-transparent bg-warning/13 text-warning",
        className
      )}
    >
      {icon ? (
        <HugeiconsIcon
          icon={icon}
          className={cn(
            "size-3.5 shrink-0",
            tone === "warning" ? "text-warning" : "text-chat-faint"
          )}
          aria-hidden="true"
        />
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function ChatCardFooter({
  hint,
  className,
  children,
}: {
  hint?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <footer
      className={cn(
        "flex flex-wrap items-center gap-2 border-t border-border bg-chat-inset px-3.5 py-2.5",
        className
      )}
    >
      {hint ? <div className="min-w-0">{hint}</div> : null}
      <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
        {children}
      </div>
    </footer>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-[5px] border border-chat-border-strong bg-card px-1 font-sans text-caption leading-none text-muted-foreground">
      {children}
    </kbd>
  );
}

export function ConfirmHotkeyHint({
  approveLabel = t("to approve"),
}: {
  approveLabel?: string;
}) {
  return (
    <span className="hidden items-center gap-1 text-xs text-chat-faint sm:inline-flex">
      <Kbd>↵</Kbd>
      <span>{approveLabel}</span>
      <span aria-hidden="true" className="px-0.5">
        ·
      </span>
      <Kbd>esc</Kbd>
      <span>{t("to cancel")}</span>
    </span>
  );
}

const NOTICE_TONE: Record<
  "danger" | "warning" | "info" | "success",
  { className: string; icon: IconSvgElement; iconClass: string }
> = {
  danger: {
    className: "bg-destructive/10",
    icon: AlertCircleIcon,
    iconClass: "text-destructive",
  },
  warning: {
    className: "bg-warning/10",
    icon: Alert02Icon,
    iconClass: "text-warning",
  },
  info: {
    className: "bg-chat-raised",
    icon: InformationCircleIcon,
    iconClass: "text-chat-faint",
  },
  success: {
    className: "bg-success/10",
    icon: Tick02Icon,
    iconClass: "text-success",
  },
};

export function ChatCardNotice({
  tone,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  tone: "danger" | "warning" | "info" | "success";
}) {
  const config = NOTICE_TONE[tone];
  return (
    <div
      className={cn(
        "mt-3 flex items-start gap-2 rounded-lg px-2.5 py-2 text-small leading-5 text-foreground",
        config.className,
        className
      )}
      {...props}
    >
      <HugeiconsIcon
        icon={config.icon}
        className={cn("mt-0.5 size-4 shrink-0", config.iconClass)}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

/** Edge-to-edge list inside a card body (bulk rows, results, options). */
export function ChatCardRows({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      className={cn("-mx-3.5 mt-3 border-t border-border", className)}
      {...props}
    />
  );
}

export function ChatCardRow({ className, ...props }: ComponentProps<"li">) {
  return (
    <li
      className={cn(
        "flex min-w-0 items-center gap-2.5 border-b border-border px-3.5 py-2 text-small leading-5 last:border-b-0",
        className
      )}
      {...props}
    />
  );
}

export function ChatCardDisclosure({
  open,
  onToggle,
  children,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        "mt-3 inline-flex items-center gap-1 rounded-md text-[12.5px] font-medium text-chat-faint outline-none [transition:color_150ms_ease] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
        className
      )}
    >
      {children}
      <HugeiconsIcon
        icon={ArrowDown01Icon}
        className={cn(
          "size-3.5 [transition:transform_200ms_var(--ease-smooth-out)]",
          open && "rotate-180"
        )}
        aria-hidden="true"
      />
    </button>
  );
}

export function ChatFieldGrid({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "mt-3 grid gap-2.5 border-t border-border pt-3 sm:grid-cols-2",
        className
      )}
      {...props}
    />
  );
}

export function ChatField({
  label,
  full = false,
  className,
  children,
}: {
  label: ReactNode;
  full?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-w-0 flex-col gap-1.5",
        full && "sm:col-span-2",
        className
      )}
    >
      <span className="text-xs leading-4 text-chat-faint">{label}</span>
      {children}
    </label>
  );
}

export const chatInputClass =
  "h-8 w-full min-w-0 rounded-lg border border-border bg-chat-inset px-2.5 text-small text-foreground outline-none [transition:border-color_150ms_ease,box-shadow_150ms_ease] placeholder:text-chat-faint focus-visible:border-chat-border-strong focus-visible:ring-2 focus-visible:ring-accent/20 disabled:opacity-50";

export const chatTextareaClass = cn(
  chatInputClass,
  "h-auto min-h-16 resize-y py-2 leading-5"
);

export function ChatCardSkeleton({
  label = t("Preparing"),
  verb,
  logo,
}: {
  label?: string;
  verb?: ReactNode;
  logo?: ReactNode;
}) {
  return (
    <ChatCard state="preparing" aria-busy="true" aria-label={label}>
      <ChatCardHeader
        logo={logo ?? <ServiceLogo />}
        verb={verb ?? <span className="chat-skeleton block h-2.5 w-24" />}
        status={<StatusPill tone="neutral">{label}</StatusPill>}
      />
      <ChatCardBody>
        <span className="chat-skeleton block h-3 w-3/5" />
        <span className="chat-skeleton mt-3 block h-2.5 w-11/12" />
        <span className="chat-skeleton mt-2 block h-2.5 w-2/3" />
      </ChatCardBody>
    </ChatCard>
  );
}

export function ChatCardLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        void window.collabute.shell.openExternal(href);
      }}
      className={cn(chatCardLinkClass, className)}
    >
      {children}
      <HugeiconsIcon
        icon={ArrowUpRight01Icon}
        className="size-3.5"
        aria-hidden="true"
      />
    </button>
  );
}

export const chatCardLinkClass =
  "inline-flex items-center gap-1 rounded-md text-[12.5px] font-medium text-muted-foreground outline-none [transition:color_150ms_ease] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50";
