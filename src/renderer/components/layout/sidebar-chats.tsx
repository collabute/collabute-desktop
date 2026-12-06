import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Chat01Icon,
  ChevronDown,
  PlusSignIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { t, isRtl } from "@renderer/lib/i18n";
import { usesMacShortcuts } from "@renderer/lib/ui/shortcuts";
import type { ChatHistoryItem } from "@shared/types";
import { prefetchHomeSessionMessages } from "@renderer/features/chat/lib/home-session-message-cache";
import { DeleteChatDialog } from "@renderer/features/chat/components/delete-chat-dialog";
import { useRenameHomeChatSession } from "@renderer/features/chat/hooks/use-home-chat-sessions";

interface SidebarChatsProps {
  compact: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessions: ChatHistoryItem[];
  activeSessionId?: string | null;
  onNewChat?: () => void;
  onOpenSession?: (id: string) => void;
  onOpenMeetingChat?: (meetingId: string) => void;
  onSessionDeleted?: (item: ChatHistoryItem) => void;
}

export function SidebarChats({
  compact,
  open,
  onOpenChange,
  sessions,
  activeSessionId,
  onNewChat,
  onOpenSession,
  onOpenMeetingChat,
  onSessionDeleted,
}: SidebarChatsProps) {
  const panelId = useId();
  const disclosureRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();
  const [itemToDelete, setItemToDelete] = useState<ChatHistoryItem | null>(
    null
  );
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const requestDelete = useCallback((item: ChatHistoryItem) => {
    setItemToDelete(item);
    setIsDeleteOpen(true);
  }, []);
  const openItem = useCallback(
    (item: ChatHistoryItem) => {
      if (item.kind === "meeting") {
        onOpenMeetingChat?.(item.meetingId);
      } else {
        onOpenSession?.(item.id);
      }
    },
    [onOpenMeetingChat, onOpenSession]
  );
  return (
    <div className="mb-3 space-y-2">
      {onNewChat && (
        <button
          type="button"
          onClick={onNewChat}
          aria-label={t("Start a new chat")}
          title={t("New chat ({shortcut})", {
            shortcut: usesMacShortcuts() ? "⌘⇧O" : "Ctrl+Shift+O",
          })}
          className={cn(
            "ui-button flex h-9 w-full items-center gap-2 rounded-[10px] border border-border/60 bg-sidebar-accent/60 text-small font-medium text-foreground hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            compact ? "justify-center" : "px-3"
          )}
        >
          <HugeiconsIcon icon={PlusSignIcon} size={16} />
          {!compact && (
            <>
              <span className="flex-1 text-start">{t("New chat")}</span>
              <kbd
                aria-hidden="true"
                className="font-sans text-caption font-normal text-muted-foreground"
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
            aria-label={t("Recent chats")}
            ref={disclosureRef}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => onOpenChange(!open)}
            title={compact ? t("Recent chats") : undefined}
            className={cn(
              "flex h-8 w-full items-center rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              compact ? "justify-center" : "justify-between px-3"
            )}
          >
            {compact ? (
              <HugeiconsIcon icon={Chat01Icon} size={16} />
            ) : (
              <>
                <span>{t("Recent chats")}</span>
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
            {/* Long histories scroll here instead of pushing the nav down. */}
            <div className="max-h-[min(40vh,18rem)] space-y-0.5 overflow-y-auto overscroll-contain pt-0.5">
              {sessions.length ? (
                sessions.map((item) => (
                  <RecentChatRow
                    key={item.id}
                    item={item}
                    compact={compact}
                    visible={open}
                    active={item.kind === "home" && activeSessionId === item.id}
                    onOpenItem={openItem}
                    onRequestDelete={requestDelete}
                  />
                ))
              ) : (
                <p
                  className={cn(
                    "py-2 text-xs text-muted-foreground",
                    compact ? "px-1 text-center" : "px-3"
                  )}
                >
                  {t("No recent chats")}
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
      <DeleteChatDialog
        item={itemToDelete}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onDeleted={onSessionDeleted}
      />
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

const MENU_ITEM_CLASS =
  "cursor-default rounded-lg px-2 py-2 text-small outline-none data-[highlighted]:bg-muted";

const RecentChatRow = memo(
  function RecentChatRow({
    item,
    compact,
    visible,
    active,
    onOpenItem,
    onRequestDelete,
  }: {
    item: ChatHistoryItem;
    compact: boolean;
    visible: boolean;
    active: boolean;
    onOpenItem: (item: ChatHistoryItem) => void;
    onRequestDelete: (item: ChatHistoryItem) => void;
  }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [contextMenuOpen, setContextMenuOpen] = useState(false);
    const [renaming, setRenaming] = useState(false);
    const [renameFailed, setRenameFailed] = useState(false);
    const renameInputRef = useRef<HTMLInputElement>(null);
    const savingRenameRef = useRef(false);
    const hoverTimerRef = useRef<number | null>(null);
    const renameChat = useRenameHomeChatSession();
    const title =
      item.title.trim() ||
      (item.kind === "meeting" ? t("Untitled meeting") : t("Untitled chat"));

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

    useEffect(() => {
      if (!renaming) return;
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, [renaming]);

    const openChat = () => {
      clearHoverTimer();
      onOpenItem(item);
    };

    const finishRename = async (nextTitle: string) => {
      // Enter saves, then the input's blur would save again.
      if (savingRenameRef.current) return;
      const trimmed = nextTitle.trim();
      if (item.kind !== "home" || !trimmed || trimmed === title) {
        setRenaming(false);
        setRenameFailed(false);
        return;
      }
      savingRenameRef.current = true;
      try {
        await renameChat.mutateAsync({ sessionId: item.id, title: trimmed });
        setRenaming(false);
        setRenameFailed(false);
      } catch {
        setRenameFailed(true);
        window.setTimeout(() => renameInputRef.current?.focus(), 0);
      } finally {
        savingRenameRef.current = false;
      }
    };

    // Let the menu finish closing and return focus before the next step.
    const afterMenuCloses = (action: () => void) => {
      window.setTimeout(action, 0);
    };

    // Right-click opens the native menu at the cursor, like Finder. The row
    // stays highlighted while it's up.
    const openContextMenu = async () => {
      setContextMenuOpen(true);
      try {
        const action = await window.collabute.chat.showContextMenu({
          canRename: item.kind === "home",
        });
        if (action === "rename") {
          setRenameFailed(false);
          setRenaming(true);
        } else if (action === "delete") {
          onRequestDelete(item);
        }
      } finally {
        setContextMenuOpen(false);
      }
    };

    return (
      <div
        onContextMenu={(event) => {
          if (compact || renaming) return;
          event.preventDefault();
          void openContextMenu();
        }}
        // Double-click the name to rename it, like a file in Finder.
        onDoubleClick={() => {
          if (compact || renaming || item.kind !== "home") return;
          setRenameFailed(false);
          setRenaming(true);
        }}
        className={cn(
          "group/chat relative flex h-[34px] shrink-0 items-center rounded-lg transition-colors hover:bg-sidebar-accent/60 focus-within:bg-sidebar-accent/60",
          contextMenuOpen && "bg-sidebar-accent/60",
          active && "bg-sidebar-accent text-foreground"
        )}
      >
        {renaming ? (
          <input
            ref={renameInputRef}
            defaultValue={title}
            maxLength={200}
            dir="auto"
            aria-label={t("Chat title")}
            aria-invalid={renameFailed || undefined}
            title={
              renameFailed
                ? t("Couldn't rename this chat. Check your connection and try again.")
                : undefined
            }
            disabled={renameChat.isPending}
            onBlur={(event) => void finishRename(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void finishRename(event.currentTarget.value);
              } else if (event.key === "Escape") {
                event.preventDefault();
                setRenaming(false);
                setRenameFailed(false);
              }
            }}
            className={cn(
              "mx-1 h-[28px] min-w-0 flex-1 rounded-md border bg-background px-2 text-small text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
              renameFailed ? "border-destructive" : "border-border"
            )}
          />
        ) : (
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={openChat}
            onMouseEnter={() => {
              if (active || item.kind !== "home") return;
              clearHoverTimer();
              hoverTimerRef.current = window.setTimeout(() => {
                prefetchHomeSessionMessages(item.id, loadHomeSessionPayload);
              }, HOVER_PREFETCH_MS);
            }}
            onMouseLeave={clearHoverTimer}
            aria-current={active ? "page" : undefined}
            aria-label={
              item.kind === "meeting"
                ? t("Meeting chat: {title}", { title })
                : title
            }
            title={title}
            className={cn(
              "h-full min-w-0 flex-1 rounded-lg text-start text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
              compact
                ? "flex items-center justify-center"
                : "flex items-center gap-2 px-3 pe-8"
            )}
          >
            {compact ? (
              <HugeiconsIcon
                icon={item.kind === "meeting" ? Video02Icon : Chat01Icon}
                size={14}
              />
            ) : (
              <>
                {item.kind === "meeting" && (
                  <HugeiconsIcon
                    icon={Video02Icon}
                    size={13}
                    className="shrink-0 opacity-70"
                    aria-hidden="true"
                  />
                )}
                <span className="block min-w-0 truncate" dir="auto">
                  {title}
                </span>
              </>
            )}
          </button>
        )}
        {!compact && !renaming && (
          <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Menu.Trigger asChild>
              <button
                type="button"
                tabIndex={visible ? 0 : -1}
                aria-label={t("Options for {title}", { title })}
                className="absolute end-1 flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover/chat:opacity-100 group-focus-within/chat:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100"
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
                align="start"
                // Radix sides are physical; open toward the content area.
                side={isRtl() ? "left" : "right"}
                sideOffset={6}
                collisionPadding={8}
                className="ui-popover z-50 w-48 select-none max-w-[calc(100vw-1rem)] rounded-[var(--radius-panel)] border border-border bg-popover p-1 text-popover-foreground shadow-[var(--shadow-floating)]"
              >
                {item.kind === "home" && (
                  <Menu.Item
                    onSelect={() =>
                      afterMenuCloses(() => {
                        setRenameFailed(false);
                        setRenaming(true);
                      })
                    }
                    className={MENU_ITEM_CLASS}
                  >
                    {t("Rename chat")}
                  </Menu.Item>
                )}
                <Menu.Item
                  onSelect={() => afterMenuCloses(() => onRequestDelete(item))}
                  className="cursor-default rounded-lg px-2 py-2 text-small text-destructive outline-none data-[highlighted]:bg-destructive/10"
                >
                  {t("Delete chat…")}
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        )}
      </div>
    );
  },
  (prev, next) =>
    prev.item.id === next.item.id &&
    prev.item.title === next.item.title &&
    prev.item.kind === next.item.kind &&
    prev.compact === next.compact &&
    prev.visible === next.visible &&
    prev.active === next.active &&
    prev.onOpenItem === next.onOpenItem &&
    prev.onRequestDelete === next.onRequestDelete
);
