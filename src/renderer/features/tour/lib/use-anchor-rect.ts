import { useEffect, useState } from "react";

/** How long a step waits for its anchor to appear with a size before it's passed over. */
export const ANCHOR_GRACE_MS = 500;

/** The anchor's padded rectangle in viewport pixels, with a corner radius that suits it. */
export interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
}

export type AnchorState =
  | { status: "pending" }
  | { status: "found"; rect: AnchorRect }
  | { status: "missing" };

type Tracked = AnchorState & { anchor: string };

function cornerRadius(element: Element, box: DOMRect): number {
  const raw = window.getComputedStyle(element).borderTopLeftRadius;
  const value = Number.parseFloat(raw) || 0;
  return raw.endsWith("%")
    ? (Math.min(box.width, box.height) * value) / 100
    : value;
}

function sameRect(a: AnchorRect, b: AnchorRect): boolean {
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.height === b.height &&
    a.radius === b.radius
  );
}

/**
 * Follows the element marked `data-tour-anchor="<anchor>"` while a step is
 * showing: its rectangle through resizes and scrolling, batched per frame.
 * The anchor is scrolled into view once when found. It reports "missing" when
 * the anchor isn't there with a size within the grace period; it never
 * navigates or changes app state to find one.
 */
export function useAnchorRect(anchor: string, padding = 8): AnchorState {
  const [tracked, setTracked] = useState<Tracked>({
    anchor,
    status: "pending",
  });

  useEffect(() => {
    const selector = `[data-tour-anchor="${CSS.escape(anchor)}"]`;
    let element: Element | null = null;
    let frame = 0;
    let deadline = performance.now() + ANCHOR_GRACE_MS;
    let lost = true;
    let scrolled = false;
    let stopped = false;

    const measure = () => {
      frame = 0;
      if (stopped) return;
      if (!element?.isConnected) {
        resize.disconnect();
        element = document.querySelector(selector);
        if (element) resize.observe(element);
      }
      const box = element?.getBoundingClientRect();
      if (!element || !box || box.width === 0 || box.height === 0) {
        if (!lost) {
          lost = true;
          deadline = performance.now() + ANCHOR_GRACE_MS;
        }
        if (performance.now() >= deadline) {
          stopped = true;
          setTracked({ anchor, status: "missing" });
          return;
        }
        setTracked((previous) =>
          previous.anchor === anchor && previous.status === "pending"
            ? previous
            : { anchor, status: "pending" }
        );
        frame = window.requestAnimationFrame(measure);
        return;
      }
      lost = false;
      if (!scrolled) {
        scrolled = true;
        element.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      const rect: AnchorRect = {
        left: box.left - padding,
        top: box.top - padding,
        width: box.width + padding * 2,
        height: box.height + padding * 2,
        radius: Math.min(
          Math.max(cornerRadius(element, box) + padding, 8),
          (Math.min(box.width, box.height) + padding * 2) / 2
        ),
      };
      setTracked((previous) =>
        previous.anchor === anchor &&
        previous.status === "found" &&
        sameRect(previous.rect, rect)
          ? previous
          : { anchor, status: "found", rect }
      );
    };

    const schedule = () => {
      if (!frame && !stopped) frame = window.requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule);

    measure();
    window.addEventListener("scroll", schedule, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", schedule);
    return () => {
      stopped = true;
      if (frame) window.cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, [anchor, padding]);

  if (tracked.anchor !== anchor) return { status: "pending" };
  if (tracked.status === "found")
    return { status: "found", rect: tracked.rect };
  return { status: tracked.status };
}
