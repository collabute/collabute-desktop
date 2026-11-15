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

// Portal roots can be full-viewport, transparent containers that stay mounted
// while their content comes and goes, so a layer only counts when something
// inside it actually paints over the page area.
const MAX_NODES_PER_LAYER = 400;

function paintsOwnBox(style: CSSStyleDeclaration): boolean {
  const background = style.backgroundColor;
  const transparentBackground =
    background === "transparent" || /rgba\([^)]*,\s*0\)$/.test(background);
  return (
    !transparentBackground ||
    style.backgroundImage !== "none" ||
    style.boxShadow !== "none" ||
    (style.backdropFilter !== "" && style.backdropFilter !== "none")
  );
}

function layerPaintsOver(layer: HTMLElement, pageRect: DOMRect): boolean {
  const queue: Element[] = [layer];
  let visited = 0;
  while (queue.length > 0 && visited < MAX_NODES_PER_LAYER) {
    const node = queue.shift()!;
    visited += 1;
    const style = window.getComputedStyle(node);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0"
    ) {
      continue;
    }
    const rect = node.getBoundingClientRect();
    // Radix focus guards and sr-only live regions are zero or one pixel.
    const sized = rect.width >= 4 && rect.height >= 4;
    if (sized && intersects(rect, pageRect)) {
      const isLeaf = node.childElementCount === 0;
      if (paintsOwnBox(style) || (isLeaf && node.textContent?.trim())) {
        return true;
      }
      if (
        isLeaf &&
        /^(IMG|SVG|CANVAS|VIDEO|IFRAME|INPUT|TEXTAREA|SELECT|BUTTON)$/i.test(
          node.tagName
        )
      ) {
        return true;
      }
    }
    // Children can overflow a zero-size or offscreen wrapper, so always descend.
    for (const child of Array.from(node.children)) queue.push(child);
  }
  return false;
}

function hasLayerOver(page: HTMLElement): boolean {
  const pageRect = page.getBoundingClientRect();
  if (pageRect.width < 1 || pageRect.height < 1) return false;

  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (SKIPPED_TAGS.has(child.tagName) || child.contains(page)) continue;
    if (layerPaintsOver(child, pageRect)) return true;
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

    // Body's direct children catch new portals; layers that stay mounted
    // can fill in later, so watch inside them too.
    // The app root is skipped so chat streaming doesn't trigger checks.
    const layerObserver = new MutationObserver(schedule);
    const observeLayers = () => {
      layerObserver.disconnect();
      for (const child of Array.from(document.body.children)) {
        if (child.id === "root" || SKIPPED_TAGS.has(child.tagName)) continue;
        layerObserver.observe(child, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["style", "class", "data-state", "hidden"],
        });
      }
    };
    const observer = new MutationObserver(() => {
      observeLayers();
      schedule();
    });
    observer.observe(document.body, { childList: true });
    observeLayers();
    schedule();

    return () => {
      observer.disconnect();
      layerObserver.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [enabled, pageRef]);

  return occluded;
}
