import { useState } from "react";
import { yearInReviewBannerVisible } from "@shared/year-in-review";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { CHAPTER_BACKGROUNDS } from "../lib/assets";
import { bannerDismissed, dismissBanner, openYearInReview } from "../lib/open";
import { rich } from "../lib/rich";

/** Home: the opening landscape and an ink Play button, through Jan 15 or until dismissed. */
export function YearInReviewBanner({ className }: { className?: string }) {
  const [hidden, setHidden] = useState(
    () => bannerDismissed() || !yearInReviewBannerVisible(new Date())
  );
  if (hidden) return null;

  return (
    <section
      aria-label={t("Your 2026 in Collabute")}
      className={cn(
        "relative isolate flex min-h-[148px] items-center overflow-hidden rounded-[18px] border border-border px-6 py-5",
        className
      )}
    >
      <img
        src={CHAPTER_BACKGROUNDS.opening!}
        alt=""
        className="absolute inset-0 -z-10 h-full w-full object-cover"
        style={{ objectPosition: "50% 60%" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-y-0 start-0 -z-10 w-[70%] blur-[12px]"
        style={{
          background:
            "radial-gradient(closest-side, rgb(239 232 242 / .62), rgb(239 232 242 / 0))",
        }}
      />
      <div className="min-w-0 flex-1 pe-10">
        <h2
          className="font-display text-[30px] leading-[1.02] tracking-[-0.028em] text-[#3d3446] [&_em]:font-[360]"
          style={{ fontVariationSettings: '"SOFT" 100, "WONK" 0' }}
        >
          {rich(t("Your 2026 in *Collabute*"))}
        </h2>
        <p className="mt-2 max-w-md text-[14px] font-[430] leading-[1.55] text-[rgb(61_52_70/0.78)]">
          {t(
            "A minute and a half on your year: the meetings, the people and every word you spoke to Flow."
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={() => openYearInReview("home_banner")}
        className="inline-flex h-[42px] shrink-0 items-center gap-2 rounded-full bg-[#3d3446] px-[18px] text-[15px] font-medium tracking-[-0.012em] text-[#f6efe6] transition-colors hover:bg-[#2f2836] active:scale-[0.97]"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M7 5v14l12-7z" />
        </svg>
        {t("Play")}
      </button>
      <button
        type="button"
        aria-label={t("Dismiss")}
        onClick={() => {
          dismissBanner();
          setHidden(true);
        }}
        className="absolute end-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-black/25 text-white backdrop-blur-sm transition-colors hover:bg-black/40"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </section>
  );
}
