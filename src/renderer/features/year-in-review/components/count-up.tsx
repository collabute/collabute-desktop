import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { formatNumber } from "@renderer/lib/i18n";

/** A headline number that counts up over 1.3 s, as in the mockup; still under reduced motion. */
export function CountUp({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);

  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    const start = performance.now() + 250;
    const duration = 1300;
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);

  return <span>{formatNumber(shown)}</span>;
}
