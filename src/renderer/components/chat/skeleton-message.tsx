import { motion, useReducedMotion } from "framer-motion"

interface SkeletonMessageProps {
  className?: string
  showShimmer?: boolean
}

export function SkeletonMessage({
  className,
  showShimmer = true,
}: SkeletonMessageProps) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
      className={`flex justify-start ${className || ""}`}
    >
      <div className="max-w-[85%] bg-neutral-900 rounded-2xl px-4 py-3 space-y-2">
        {/* Shimmer effect */}
        {showShimmer && !shouldReduceMotion && (
          <motion.div
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent"
            animate={{
              x: ["-100%", "100%"],
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: "linear",
            }}
            style={{ pointerEvents: "none" }}
          />
        )}

        {/* Skeleton lines */}
        <div className="space-y-2 relative">
          <motion.div
            className="h-4 bg-neutral-800 rounded"
            initial={{ width: "80%" }}
            animate={shouldReduceMotion ? {} : {
              width: ["80%", "85%", "80%"],
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
          <motion.div
            className="h-4 bg-neutral-800 rounded"
            initial={{ width: "60%" }}
            animate={shouldReduceMotion ? {} : {
              width: ["60%", "65%", "60%"],
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.2,
            }}
          />
          <motion.div
            className="h-4 bg-neutral-800 rounded"
            initial={{ width: "70%" }}
            animate={shouldReduceMotion ? {} : {
              width: ["70%", "75%", "70%"],
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.4,
            }}
          />
        </div>
      </div>
    </motion.div>
  )
}

interface SkeletonArtifactProps {
  className?: string
}

export function SkeletonArtifact({ className }: SkeletonArtifactProps) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
      className={`bg-neutral-900/50 rounded-lg border border-neutral-800/50 p-4 ${className || ""}`}
    >
      <div className="space-y-3">
        {/* Header skeleton */}
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-neutral-800 rounded" />
          <div className="h-4 bg-neutral-800 rounded flex-1 max-w-[200px]" />
        </div>
        {/* Content skeleton */}
        <div className="space-y-2">
          <div className="h-3 bg-neutral-800 rounded w-full" />
          <div className="h-3 bg-neutral-800 rounded w-3/4" />
        </div>
      </div>
    </motion.div>
  )
}
