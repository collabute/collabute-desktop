import { useState, useEffect, useRef } from "react";

/**
 * Hook to throttle audio level updates using requestAnimationFrame
 * Updates UI at max 30fps instead of every chunk to reduce re-renders
 */
export function useThrottledAudioLevel(
  audioLevel: number,
  maxFps: number = 30,
): number {
  const [throttledLevel, setThrottledLevel] = useState(audioLevel);
  const latestLevelRef = useRef(audioLevel);
  const rafIdRef = useRef<number | null>(null);
  const lastUpdateRef = useRef<number>(0);

  // Update latest value immediately
  useEffect(() => {
    latestLevelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const minInterval = 1000 / maxFps; // e.g., 33ms for 30fps

    const updateThrottled = () => {
      const now = Date.now();
      const timeSinceLastUpdate = now - lastUpdateRef.current;

      if (timeSinceLastUpdate >= minInterval) {
        // Only update if value changed significantly (>5% difference)
        const currentLevel = latestLevelRef.current;
        // Use functional update to avoid dependency on throttledLevel
        setThrottledLevel((prevLevel) => {
          const diff = Math.abs(currentLevel - prevLevel);
          const threshold = 0.05; // 5% threshold

          if (diff >= threshold || currentLevel === 0) {
            lastUpdateRef.current = now;
            return currentLevel;
          }
          return prevLevel;
        });
      }

      // Schedule next update
      rafIdRef.current = requestAnimationFrame(updateThrottled);
    };

    // Start the animation frame loop
    rafIdRef.current = requestAnimationFrame(updateThrottled);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [maxFps]); // Removed throttledLevel from dependencies to prevent infinite loops

  return throttledLevel;
}
