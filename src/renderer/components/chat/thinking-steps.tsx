import { useState } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { CaretDownIcon, CaretUpIcon, BrainIcon } from "@phosphor-icons/react"

interface ThinkingStep {
  id: string
  text: string
  timestamp: number
}

interface ThinkingStepsProps {
  steps?: ThinkingStep[]
  isThinking?: boolean
  className?: string
}

export function ThinkingSteps({
  steps = [],
  isThinking = false,
  className,
}: ThinkingStepsProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const shouldReduceMotion = useReducedMotion()

  // Don't render if no steps and not thinking
  if (!isThinking && steps.length === 0) {
    return null
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
      className={`bg-muted/30 rounded-lg border border-border/60 overflow-hidden ${className || ""}`}
    >
      {/* Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-muted/40 transition-colors"
      >
        <motion.div
          animate={isThinking && !shouldReduceMotion ? { rotate: 360 } : {}}
          transition={{
            duration: 2,
            repeat: isThinking ? Infinity : 0,
            ease: "linear",
          }}
        >
          <BrainIcon weight="fill" className="w-4 h-4 text-accent" />
        </motion.div>
        <span className="text-xs text-muted-foreground flex-1">
          {isThinking ? "AI is thinking..." : "Thinking steps"}
        </span>
        <motion.div
          animate={{ rotate: isExpanded ? 180 : 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
        >
          {isExpanded ? (
            <CaretUpIcon weight="fill" className="w-3 h-3 text-muted-foreground" />
          ) : (
            <CaretDownIcon weight="fill" className="w-3 h-3 text-muted-foreground" />
          )}
        </motion.div>
      </button>

      {/* Steps list */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 py-2 space-y-2">
              {steps.length === 0 && isThinking ? (
                <div className="text-xs text-muted-foreground italic">
                  Preparing reasoning steps...
                </div>
              ) : (
                steps.map((step, index) => (
                  <motion.div
                    key={step.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 0.2,
                      delay: index * 0.05,
                    }}
                    className="flex items-start gap-2 text-xs text-muted-foreground"
                  >
                    {/* Connection line */}
                    {index > 0 && (
                      <div className="absolute left-5 top-0 bottom-0 w-px bg-border" />
                    )}
                    {/* Step indicator */}
                    <div className="relative flex-shrink-0 w-2 h-2 rounded-full bg-accent mt-1.5" />
                    {/* Step text */}
                    <div className="flex-1 pt-0.5">{step.text}</div>
                  </motion.div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
