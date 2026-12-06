import { getIntlLocale, t } from "@renderer/lib/i18n";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { VideoCameraIcon, ScalesIcon } from "@renderer/lib/hugeicons";
import type { MeetingConnection } from "@shared/types";
import { cn } from "@renderer/lib/utils";

const TYPE_ICONS = {
  meeting: VideoCameraIcon,
  decision: ScalesIcon,
} as const;

interface ConnectionPillProps {
  connections: MeetingConnection[];
  onNavigate?: (id: string, type: string) => void;
}

export function ConnectionPill({
  connections,
  onNavigate,
}: ConnectionPillProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!connections.length) return null;

  return (
    <motion.div
      layout
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className={cn(
        "inline-flex flex-col rounded-[14px] border border-border",
        "bg-popover overflow-hidden transition-colors",
        isExpanded && "bg-muted"
      )}
    >
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 cursor-default">
        <motion.span
          animate={{ opacity: [0.3, 0.8, 0.3] }}
          transition={{ duration: 3, repeat: Infinity }}
          className="w-1.5 h-1.5 rounded-full bg-[var(--lavender)]"
        />
        <span className="text-caption text-muted-foreground">
          {connections.length === 1
            ? t("1 connection")
            : t("{count} connections", { count: connections.length })}
        </span>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="px-2.5 pb-2 space-y-0.5">
              {connections.map((conn, i) => {
                const Icon = TYPE_ICONS[conn.type] ?? VideoCameraIcon;
                const date = conn.date
                  ? new Date(conn.date).toLocaleDateString(getIntlLocale(), {
                      month: "short",
                      day: "numeric",
                    })
                  : "";

                return (
                  <motion.button
                    data-press="none"
                    key={conn.id}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    onClick={() => onNavigate?.(conn.id, conn.type)}
                    className={cn(
                      "flex items-center gap-2 w-full rounded-lg px-1.5 py-1",
                      "hover:bg-muted transition-colors text-start"
                    )}
                  >
                    <Icon
                      size={12}
                      weight="bold"
                      className="text-muted-foreground shrink-0"
                    />
                    <span
                      dir="auto"
                      className="text-caption text-muted-foreground truncate flex-1"
                    >
                      {conn.title}
                    </span>
                    {date && (
                      <span className="text-micro text-muted-foreground shrink-0">
                        {date}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
