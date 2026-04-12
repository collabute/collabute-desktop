import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircleIcon,
  XCircleIcon,
  SpinnerIcon,
} from "@renderer/lib/hugeicons";
import { cn } from "../../lib/utils";
import { getToolIcon, getToolLabel } from "./artifacts/types";

interface ToolCallProgressProps {
  toolName: string;
  status: "loading" | "complete" | "error";
  progress?: number; // 0-100, optional for indeterminate progress
  className?: string;
}

export function ToolCallProgress({
  toolName,
  status,
  className,
}: ToolCallProgressProps) {
  const shouldReduceMotion = useReducedMotion();
  const label = getToolLabel(
    toolName,
    status === "complete" ? "complete" : status === "error" ? "error" : "active"
  );
  const toolIcon = getToolIcon(toolName);
  const ToolIcon = toolIcon.icon;
  const StatusIcon =
    status === "complete"
      ? CheckCircleIcon
      : status === "error"
        ? XCircleIcon
        : SpinnerIcon;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground",
        className
      )}
    >
      <ToolIcon className={cn("h-3.5 w-3.5", toolIcon.className)} />
      <span className="flex-1 truncate">{label}</span>
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
      >
        {status === "loading" ? (
          <motion.div
            animate={shouldReduceMotion ? {} : { rotate: 360 }}
            transition={{
              duration: 1,
              repeat: Infinity,
              ease: "linear",
            }}
          >
            <StatusIcon className="h-3.5 w-3.5 text-muted-foreground" />
          </motion.div>
        ) : (
          <StatusIcon
            className={cn(
              "h-3.5 w-3.5",
              status === "complete" ? "text-green-400" : "text-red-400"
            )}
          />
        )}
      </motion.div>
    </motion.div>
  );
}
