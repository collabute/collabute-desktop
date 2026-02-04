import { motion, useReducedMotion } from "framer-motion"
import { CheckCircle2, XCircle, Loader2, type LucideIcon } from "lucide-react"
import { getToolLabel } from "./artifacts/types"

interface ToolCallProgressProps {
  toolName: string
  status: "loading" | "complete" | "error"
  progress?: number // 0-100, optional for indeterminate progress
  className?: string
}

// Tool-specific icons mapping
const TOOL_ICONS: Record<string, LucideIcon> = {
  getUpcomingEvents: Loader2,
  getRecentMeetings: Loader2,
  getMeetingSummary: Loader2,
  getTaskSuggestions: Loader2,
  getCalendarEventsForDate: Loader2,
  // Add more tool-specific icons as needed
}

export function ToolCallProgress({
  toolName,
  status,
  progress,
  className,
}: ToolCallProgressProps) {
  const shouldReduceMotion = useReducedMotion()
  const label = getToolLabel(toolName)
  const ToolIcon = TOOL_ICONS[toolName] || Loader2

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
      className={`flex flex-col gap-2 p-3 bg-neutral-900/50 rounded-lg border border-neutral-800/50 min-h-[60px] ${className || ""}`}
    >
      <div className="flex items-center gap-2">
        {/* Status icon */}
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
        >
          {status === "complete" ? (
            <CheckCircle2 className="w-4 h-4 text-green-400" />
          ) : status === "error" ? (
            <XCircle className="w-4 h-4 text-red-400" />
          ) : (
            <motion.div
              animate={shouldReduceMotion ? {} : { rotate: 360 }}
              transition={{
                duration: 1,
                repeat: Infinity,
                ease: "linear",
              }}
            >
              <ToolIcon className="w-4 h-4 text-accent" />
            </motion.div>
          )}
        </motion.div>

        {/* Label */}
        <span className="text-sm text-neutral-300 flex-1">{label}</span>

        {/* Status badge */}
        {status === "complete" && (
          <motion.span
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-[10px] text-green-400 font-medium"
          >
            Done
          </motion.span>
        )}
        {status === "error" && (
          <motion.span
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-[10px] text-red-400 font-medium"
          >
            Error
          </motion.span>
        )}
      </div>

      {/* Progress bar */}
      {status === "loading" && (
        <div className="h-1 bg-neutral-800 rounded-full overflow-hidden">
          {progress !== undefined ? (
            // Determinate progress
            <motion.div
              className="h-full bg-accent rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: "easeOut" }}
            />
          ) : (
            // Indeterminate progress with shimmer
            <motion.div
              className="h-full bg-accent rounded-full"
              style={{ width: "40%" }}
              animate={shouldReduceMotion ? {} : {
                x: ["-100%", "300%"],
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
          )}
        </div>
      )}

      {/* Success animation */}
      {status === "complete" && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
          className="h-1 bg-green-400/20 rounded-full overflow-hidden"
        >
          <motion.div
            className="h-full bg-green-400 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: "100%" }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.4, ease: "easeOut" }}
          />
        </motion.div>
      )}

      {/* Error shake animation */}
      {status === "error" && (
        <motion.div
          initial={{ x: 0 }}
          animate={shouldReduceMotion ? {} : {
            x: [0, -4, 4, -4, 4, 0],
          }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.5 }}
          className="h-1 bg-red-400/20 rounded-full"
        />
      )}
    </motion.div>
  )
}
