import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@renderer/components/ui/dialog";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { FEATURE_INTRO_EVENTS } from "@renderer/lib/analytics/events";
import type { FeatureIntro } from "../catalog/schema";
import { resolveFeatureIntroImage } from "../lib/feature-intro-images";
import {
  clampFeatureIntroSlide,
  getFeatureIntroSlideCount,
  getFeatureIntroSlideImage,
} from "../lib/feature-intro-rail";

interface FeatureIntroModalProps {
  intro: FeatureIntro;
  onDismiss: () => void;
  onComplete: () => void;
}

const PAPER_TEXTURE =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.07'/%3E%3C/svg%3E\")";

export function FeatureIntroModal({
  intro,
  onDismiss,
  onComplete,
}: FeatureIntroModalProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const slideCount = getFeatureIntroSlideCount(intro);
  const isLastSlide = slideIndex >= slideCount - 1;
  const imageName = getFeatureIntroSlideImage(intro, slideIndex);
  const imageSrc = imageName ? resolveFeatureIntroImage(imageName) : undefined;

  useEffect(() => {
    trackEvent(FEATURE_INTRO_EVENTS.SHOWN, {
      introId: intro.id,
      version: intro.version,
      railStyle: intro.railStyle,
    });
  }, [intro.id, intro.railStyle, intro.version]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = clampFeatureIntroSlide(intro, nextIndex);
      setSlideIndex((current) => {
        if (current !== clamped) {
          trackEvent(FEATURE_INTRO_EVENTS.SLIDE_CHANGED, {
            introId: intro.id,
            slideIndex: clamped,
          });
        }
        return clamped;
      });
    },
    [intro]
  );

  const handleDismiss = useCallback(() => {
    trackEvent(FEATURE_INTRO_EVENTS.DISMISSED, {
      introId: intro.id,
      slideIndex,
    });
    onDismiss();
  }, [intro.id, onDismiss, slideIndex]);

  const handlePrimary = useCallback(() => {
    if (isLastSlide) {
      trackEvent(FEATURE_INTRO_EVENTS.COMPLETED, {
        introId: intro.id,
      });
      onComplete();
      return;
    }
    goToSlide(slideIndex + 1);
  }, [goToSlide, intro.id, isLastSlide, onComplete, slideIndex]);

  return (
    <Dialog open onOpenChange={(open) => !open && handleDismiss()}>
      <DialogContent
        className={cn(
          "flex h-[min(560px,82vh)] max-w-[920px] overflow-hidden border-0 p-0 shadow-2xl sm:max-w-[920px]",
          "[&>button]:hidden"
        )}
      >
        <DialogTitle className="sr-only">{intro.title}</DialogTitle>
        <DialogDescription className="sr-only">
          {intro.description}
        </DialogDescription>

        <div className="flex h-full min-h-0 w-[38%] flex-col bg-[#141414] px-8 pb-6 pt-8 text-left">
          <h2 className="text-[1.65rem] font-semibold leading-tight tracking-tight text-white">
            {intro.title}
          </h2>
          <p className="mt-3 text-[13px] leading-relaxed text-white/50">
            {intro.description}
          </p>

          <div className="mt-8 min-h-0 flex-1 overflow-y-auto pr-1">
            <FeatureIntroRail
              intro={intro}
              slideIndex={slideIndex}
              onSelectSlide={goToSlide}
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-4">
            <button
              type="button"
              onClick={handleDismiss}
              className="text-[13px] text-white/45 transition-colors hover:text-white/75"
            >
              Maybe later
            </button>
            <button
              type="button"
              onClick={handlePrimary}
              className="rounded-md bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#141414] transition-opacity hover:opacity-90"
            >
              {isLastSlide ? "Got it" : "Next"}
            </button>
          </div>
        </div>

        <div
          className="relative flex min-w-0 flex-1 flex-col items-center justify-center px-8 py-10"
          style={{
            backgroundColor: "#ebe8e3",
            backgroundImage: PAPER_TEXTURE,
          }}
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt=""
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <div className="text-sm text-black/35">
              Illustration coming soon
            </div>
          )}

          {slideCount > 1 ? (
            <div className="absolute bottom-5 left-0 right-0 flex items-center justify-center gap-1.5">
              {Array.from({ length: slideCount }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Slide ${index + 1}`}
                  onClick={() => goToSlide(index)}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    index === slideIndex
                      ? "w-5 bg-[#1a1a1a]"
                      : "w-1.5 bg-[#1a1a1a]/25 hover:bg-[#1a1a1a]/40"
                  )}
                />
              ))}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FeatureIntroRail({
  intro,
  slideIndex,
  onSelectSlide,
}: {
  intro: FeatureIntro;
  slideIndex: number;
  onSelectSlide: (index: number) => void;
}) {
  if (intro.railStyle === "title-description") {
    return null;
  }

  const items = intro.items ?? [];
  if (items.length === 0) return null;

  if (intro.railStyle === "bullets") {
    return (
      <div>
        {intro.eyebrow ? (
          <p className="mb-3 text-[11px] font-medium uppercase tracking-wide text-white/35">
            {intro.eyebrow}
          </p>
        ) : null}
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.title} className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-white/35" />
              <div>
                <p className="text-[13px] font-medium text-white">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div>
      {intro.eyebrow ? (
        <p className="mb-3 text-[11px] font-medium text-white/35">
          {intro.eyebrow}
        </p>
      ) : null}
      <div className="space-y-1">
        {items.map((item, index) => {
          const isActive = index === slideIndex;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onSelectSlide(index)}
              className={cn(
                "flex w-full gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                isActive ? "bg-[#1a2740]" : "hover:bg-white/5"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 w-4 shrink-0 text-[12px]",
                  isActive ? "text-white/50" : "text-white/30"
                )}
              >
                {index + 1}
              </span>
              <div>
                <p className="text-[13px] font-medium text-white">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">
                  {item.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
