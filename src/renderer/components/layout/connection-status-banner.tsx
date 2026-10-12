import { useEffect, useRef, useState } from "react";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";

type ConnectionStatusBannerProps = {
  isOnline: boolean;
};

export function ConnectionStatusBanner({
  isOnline,
}: ConnectionStatusBannerProps) {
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
    ? t("Back online")
    : t("Connection interrupted. Reconnecting…");

  if (!isVisible) {
    return null;
  }

  return (
    <div
      className="fixed top-0 inset-x-0 z-50 flex justify-center px-4"
      aria-live="polite"
    >
      <div
        className={cn(
          "ui-page-enter mt-2 max-w-full rounded-xl border px-3 py-2 text-center text-xs font-medium shadow-sm",
          isOnline
            ? "border-success/30 bg-background text-success"
            : "border-warning/30 bg-background text-foreground"
        )}
      >
        {message}
      </div>
    </div>
  );
}
