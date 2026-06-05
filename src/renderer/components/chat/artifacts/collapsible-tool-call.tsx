import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useState, type ComponentType, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "../../../lib/utils";

interface CollapsibleToolCallProps {
  label: string;
  icon: ComponentType<{ className?: string }>;
  iconClassName?: string;
  children: ReactNode;
  defaultExpanded?: boolean;
  hideHeader?: boolean;
  className?: string;
}

export function CollapsibleToolCall({
  label,
  icon: Icon,
  iconClassName,
  children,
  defaultExpanded = false,
  hideHeader = false,
  className,
}: CollapsibleToolCallProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded || hideHeader);
  const shouldReduceMotion = useReducedMotion();

  if (hideHeader) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
        className={cn("w-full", className)}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
      className={cn("w-full", className)}
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
      >
        <Icon className={cn("shrink-0 transition-colors", iconClassName)} />
        <span className="flex-1 truncate">{label}</span>
        <motion.div
          animate={{ rotate: isExpanded ? 90 : 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
          className="text-muted-foreground"
        >
          <HugeiconsIcon icon={ArrowRight01Icon} className="shrink-0 transition-colors" />
        </motion.div>
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
            className="overflow-hidden pt-2"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
