import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import {
  EASE_IN,
  EASE_OUT,
  GLIDE,
} from "@renderer/features/onboarding/lib/motion";
import type { AnchorRect } from "../lib/use-anchor-rect";

/** A rounded-rectangle hole cut out of an endless sheet, for clip-path. */
function holePath([left, top, width, height, radius]: number[]): string {
  const r = Math.min(radius, width / 2, height / 2);
  const right = left + width;
  const bottom = top + height;
  return `path(evenodd, "M-1 -1H100000V100000H-1Z M${left + r} ${top}H${right - r}A${r} ${r} 0 0 1 ${right} ${top + r}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 1 ${left} ${bottom - r}V${top + r}A${r} ${r} 0 0 1 ${left + r} ${top}Z")`;
}

/**
 * Dims the app around the current anchor and glides the opening from stop
 * to stop (or jumps and fades with reduced motion). The full-viewport layer
 * also takes every click, so nothing behind it can be used mid-tour.
 */
export function TourSpotlight({
  rect,
  stepKey,
}: {
  rect: AnchorRect | null;
  stepKey: string;
}) {
  const reduceMotion = useReducedMotion();
  const left = useMotionValue(0);
  const top = useMotionValue(0);
  const width = useMotionValue(0);
  const height = useMotionValue(0);
  const radius = useMotionValue(0);
  const clipPath = useTransform([left, top, width, height, radius], holePath);
  const placedKey = useRef<string | null>(null);
  const gliding = useRef(false);

  useEffect(() => {
    if (!rect) return;
    const targets = [
      [left, rect.left],
      [top, rect.top],
      [width, rect.width],
      [height, rect.height],
      [radius, rect.radius],
    ] as const;
    const moved = placedKey.current !== null && placedKey.current !== stepKey;
    placedKey.current = stepKey;
    if (reduceMotion || (!moved && !gliding.current)) {
      for (const [value, target] of targets) value.jump(target);
      return;
    }
    gliding.current = true;
    const controls = targets.map(([value, target]) =>
      animate(value, target, GLIDE)
    );
    void Promise.all(controls).then(() => {
      gliding.current = false;
    });
    return () => {
      for (const control of controls) control.stop();
    };
  }, [rect, stepKey, reduceMotion, left, top, width, height, radius]);

  return createPortal(
    <motion.div
      data-tour-layer=""
      aria-hidden
      className="no-drag pointer-events-auto fixed inset-0 z-50"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.3, ease: EASE_OUT } }}
      exit={{ opacity: 0, transition: { duration: 0.22, ease: EASE_IN } }}
    >
      <motion.div
        className="absolute inset-0 bg-black/40 dark:bg-black/60"
        style={{ clipPath }}
      />
      {rect ? (
        <motion.div
          key={stepKey}
          className="absolute left-0 top-0 shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--lavender)_70%,transparent),0_0_32px_-4px_color-mix(in_srgb,var(--lavender)_55%,transparent)]"
          style={{ x: left, y: top, width, height, borderRadius: radius }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: 0.35,
            delay: reduceMotion ? 0 : 0.12,
            ease: EASE_OUT,
          }}
        />
      ) : null}
    </motion.div>,
    document.body
  );
}
