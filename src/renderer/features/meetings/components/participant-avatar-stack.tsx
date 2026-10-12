import { isRtl, t } from "@renderer/lib/i18n";
import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { MeetingParticipantPreview } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { avatarTint } from "@renderer/lib/ui/avatar-tint";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@renderer/components/ui/avatar";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@renderer/components/ui/popover";

interface ParticipantAvatarStackProps {
  participants: MeetingParticipantPreview[];
  totalCount: number;
  size?: "xs" | "sm" | "md";
  maxVisible?: number;
  tooltipPlacement?: "right" | "top";
  variant?: "animated" | "library";
  className?: string;
}

/** Horizontal offsets fan out toward the reading direction. */
const INLINE_DIRECTION = isRtl() ? -1 : 1;

/* ─────────────────────────────────────────────────────────
 * AVATAR STACK MOTION
 *
 *    0ms   stack shell starts expanding or collapsing
 *   30ms   avatars begin shifting (staggered)
 *   70ms   overflow badge follows the avatar motion
 *  Hover   active avatar lifts slightly; tooltip fades after
 * ───────────────────────────────────────────────────────── */
const AVATAR_STACK_MOTION = {
  shell: {
    type: "spring" as const,
    stiffness: 280,
    damping: 30,
    mass: 0.9,
  },
  avatarShift: {
    type: "spring" as const,
    stiffness: 320,
    damping: 30,
    mass: 0.78,
  },
  avatarFocus: {
    type: "spring" as const,
    stiffness: 420,
    damping: 32,
    mass: 0.6,
  },
  badgeShift: {
    type: "spring" as const,
    stiffness: 340,
    damping: 34,
    mass: 0.78,
  },
  shellLead: 0.03,
  avatarStagger: 0.03,
  collapseStagger: 0.024,
  badgeLead: 0.07,
  tooltipEnter: 0.06,
  tooltipIn: 0.22,
  tooltipOut: 0.16,
};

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
  variant = "animated",
  className,
}: ParticipantAvatarStackProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const { px, overlap, spacing, avatarSize } = SIZE_CONFIG[size];
  const collapsedStep = Math.max(px - overlap, 1);

  const visibleParticipants = useMemo(
    () => participants.slice(0, maxVisible),
    [participants, maxVisible]
  );

  if (totalCount <= 0 || visibleParticipants.length === 0) return null;

  if (variant === "library") {
    return (
      <LibraryParticipantAvatarStack
        participants={participants}
        totalCount={totalCount}
        visibleParticipants={visibleParticipants}
        size={size}
        className={className}
      />
    );
  }

  const hiddenCount = Math.max(totalCount - visibleParticipants.length, 0);
  const collapsedWidth =
    visibleParticipants.length > 0
      ? px +
        (visibleParticipants.length - 1) * collapsedStep +
        (hiddenCount > 0 ? collapsedStep : 0)
      : px;
  const expandedWidth =
    visibleParticipants.length > 0
      ? px +
        (visibleParticipants.length - 1) * spacing +
        (hiddenCount > 0 ? spacing : 0)
      : px;

  return (
    <motion.div
      initial={false}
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
      animate={{ width: expanded ? expandedWidth : collapsedWidth }}
      transition={
        shouldReduceMotion ? { duration: 0 } : AVATAR_STACK_MOTION.shell
      }
      style={{ height: px }}
    >
      {visibleParticipants.map((participant, index) => {
        const displayName = getDisplayName(participant, index + 1);
        const left = index * collapsedStep;
        const translateX = expanded ? index * (spacing - collapsedStep) : 0;
        const isActive = activeIndex === index;
        const shiftDelay = shouldReduceMotion
          ? 0
          : getAvatarShiftDelay(index, visibleParticipants.length, expanded);

        return (
          <motion.div
            key={getParticipantKey(participant, index)}
            className="absolute top-0"
            initial={false}
            animate={{
              x: translateX * INLINE_DIRECTION,
              y: isActive ? -2 : 0,
              scale: isActive ? 1.06 : 1,
            }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : {
                    x: {
                      ...AVATAR_STACK_MOTION.avatarShift,
                      delay: shiftDelay,
                    },
                    y: AVATAR_STACK_MOTION.avatarFocus,
                    scale: AVATAR_STACK_MOTION.avatarFocus,
                  }
            }
            style={{
              insetInlineStart: left,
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
                  className={cn(size === "xs" ? "text-[8px]" : "text-micro")}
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
                        : { opacity: 0, y: 3, x: -2 * INLINE_DIRECTION }
                    }
                    animate={{ opacity: 1, y: 0, x: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            y: 2,
                            x: -2 * INLINE_DIRECTION,
                            transition: {
                              duration: AVATAR_STACK_MOTION.tooltipOut,
                              ease: "easeOut",
                            },
                          }
                    }
                    transition={{
                      duration: shouldReduceMotion
                        ? 0
                        : AVATAR_STACK_MOTION.tooltipIn,
                      delay: shouldReduceMotion
                        ? 0
                        : AVATAR_STACK_MOTION.tooltipEnter,
                      ease: "easeOut",
                    }}
                    className={cn(
                      "pointer-events-none absolute z-50 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-micro font-medium text-popover-foreground shadow-lg",
                      tooltipPlacement === "top"
                        ? "bottom-full left-1/2 -translate-x-1/2 mb-1.5"
                        : "start-full top-1/2 -translate-y-1/2 ms-1.5"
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
            x: expanded
              ? visibleParticipants.length *
                (spacing - collapsedStep) *
                INLINE_DIRECTION
              : 0,
          }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : {
                  ...AVATAR_STACK_MOTION.badgeShift,
                  delay: getBadgeShiftDelay(
                    visibleParticipants.length,
                    expanded
                  ),
                }
          }
          className="absolute -top-0.5"
          style={{
            insetInlineStart: visibleParticipants.length * collapsedStep,
            zIndex: 50,
          }}
        >
          <span
            className={cn(
              "inline-flex items-center justify-center rounded-full border border-border bg-muted text-[9px] font-medium leading-none text-muted-foreground ring-1 ring-border/90",
              size === "md" && "size-7",
              size === "sm" && "size-6",
              size === "xs" && "size-4"
            )}
            aria-label={t("{count} more participants", { count: hiddenCount })}
          >
            +{hiddenCount}
          </span>
        </motion.div>
      )}
    </motion.div>
  );
}

function LibraryParticipantAvatarStack({
  participants,
  totalCount,
  visibleParticipants,
  size,
  className,
}: {
  participants: MeetingParticipantPreview[];
  totalCount: number;
  visibleParticipants: MeetingParticipantPreview[];
  size: "xs" | "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const avatarSize = SIZE_CONFIG[size].avatarSize;
  const hiddenCount = Math.max(totalCount - visibleParticipants.length, 0);
  const unlistedCount = Math.max(totalCount - participants.length, 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button
          type="button"
          aria-label={
            totalCount === 1
              ? t("View 1 meeting participant")
              : t("View {count} meeting participants", { count: totalCount })
          }
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((current) => !current);
          }}
          onPointerEnter={() => setOpen(true)}
          onPointerLeave={() => setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          className={cn(
            "flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
            className
          )}
        >
          <span className="flex -space-x-1 rtl:space-x-reverse">
            {visibleParticipants.map((participant, index) => {
              const displayName = getDisplayName(participant, index + 1);
              return (
                <Avatar
                  key={getParticipantKey(participant, index)}
                  size={avatarSize}
                  className={cn(
                    "ring-2 ring-background",
                    size === "md" && "size-7",
                    size === "sm" && "size-6",
                    size === "xs" && "size-4"
                  )}
                >
                  {participant.avatarUrl ? (
                    <AvatarImage
                      src={participant.avatarUrl}
                      alt={displayName}
                    />
                  ) : null}
                  <AvatarFallback
                    className={cn(
                      "font-semibold text-[#2b2333]",
                      size === "xs" ? "text-[8px]" : "text-[9.5px]"
                    )}
                    style={{
                      backgroundColor: avatarTint(
                        participant.email ?? displayName
                      ),
                    }}
                  >
                    {getInitials(displayName)}
                  </AvatarFallback>
                </Avatar>
              );
            })}
            {hiddenCount > 0 ? (
              <span
                className={cn(
                  "relative inline-flex items-center justify-center rounded-full bg-muted font-mono text-[9px] leading-none text-muted-foreground ring-2 ring-background",
                  size === "md" && "size-7",
                  size === "sm" && "size-6",
                  size === "xs" && "size-4"
                )}
                aria-hidden="true"
              >
                +{hiddenCount}
              </span>
            ) : null}
          </span>
        </button>
      </PopoverAnchor>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        avoidCollisions
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="pointer-events-none !w-60 !rounded-lg !p-2"
      >
        <div className="max-h-56 space-y-0.5 overflow-y-auto">
          {participants.map((participant, index) => {
            const displayName = getDisplayName(participant, index + 1);
            const email = participant.email?.trim();
            return (
              <div
                key={getParticipantKey(participant, index)}
                className="flex items-center gap-2 rounded-md px-1.5 py-1.5"
              >
                <Avatar size="sm" className="size-6 ring-1 ring-border/90">
                  {participant.avatarUrl ? (
                    <AvatarImage src={participant.avatarUrl} alt="" />
                  ) : null}
                  <AvatarFallback className="text-[9px]">
                    {getInitials(displayName)}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span
                    dir="auto"
                    className="block truncate text-caption font-medium text-popover-foreground"
                  >
                    {displayName}
                  </span>
                  {email && email !== displayName ? (
                    <span className="block truncate text-[9px] text-muted-foreground">
                      {email}
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
        {unlistedCount > 0 ? (
          <p className="mt-1.5 border-t border-border/70 px-1.5 pt-1.5 text-[9px] text-muted-foreground">
            {unlistedCount === 1
              ? t("1 additional participant")
              : t("{count} additional participants", {
                  count: unlistedCount,
                })}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function getAvatarShiftDelay(
  index: number,
  visibleCount: number,
  expanded: boolean
): number {
  if (expanded) {
    return (
      AVATAR_STACK_MOTION.shellLead + index * AVATAR_STACK_MOTION.avatarStagger
    );
  }

  return (visibleCount - index - 1) * AVATAR_STACK_MOTION.collapseStagger;
}

function getBadgeShiftDelay(visibleCount: number, expanded: boolean): number {
  if (expanded) {
    return (
      AVATAR_STACK_MOTION.shellLead +
      Math.max(visibleCount - 1, 0) * AVATAR_STACK_MOTION.avatarStagger
    );
  }

  return AVATAR_STACK_MOTION.collapseStagger;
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
  return t("Participant {number}", { number: order });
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
