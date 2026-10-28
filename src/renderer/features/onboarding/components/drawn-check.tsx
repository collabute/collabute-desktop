import { motion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { EASE_OUT } from "../lib/motion";

/** A tick that draws itself in, for the moment something is allowed or done. */
export function DrawnCheck({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
    >
      <motion.circle
        cx="8"
        cy="8"
        r="7"
        stroke="currentColor"
        strokeOpacity={0.35}
        strokeWidth={1.25}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        style={{ originX: "50%", originY: "50%" }}
      />
      <motion.path
        d="M5 8.4l2 2 4-4.4"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.32, delay: 0.12, ease: EASE_OUT }}
      />
    </svg>
  );
}
