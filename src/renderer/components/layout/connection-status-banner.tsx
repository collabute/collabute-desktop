import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";

type ConnectionStatusBannerProps = {
  isOnline: boolean;
};

export function ConnectionStatusBanner({ isOnline }: ConnectionStatusBannerProps) {
  const [showReconnected, setShowReconnected] = useState(false);
  const wasOnlineRef = useRef(isOnline);

  useEffect(() => {
    if (isOnline && !wasOnlineRef.current) {
      setShowReconnected(true);
      const timer = window.setTimeout(() => {
        setShowReconnected(false);
      }, 3000);
      return () => window.clearTimeout(timer);
    }

    if (!isOnline) {
      setShowReconnected(false);
    }

    wasOnlineRef.current = isOnline;
  }, [isOnline]);

  const isVisible = !isOnline || showReconnected;
  const message = isOnline
    ? "Back online"
    : "You're offline - some features may be unavailable";

  return (
    <div
      className={cn(
        "fixed top-0 left-0 right-0 z-50 flex justify-center px-4 transition-transform duration-300",
        isVisible ? "translate-y-0" : "-translate-y-full",
      )}
      aria-live="polite"
    >
      <div
        className={cn(
          "mt-2 rounded-full px-3 py-1 text-xs font-medium shadow-md",
          isOnline
            ? "bg-emerald-500 text-white"
            : "bg-amber-500 text-black",
        )}
      >
        {message}
      </div>
    </div>
  );
}
