import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { MeetingParticipantPreview } from "../../../shared/types";
import { cn } from "../../lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";

interface ParticipantAvatarStackProps {
  participants: MeetingParticipantPreview[];
  totalCount: number;
  size?: "xs" | "sm" | "md";
  maxVisible?: number;
  tooltipPlacement?: "right" | "top";
  className?: string;
}

const SIZE_CONFIG = {
  xs: { px: 16, overlap: 6, spacing: 20, avatarSize: "xs" as const },
  sm: { px: 24, overlap: 10, spacing: 28, avatarSize: "sm" as const },
  md: { px: 30, overlap: 12, spacing: 34, avatarSize: "default" as const },
};

export function ParticipantAvatarStack({
  participants,
  totalCount,
  size = "sm",
  maxVisible = 5,
  tooltipPlacement = "right",
  className,
}: ParticipantAvatarStackProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const { px, overlap, spacing, avatarSize } = SIZE_CONFIG[size];

  const visibleParticipants = useMemo(
    () => participants.slice(0, maxVisible),
    [participants, maxVisible]
  );

  if (totalCount <= 0 || visibleParticipants.length === 0) return null;

  const hiddenCount = Math.max(totalCount - visibleParticipants.length, 0);
  const collapsedWidth =
    visibleParticipants.length > 0
      ? px +
        (visibleParticipants.length - 1) * overlap +
        (hiddenCount > 0 ? overlap : 0)
      : px;
  const expandedWidth =
    visibleParticipants.length > 0
      ? px +
        (visibleParticipants.length - 1) * spacing +
        (hiddenCount > 0 ? spacing : 0)
      : px;

  return (
    <div
      className={cn("relative", className)}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => {
        setExpanded(false);
        setActiveIndex(null);
      }}
      onFocus={() => setExpanded(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setExpanded(false);
          setActiveIndex(null);
        }
      }}
      style={{ width: expanded ? expandedWidth : collapsedWidth, height: px }}
    >
      {visibleParticipants.map((participant, index) => {
        const displayName = getDisplayName(participant, index + 1);
        const left = index * overlap;
        const translateX = expanded ? index * (spacing - overlap) : 0;
        const isActive = activeIndex === index;

        return (
          <motion.div
            key={getParticipantKey(participant, index)}
            className="absolute top-0"
            initial={false}
            animate={{
              x: translateX,
              y: isActive ? -2 : 0,
              scale: isActive ? 1.06 : 1,
            }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 460, damping: 32, mass: 0.5 }
            }
            style={{
              left,
              zIndex: isActive ? 60 : 40 + index,
            }}
          >
            <button
              type="button"
              tabIndex={0}
              aria-label={displayName}
              className="relative block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() =>
                setActiveIndex((prev) => (prev === index ? null : prev))
              }
              onFocus={() => setActiveIndex(index)}
              onBlur={() =>
                setActiveIndex((prev) => (prev === index ? null : prev))
              }
            >
              <Avatar
                size={avatarSize}
                className={cn(
                  "ring-1 ring-border/90 bg-muted",
                  size === "md" && "size-7",
                  size === "sm" && "size-6",
                  size === "xs" && "size-4"
                )}
              >
                {participant.avatarUrl ? (
                  <AvatarImage src={participant.avatarUrl} alt={displayName} />
                ) : null}
                <AvatarFallback
                  className={cn(size === "xs" ? "text-[8px]" : "text-[10px]")}
                >
                  {getInitials(displayName)}
                </AvatarFallback>
              </Avatar>

              <AnimatePresence>
                {isActive && (
                  <motion.span
                    initial={
                      shouldReduceMotion
                        ? { opacity: 1 }
                        : { opacity: 0, y: 3, x: -2 }
                    }
                    animate={{ opacity: 1, y: 0, x: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 2, x: -2 }
                    }
                    transition={{
                      duration: shouldReduceMotion ? 0 : 0.18,
                      ease: "easeOut",
                    }}
                    className={cn(
                      "pointer-events-none absolute z-50 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-[10px] font-medium text-popover-foreground shadow-lg",
                      tooltipPlacement === "top"
                        ? "bottom-full left-1/2 -translate-x-1/2 mb-1.5"
                        : "left-full top-1/2 -translate-y-1/2 ml-1.5"
                    )}
                  >
                    {displayName}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </motion.div>
        );
      })}

      {hiddenCount > 0 && (
        <motion.div
          initial={false}
          animate={{
            x: expanded ? visibleParticipants.length * (spacing - overlap) : 0,
          }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 460, damping: 32, mass: 0.5 }
          }
          className="absolute top-0"
          style={{
            left: visibleParticipants.length * overlap,
            zIndex: 20,
          }}
        >
          <span
            className={cn(
              "inline-flex items-center justify-center rounded-full border border-border bg-muted text-[9px] font-medium text-muted-foreground",
              size === "md" && "size-7",
              size === "sm" && "size-6",
              size === "xs" && "size-4"
            )}
            aria-label={`${hiddenCount} more participants`}
          >
            +{hiddenCount}
          </span>
        </motion.div>
      )}
    </div>
  );
}

function getParticipantKey(
  participant: MeetingParticipantPreview,
  index: number
): string {
  if (participant.email) return participant.email.toLowerCase();
  if (participant.displayName)
    return `name:${participant.displayName.toLowerCase()}`;
  return `participant-${index}`;
}

function getDisplayName(
  participant: MeetingParticipantPreview,
  order: number
): string {
  if (participant.displayName?.trim()) return participant.displayName.trim();
  if (participant.email?.trim()) return participant.email.trim();
  return `Participant ${order}`;
}

function getInitials(name: string): string {
  const parts = name
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
