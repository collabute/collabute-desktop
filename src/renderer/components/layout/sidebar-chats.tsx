import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Chat01Icon,
  ChevronDown,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { usesMacShortcuts } from "@renderer/lib/ui/shortcuts";
import type { HomeChatSessionSummary } from "@shared/types";
import { prefetchHomeSessionMessages } from "@renderer/features/chat/lib/home-session-message-cache";

interface SidebarChatsProps {
  compact: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessions: HomeChatSessionSummary[];
  activeSessionId?: string | null;
  onNewChat?: () => void;
  onOpenSession?: (id: string) => void;
}

export function SidebarChats({
  compact,
  open,
  onOpenChange,
  sessions,
  activeSessionId,
  onNewChat,
  onOpenSession,
}: SidebarChatsProps) {
  const panelId = useId();
  const disclosureRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();
  const returnFocus = useCallback(() => {
    disclosureRef.current?.focus();
  }, []);
  const closeList = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);
  return (
    <div className="mb-3 space-y-2">
      {onNewChat && (
        <button
          type="button"
          onClick={onNewChat}
          aria-label="Start a new chat"
          title={`New chat (${usesMacShortcuts() ? "⌘⇧O" : "Ctrl+Shift+O"})`}
          className={cn(
            "ui-button flex h-9 w-full items-center gap-2 rounded-[10px] border border-border/60 bg-sidebar-accent/60 text-[13px] font-medium text-foreground hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            compact ? "justify-center" : "px-3"
          )}
        >
          <HugeiconsIcon icon={PlusSignIcon} size={16} />
          {!compact && (
            <>
              <span className="flex-1 text-left">New chat</span>
              <kbd
                aria-hidden="true"
                className="font-sans text-[11px] font-normal text-muted-foreground"
              >
                {usesMacShortcuts() ? "⌘⇧O" : "Ctrl ⇧ O"}
              </kbd>
            </>
          )}
        </button>
      )}
      {onOpenSession && (
        <div>
          <button
            type="button"
            aria-label="Recent chats"
            ref={disclosureRef}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => onOpenChange(!open)}
            title={compact ? "Recent chats" : undefined}
            className={cn(
              "flex h-8 w-full items-center rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              compact ? "justify-center" : "justify-between px-3"
            )}
          >
            {compact ? (
              <HugeiconsIcon icon={Chat01Icon} size={16} />
            ) : (
              <>
                <span>Recent chats</span>
                <HugeiconsIcon
                  icon={ChevronDown}
                  size={12}
                  className={cn(
                    "transition-transform duration-150",
                    open && "rotate-180"
                  )}
                />
              </>
            )}
          </button>
          <motion.div
            id={panelId}
            initial={false}
            aria-hidden={!open}
            animate={
              open
                ? { height: "auto", opacity: 1, visibility: "visible" }
                : {
                    height: 0,
                    opacity: 0,
                    transitionEnd: { visibility: "hidden" },
                  }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-0.5 pt-0.5">
              {sessions.length ? (
                sessions.map((session) => (
                  <RecentChatRow
                    key={session.id}
                    session={session}
                    compact={compact}
                    visible={open}
                    active={activeSessionId === session.id}
                    onOpenSession={onOpenSession}
                    onCloseList={closeList}
                    onReturnFocus={returnFocus}
                  />
                ))
              ) : (
                <p
                  className={cn(
                    "py-2 text-xs text-muted-foreground",
                    compact ? "px-1 text-center" : "px-3"
                  )}
                >
                  No recent chats
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

const HOVER_PREFETCH_MS = 80;

const loadHomeSessionPayload = (sessionId: string) => {
  const chat = window.collabute.chat;
  if (typeof chat.getHomeSessionMessages !== "function") {
    return Promise.reject(new Error("Home session messages are unavailable"));
  }
  return chat.getHomeSessionMessages(sessionId);
};

const RecentChatRow = memo(
  function RecentChatRow({
    session,
    compact,
    visible,
    active,
    onOpenSession,
    onCloseList,
    onReturnFocus,
  }: {
    session: HomeChatSessionSummary;
    compact: boolean;
    visible: boolean;
    active: boolean;
    onOpenSession: (id: string) => void;
    onCloseList: () => void;
    onReturnFocus: () => void;
  }) {
  const [copyStatus, setCopyStatus] = useState("");
  const hoverTimerRef = useRef<number | null>(null);
  const title = session.title.trim() || "Untitled chat";
  const date = new Date(session.updatedAt);
  const updated = Number.isNaN(date.getTime())
    ? ""
    : `Updated ${date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;

  const clearHoverTimer = () => {
    if (hoverTimerRef.current == null) return;
    window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current == null) return;
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    };
  }, []);

  const openChat = () => {
    clearHoverTimer();
    onOpenSession(session.id);
    onCloseList();
    onReturnFocus();
  };

  return (
    <div
      className={cn(
        "group/chat relative flex h-[34px] items-center rounded-lg transition-colors hover:bg-sidebar-accent/60 focus-within:bg-sidebar-accent/60",
        active && "bg-sidebar-accent text-foreground"
      )}
    >
      <button
        type="button"
        tabIndex={visible ? 0 : -1}
        onClick={openChat}
        onMouseEnter={() => {
          if (active) return;
          clearHoverTimer();
          hoverTimerRef.current = window.setTimeout(() => {
            prefetchHomeSessionMessages(session.id, loadHomeSessionPayload);
          }, HOVER_PREFETCH_MS);
        }}
        onMouseLeave={clearHoverTimer}
        aria-current={active ? "page" : undefined}
        aria-label={title}
        title={[title, updated].filter(Boolean).join("\n")}
        className={cn(
          "h-full min-w-0 flex-1 rounded-lg text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          active
            ? "text-foreground"
            : "text-muted-foreground hover:text-foreground",
          compact ? "flex items-center justify-center" : "px-3 pr-8"
        )}
      >
        {compact ? (
          <HugeiconsIcon icon={Chat01Icon} size={14} />
        ) : (
          <span className="block truncate">{title}</span>
        )}
      </button>
      {!compact && (
        <Menu.Root onOpenChange={() => setCopyStatus("")}>
          <Menu.Trigger asChild>
            <button
              type="button"
              tabIndex={visible ? 0 : -1}
              aria-label={`Options for ${title}`}
              className="absolute right-1 flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover/chat:opacity-100 group-focus-within/chat:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                fill="currentColor"
                aria-hidden="true"
              >
                <circle cx="3" cy="7" r="1" />
                <circle cx="7" cy="7" r="1" />
                <circle cx="11" cy="7" r="1" />
              </svg>
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              onCloseAutoFocus={(event) => {
                // Opening a chat collapses its row; focus stays on the disclosure.
                if (!visible) {
                  event.preventDefault();
                  onReturnFocus();
                }
              }}
              align="start"
              side="right"
              sideOffset={6}
              collisionPadding={8}
              className="ui-popover z-50 w-56 max-w-[calc(100vw-1rem)] rounded-[var(--radius-panel)] border border-border bg-popover p-1 text-popover-foreground shadow-[var(--shadow-floating)]"
            >
              <Menu.Label className="px-2 py-2">
                <span className="block break-words text-xs font-medium">
                  {title}
                </span>
                <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                  {updated}
                </span>
              </Menu.Label>
              <Menu.Separator className="my-1 h-px bg-border" />
              <Menu.Item
                onSelect={openChat}
                className="cursor-default rounded-lg px-2 py-2 text-[13px] outline-none data-[highlighted]:bg-muted"
              >
                Open chat
              </Menu.Item>
              <Menu.Item
                onSelect={(event) => {
                  event.preventDefault();
                  void navigator.clipboard.writeText(title).then(
                    () => setCopyStatus("Title copied"),
                    () => setCopyStatus("Could not copy title. Try again.")
                  );
                }}
                className="cursor-default rounded-lg px-2 py-2 text-[13px] outline-none data-[highlighted]:bg-muted"
              >
                Copy title
              </Menu.Item>
              {copyStatus && (
                <p
                  role="status"
                  className="px-2 py-2 text-xs text-muted-foreground"
                >
                  {copyStatus}
                </p>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
    </div>
  );
  },
  (prev, next) =>
    prev.session.id === next.session.id &&
    prev.session.title === next.session.title &&
    prev.session.updatedAt === next.session.updatedAt &&
    prev.compact === next.compact &&
    prev.visible === next.visible &&
    prev.active === next.active &&
    prev.onOpenSession === next.onOpenSession &&
    prev.onCloseList === next.onCloseList &&
    prev.onReturnFocus === next.onReturnFocus,
);
