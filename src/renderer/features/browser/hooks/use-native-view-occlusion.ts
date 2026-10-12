import { useEffect, useState, type RefObject } from "react";

// Native views paint above all DOM, so anything layered over the page area
// would be invisible. Layers (Radix dialogs, overlays, popovers, menus,
// selects) portal straight into <body>; watching body's children is cheap
// and doesn't fire on chat streaming inside the app root.
const SETTLE_DELAY_MS = 180;
const SKIPPED_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "LINK",
  "TEMPLATE",
  "NOSCRIPT",
]);

function intersects(a: DOMRect, b: DOMRect): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

function hasLayerOver(page: HTMLElement): boolean {
  const pageRect = page.getBoundingClientRect();
  if (pageRect.width < 1 || pageRect.height < 1) return false;

  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (SKIPPED_TAGS.has(child.tagName) || child.contains(page)) continue;
    const rect = child.getBoundingClientRect();
    // Radix focus guards and sr-only live regions are zero or one pixel.
    if (rect.width < 4 || rect.height < 4) continue;
    const style = window.getComputedStyle(child);
    if (style.display === "none" || style.visibility === "hidden") continue;
    if (intersects(rect, pageRect)) return true;
  }
  return false;
}

/**
 * True while a portalled layer (dialog, popover, menu, select) overlaps the
 * page area, so the caller can hide the native view until it closes.
 */
export function useNativeViewOcclusion(
  pageRef: RefObject<HTMLElement | null>,
  enabled = true
): boolean {
  const [occluded, setOccluded] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setOccluded(false);
      return;
    }
    let frame = 0;
    let settleTimer: number | null = null;

    const check = () => {
      frame = 0;
      const page = pageRef.current;
      setOccluded(page ? hasLayerOver(page) : false);
    };
    const checkNextFrame = () => {
      if (!frame) frame = window.requestAnimationFrame(check);
    };
    const schedule = () => {
      checkNextFrame();
      // Popovers position themselves a frame or two after mounting.
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(checkNextFrame, SETTLE_DELAY_MS);
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true });
    schedule();

    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [enabled, pageRef]);

  return occluded;
}
