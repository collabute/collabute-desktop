import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_IN, EASE_OUT } from "@renderer/features/onboarding/lib/motion";
import type { AnchorRect } from "../lib/use-anchor-rect";

/** The stop being lit: a step and its anchor's rectangle. */
export interface TourSpot {
  key: string;
  rect: AnchorRect;
}

const DIM = "absolute bg-[var(--tour-dim)]";

/**
 * Dims the app around the current anchor. The dim is four flat bands and
 * four small corner pieces around the opening, so nothing the size of the
 * window is painted or animated after the tour fades in: going to the next
 * stop closes the old opening and opens the new one, and only those two
 * rectangles change. The layer takes every click, so nothing behind it can
 * be used mid-tour.
 */
export function TourSpotlight({ spot }: { spot: TourSpot | null }) {
  return createPortal(
    <motion.div
      data-tour-layer=""
      aria-hidden
      className="no-drag pointer-events-auto fixed inset-0 z-50 overflow-hidden [--tour-dim:rgb(0_0_0/0.4)] dark:[--tour-dim:rgb(0_0_0/0.6)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.25, ease: EASE_OUT } }}
      exit={{ opacity: 0, transition: { duration: 0.2, ease: EASE_IN } }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {spot ? <Opening key={spot.key} rect={spot.rect} /> : null}
      </AnimatePresence>
    </motion.div>,
    document.body
  );
}

function Opening({ rect }: { rect: AnchorRect }) {
  const scale = window.devicePixelRatio || 1;
  const snap = (value: number) => Math.round(value * scale) / scale;
  const left = Math.max(0, snap(rect.left));
  const top = Math.max(0, snap(rect.top));
  const right = snap(rect.left + rect.width);
  const bottom = snap(rect.top + rect.height);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  const radius = snap(Math.min(rect.radius, width / 2, height / 2));
  const corner = (x: 0 | 1, y: 0 | 1) => ({
    left: x ? right - radius : left,
    top: y ? bottom - radius : top,
    width: radius,
    height: radius,
    background: `radial-gradient(circle at ${x ? 0 : 100}% ${y ? 0 : 100}%, transparent ${radius - 0.5}px, var(--tour-dim) ${radius + 0.5}px)`,
  });
  const opening = { left, top, width, height, borderRadius: radius };

  return (
    <>
      <div className={DIM} style={{ left: 0, top: 0, right: 0, height: top }} />
      <div
        className={DIM}
        style={{ left: 0, top: bottom, right: 0, bottom: 0 }}
      />
      <div className={DIM} style={{ left: 0, top, width: left, height }} />
      <div className={DIM} style={{ left: right, top, right: 0, height }} />
      <div className="absolute" style={corner(0, 0)} />
      <div className="absolute" style={corner(1, 0)} />
      <div className="absolute" style={corner(0, 1)} />
      <div className="absolute" style={corner(1, 1)} />
      <motion.div
        className={DIM}
        style={opening}
        initial={{ opacity: 1 }}
        animate={{
          opacity: 0,
          transition: { duration: 0.22, ease: EASE_OUT },
        }}
        exit={{ opacity: 1, transition: { duration: 0.12, ease: EASE_IN } }}
      />
      <motion.div
        className="absolute shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--lavender)_70%,transparent),0_0_32px_-4px_color-mix(in_srgb,var(--lavender)_55%,transparent)]"
        style={opening}
        initial={{ opacity: 0 }}
        animate={{
          opacity: 1,
          transition: { duration: 0.22, delay: 0.06, ease: EASE_OUT },
        }}
        exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_IN } }}
      />
    </>
  );
}
