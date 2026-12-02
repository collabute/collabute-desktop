import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { YearInReviewData } from "@shared/year-in-review";
import { t } from "@renderer/lib/i18n";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { YEAR_IN_REVIEW_EVENTS } from "@renderer/lib/analytics/events";
import { onOpenYearInReview, wantsSampleData } from "../lib/open";

const YearInReviewView = lazy(() =>
  import("./year-in-review-view").then((module) => ({
    default: module.YearInReviewView,
  }))
);

function Loading() {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-[#0d0d0d] font-mono text-[12px] tracking-[0.04em] text-white/60">
      {t("Your 2026")}
    </div>
  );
}

/**
 * Mounted once in the main window. Opens the story over whatever is on screen when Home's banner or
 * Settings asks, and closing it leaves the user exactly where they were.
 */
export function YearInReviewHost({ userName }: { userName?: string | null }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<YearInReviewData | null>(null);

  useEffect(
    () =>
      onOpenYearInReview((source) => {
        setOpen(true);
        setData(null);
        trackEvent(YEAR_IN_REVIEW_EVENTS.OPENED, { source });
        void window.collabute.yearInReview
          .get({ sample: wantsSampleData() })
          .then(setData)
          // The Flow and meeting chapters are skipped; the opening and finale still play.
          .catch(() => setData({ server: null, flow: null, speed: null }));
      }),
    []
  );

  const close = useCallback(() => {
    setOpen(false);
    setData(null);
  }, []);

  useEffect(() => {
    if (!open || data) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, data, close]);

  if (!open) return null;
  if (!data) return <Loading />;
  const firstName = data.sample
    ? "Sam"
    : (userName?.trim().split(/\s+/)[0] ?? null) || null;
  return (
    <Suspense fallback={<Loading />}>
      <YearInReviewView data={data} firstName={firstName} onClose={close} />
    </Suspense>
  );
}
