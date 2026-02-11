import { motion, AnimatePresence } from "framer-motion";
import { SparkleIcon, CheckIcon } from "@phosphor-icons/react";
import { Avatar, AvatarImage, AvatarFallback } from "../ui/avatar";
import { cn } from "../../lib/utils";
import type { AssigneeSuggestion } from "../../../shared/types";

interface AutoAssignRowProps {
  suggestions: AssigneeSuggestion[];
  isLoading: boolean;
  assignedId: string | null;
  assignedName: string | null;
  isAssigning: boolean;
  onSelect: (suggestion: AssigneeSuggestion) => void;
}

/** Extract initials from a name (e.g., "John Doe" → "JD") */
function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Confidence-based ring color */
function confidenceRingClass(confidence: number): string {
  if (confidence >= 0.8) return "ring-green-400/60";
  if (confidence >= 0.6) return "ring-amber-400/60";
  return "ring-muted-foreground/40";
}

export function AutoAssignRow({
  suggestions,
  isLoading,
  assignedId,
  assignedName,
  isAssigning,
  onSelect,
}: AutoAssignRowProps) {
  return (
    <AnimatePresence mode="wait">
      {/* Loading state */}
      {isLoading && (
        <motion.div
          key="loading"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="flex items-center gap-3 pt-3 overflow-hidden"
        >
          <SparkleIcon
            size={14}
            weight="fill"
            className="text-primary animate-pulse shrink-0"
          />
          <span className="text-[11px] text-muted-foreground">
            Finding best match
          </span>
          <div className="flex items-center gap-1.5">
            {[0, 150, 300].map((delay) => (
              <div
                key={delay}
                className="size-6 rounded-full bg-muted animate-pulse"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </div>
        </motion.div>
      )}

      {/* Suggestions state */}
      {!isLoading && !assignedId && suggestions.length > 0 && (
        <motion.div
          key="suggestions"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="flex flex-col gap-1.5 pt-3 overflow-hidden"
        >
          <div className="flex items-center gap-1.5">
            <SparkleIcon
              size={12}
              weight="fill"
              className="text-primary/60 shrink-0"
            />
            <span className="text-[11px] text-muted-foreground">
              Suggested assignees
            </span>
          </div>
          <motion.div
            className="flex flex-col gap-1"
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.08 } },
            }}
          >
            {suggestions.map((suggestion) => (
              <motion.button
                key={suggestion.memberExternalId}
                type="button"
                onClick={() => onSelect(suggestion)}
                disabled={isAssigning}
                variants={{
                  hidden: { x: -8, opacity: 0 },
                  visible: {
                    x: 0,
                    opacity: 1,
                    transition: { type: "spring", stiffness: 400, damping: 25 },
                  },
                }}
                className={cn(
                  "flex items-center gap-2 px-2 py-1.5 rounded-md w-full",
                  "hover:bg-muted/80 transition-colors",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                )}
              >
                <Avatar
                  size="sm"
                  className={cn(
                    "ring-2 shrink-0",
                    confidenceRingClass(suggestion.confidence),
                  )}
                >
                  {suggestion.memberAvatarUrl ? (
                    <AvatarImage src={suggestion.memberAvatarUrl} />
                  ) : null}
                  <AvatarFallback>
                    {getInitials(suggestion.memberName)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col items-start min-w-0 flex-1">
                  <span className="text-[11px] font-medium text-foreground leading-tight truncate max-w-full">
                    {suggestion.memberName}
                  </span>
                  <span className="text-[9px] text-muted-foreground leading-tight line-clamp-1 max-w-full">
                    {suggestion.reason}
                  </span>
                </div>
                <span className="text-[9px] text-muted-foreground/60 tabular-nums shrink-0">
                  {Math.round(suggestion.confidence * 100)}%
                </span>
              </motion.button>
            ))}
          </motion.div>
        </motion.div>
      )}

      {/* Assigned state */}
      {assignedId && (
        <motion.div
          key="assigned"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="flex items-center gap-2 pt-3 overflow-hidden"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{
              type: "spring",
              stiffness: 500,
              damping: 25,
              delay: 0.1,
            }}
          >
            <CheckIcon
              size={14}
              weight="bold"
              className="text-green-400"
            />
          </motion.div>
          <span className="text-[11px] text-green-400">
            Assigned to {assignedName}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
