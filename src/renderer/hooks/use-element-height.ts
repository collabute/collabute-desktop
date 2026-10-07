import { useLayoutEffect, useState } from "react";

/**
 * Tracks an element's rendered height. Returns a callback ref so it works
 * with elements that mount conditionally.
 */
export function useElementHeight<T extends HTMLElement>(): [
  (node: T | null) => void,
  number,
] {
  const [node, setNode] = useState<T | null>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    if (!node) return;

    setHeight(node.offsetHeight);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setHeight(entry.borderBoxSize[0]?.blockSize ?? node.offsetHeight);
    });
    observer.observe(node);

    return () => observer.disconnect();
  }, [node]);

  return [setNode, height];
}
