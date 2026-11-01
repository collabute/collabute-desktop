import type { Transition } from "framer-motion";

/**
 * Onboarding motion. Short ease-outs for anything that enters, faster
 * ease-ins for anything that leaves, springs only where something follows
 * the person's input. Transform, opacity and small blurs only, so nothing
 * triggers layout. MotionConfig's reducedMotion="user" turns the movement
 * off; fades stay.
 */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN = [0.55, 0, 1, 0.45] as const;

/** Arriving content: up from a little below, out of a light blur. The blur is
 *  dropped once it lands, so text isn't left rasterised behind a filter. */
export const ENTER = {
  initial: { opacity: 0, y: 10, filter: "blur(4px)" },
  animate: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transitionEnd: { filter: "none" },
  },
  transition: { duration: 0.42, ease: EASE_OUT } satisfies Transition,
};

/** Leaving content goes quicker than it came, so the next thing isn't kept waiting. */
export const LEAVE = {
  opacity: 0,
  y: -6,
  filter: "blur(4px)",
  transition: { duration: 0.18, ease: EASE_IN } satisfies Transition,
};

/** Small swaps in place: a button becoming a badge, one hint replacing another. */
export const SWAP = {
  initial: { opacity: 0, scale: 0.92, filter: "blur(4px)" },
  animate: {
    opacity: 1,
    scale: 1,
    filter: "blur(0px)",
    transitionEnd: { filter: "none" },
  },
  exit: { opacity: 0, scale: 0.92, filter: "blur(4px)" },
  transition: { duration: 0.22, ease: EASE_OUT } satisfies Transition,
};

/** One line of status text replacing another. Text moves less than objects. */
export const TEXT_SWAP = {
  initial: { opacity: 0, y: 4, filter: "blur(2px)" },
  animate: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transitionEnd: { filter: "none" },
  },
  exit: { opacity: 0, y: -4, filter: "blur(2px)" },
  transition: { duration: 0.2, ease: EASE_OUT } satisfies Transition,
};

/** A section opening up below what's already there, pushing content down
 *  instead of making it jump. */
export const REVEAL = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: {
    height: { duration: 0.42, ease: EASE_OUT },
    opacity: { duration: 0.3, delay: 0.08, ease: EASE_OUT },
  } satisfies Transition,
};

/** Indicators that slide between options: the step rail, the role chips. */
export const GLIDE: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 42,
  mass: 0.8,
};

/** Gap between items that arrive together. */
export const STAGGER = 0.045;
