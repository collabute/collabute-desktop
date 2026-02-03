import type { ReactNode } from "react"
import { motion, type HTMLMotionProps, type Variants } from "framer-motion"
import { cn } from "../../lib/utils"

// Suggestions container
interface SuggestionsProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children?: ReactNode
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
}

export function Suggestions({ className, children, ...props }: SuggestionsProps) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={cn(
        "flex flex-wrap items-center justify-center gap-2",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}

// Individual suggestion chip
interface SuggestionProps extends Omit<HTMLMotionProps<"button">, "onClick" | "children"> {
  suggestion: string
  onClick?: (suggestion: string) => void
  children?: ReactNode
}

const itemVariants: Variants = {
  hidden: { opacity: 0, scale: 0.8, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 24,
    },
  },
}

export function Suggestion({
  suggestion,
  onClick,
  className,
  children,
  ...props
}: SuggestionProps) {
  const handleClick = () => {
    onClick?.(suggestion)
  }

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      variants={itemVariants}
      whileHover={{ scale: 1.05, y: -2 }}
      whileTap={{ scale: 0.95 }}
      className={cn(
        "rounded-full border border-neutral-700 bg-neutral-800/50 px-4 py-2 text-sm text-neutral-300 transition-colors hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-violet-300",
        className
      )}
      {...props}
    >
      {children ?? suggestion}
    </motion.button>
  )
}

// Default suggestions for meetings
export const DEFAULT_MEETING_SUGGESTIONS = [
  "Summarize the key points",
  "What action items were discussed?",
  "What decisions were made?",
  "Who said what about the project?",
]
