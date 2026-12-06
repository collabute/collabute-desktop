import { t } from "@renderer/lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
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
          "flex h-[min(600px,86vh)] max-w-[920px] overflow-hidden rounded-[28px] border-border bg-background p-0 sm:max-w-[920px]",
          "[&>button]:hidden"
        )}
        // Opened unprompted at launch: hold focus on the dialog itself rather
        // than ringing the first rail row. Tab still walks the controls.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <DialogTitle className="sr-only">{intro.title}</DialogTitle>
        <DialogDescription className="sr-only">
          {intro.description}
        </DialogDescription>

        <div className="flex h-full min-h-0 w-[38%] flex-col px-8 pb-6 pt-9 text-start">
          <p className="text-eyebrow">{t("What’s new")}</p>
          <h2 className="mt-4 font-display text-[30px] leading-[1.08] tracking-[-0.025em] text-foreground">
            {intro.title}
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">
            {intro.description}
          </p>

          <div className="mt-6 min-h-0 flex-1 overflow-y-auto pe-1">
            <FeatureIntroRail
              intro={intro}
              slideIndex={slideIndex}
              onSelectSlide={goToSlide}
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleDismiss}
              className="ui-focus-target h-9 rounded-full px-3.5 text-small text-muted-foreground transition-colors hover:text-foreground"
            >
              {t("Maybe later")}
            </button>
            <button
              type="button"
              onClick={handlePrimary}
              className="ui-focus-target h-9 rounded-full bg-primary px-4 text-small font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              {isLastSlide ? t("Got it") : t("Next")}
            </button>
          </div>
        </div>

        {/* Illustrations are baked on light paper, so they sit as a framed
            card on a muted panel that works in Night and Paper alike. */}
        <div className="relative flex min-w-0 flex-1 flex-col border-s border-border bg-muted/60 px-8 pb-12 pt-10">
          <div className="flex min-h-0 flex-1 items-center justify-center">
            {imageSrc ? (
              <img
                src={imageSrc}
                alt=""
                className="max-h-full max-w-full rounded-[18px] shadow-[0_1px_2px_rgb(0_0_0/0.06),0_18px_40px_-20px_rgb(0_0_0/0.45)] ring-1 ring-black/5"
              />
            ) : (
              <div className="text-sm text-muted-foreground">
                {t("Illustration coming soon")}
              </div>
            )}
          </div>

          {slideCount > 1 ? (
            <div className="absolute bottom-5 start-0 end-0 flex items-center justify-center gap-1.5">
              {Array.from({ length: slideCount }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Slide ${index + 1}`}
                  onClick={() => goToSlide(index)}
                  // Keeps its own width transition (the global press rule
                  // would replace it).
                  data-press="none"
                  className={cn(
                    "ui-focus-target h-1.5 rounded-full transition-[width,background-color] duration-[var(--motion-normal)] ease-[var(--ease-settle)] motion-reduce:transition-none",
                    index === slideIndex
                      ? "w-5 bg-foreground"
                      : "w-1.5 bg-foreground/25 hover:bg-foreground/45"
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
  // On short windows the rail scrolls; keep the current step in view.
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [slideIndex]);

  if (intro.railStyle === "title-description") {
    return null;
  }

  const items = intro.items ?? [];
  if (items.length === 0) return null;

  if (intro.railStyle === "bullets") {
    return (
      <div>
        {intro.eyebrow ? (
          <p className="text-eyebrow mb-3">{intro.eyebrow}</p>
        ) : null}
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.title} className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-lavender" />
              <div>
                <p className="text-small font-medium text-foreground">
                  {item.title}
                </p>
                <p className="mt-0.5 text-meta leading-relaxed text-muted-foreground">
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
        <p className="text-eyebrow mb-3 px-3">{intro.eyebrow}</p>
      ) : null}
      <div className="space-y-1">
        {items.map((item, index) => {
          const isActive = index === slideIndex;
          return (
            <button
              key={item.title}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => onSelectSlide(index)}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "ui-focus-target flex w-full gap-3 rounded-[14px] px-3 py-2.5 text-start transition-colors",
                isActive ? "bg-foreground/[0.07]" : "hover:bg-foreground/[0.04]"
              )}
            >
              <span
                className={cn(
                  "mt-[3px] w-4 shrink-0 font-mono text-caption tabular-nums",
                  isActive ? "text-lavender" : "text-muted-foreground/70"
                )}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="text-small font-medium text-foreground">
                  {item.title}
                </p>
                <p className="mt-0.5 text-meta leading-relaxed text-muted-foreground">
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
