import { useEffect, useState } from "react";

/**
 * Current time, refreshed on each minute boundary and when the window regains
 * focus (timers drift while the Mac sleeps).
 */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const current = new Date();
      const delay =
        60_000 - (current.getSeconds() * 1000 + current.getMilliseconds());
      timeout = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, delay + 50);
    };
    const refresh = () => setNow(new Date());

    schedule();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return now;
}
