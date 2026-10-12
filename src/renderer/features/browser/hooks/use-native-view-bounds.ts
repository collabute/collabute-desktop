import { useEffect, type RefObject } from "react";
import type { BrowserViewBounds } from "@shared/types/browser";
import { getBrowserApi } from "../lib/browser-api";

function measure(element: HTMLElement): BrowserViewBounds | null {
  const rect = element.getBoundingClientRect();
  const bounds = {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
  return bounds.width > 0 && bounds.height > 0 ? bounds : null;
}

/**
 * Keeps main's native page view on top of `pageRef` (window-relative CSS px).
 * Hidden (null bounds) when `visible` is false and on unmount.
 */
export function useNativeViewBounds(
  pageRef: RefObject<HTMLElement | null>,
  visible: boolean
): void {
  useEffect(() => {
    const api = getBrowserApi();
    const element = pageRef.current;
    if (!api) return;
    if (!visible || !element) {
      void api.setBounds(null).catch(() => undefined);
      return;
    }

    let frame = 0;
    let lastKey = "";
    const push = () => {
      frame = 0;
      const bounds = measure(element);
      const key = bounds
        ? `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`
        : "hidden";
      if (key === lastKey) return;
      lastKey = key;
      void api.setBounds(bounds).catch(() => undefined);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(push);
    };

    // The page area resizes with the split, the review panel and the agent
    // banner; the root catches window and sidebar changes that move it.
    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(element);
    resizeObserver.observe(document.documentElement);
    window.addEventListener("resize", schedule);
    schedule();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
      void api.setBounds(null).catch(() => undefined);
    };
  }, [pageRef, visible]);
}
