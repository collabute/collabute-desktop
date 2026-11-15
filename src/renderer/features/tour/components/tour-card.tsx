import { useId, useMemo, useRef, type KeyboardEvent } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { motion } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";
import { EASE_IN, EASE_OUT } from "@renderer/features/onboarding/lib/motion";
import type { AnchorRect } from "../lib/use-anchor-rect";
import type { TourStep } from "./tour-host";

type PhysicalSide = "top" | "bottom" | "left" | "right";

function physicalSide(side: TourStep["side"], rtl: boolean): PhysicalSide {
  if (side === "start") return rtl ? "right" : "left";
  if (side === "end") return rtl ? "left" : "right";
  return side ?? "bottom";
}

interface TourCardProps {
  step: TourStep;
  rect: AnchorRect;
  position: number;
  total: number;
  canGoBack: boolean;
  last: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

/**
 * One step's card beside the spotlight: eyebrow, two-line serif headline,
 * body, progress, and the controls. Focus moves to it on arrival and stays
 * in it; Escape skips, Enter and the forward arrow go on, the backward arrow
 * goes back, with arrows following the text direction.
 */
export function TourCard({
  step,
  rect,
  position,
  total,
  canGoBack,
  last,
  onNext,
  onBack,
  onSkip,
}: TourCardProps) {
  const titleId = useId();
  const bodyId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef(rect);
  rectRef.current = rect;
  const virtualRef = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          const { left, top, width, height } = rectRef.current;
          return DOMRect.fromRect({ x: left, y: top, width, height });
        },
      },
    }),
    []
  );
  const rtl = document.documentElement.dir === "rtl";
  const primaryLabel = last ? (step.action?.label ?? t("Done")) : t("Next");

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";
    const onButton = event.target instanceof HTMLButtonElement;
    if (event.key === forward || (event.key === "Enter" && !onButton)) {
      event.preventDefault();
      onNext();
    } else if (event.key === backward && canGoBack) {
      event.preventDefault();
      onBack();
    }
  };

  return (
    <PopoverPrimitive.Root open modal>
      <PopoverPrimitive.Anchor virtualRef={virtualRef} />
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          asChild
          ref={contentRef}
          side={physicalSide(step.side, rtl)}
          align="center"
          sideOffset={14}
          collisionPadding={16}
          updatePositionStrategy="always"
          aria-labelledby={titleId}
          aria-describedby={bodyId}
          aria-modal
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            contentRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            onSkip();
          }}
          onInteractOutside={(event) => event.preventDefault()}
          onKeyDown={onKeyDown}
        >
          <motion.div
            className="no-drag z-50 w-[340px] max-w-[calc(100vw-2rem)] origin-[var(--radix-popover-content-transform-origin)] rounded-[18px] border border-border bg-popover p-5 text-popover-foreground shadow-[var(--shadow-floating)] outline-none"
            initial={{ opacity: 0, y: 6, scale: 0.97, filter: "blur(4px)" }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              filter: "blur(0px)",
              transitionEnd: { filter: "none" },
            }}
            exit={{
              opacity: 0,
              scale: 0.98,
              filter: "blur(4px)",
              transition: { duration: 0.16, ease: EASE_IN },
            }}
            transition={{ duration: 0.36, delay: 0.14, ease: EASE_OUT }}
          >
            <div className="flex items-center gap-3">
              <p className="text-eyebrow text-lavender">
                {t("{index} of {count}", { index: position, count: total })}
                {step.eyebrow ? ` · ${step.eyebrow}` : null}
              </p>
              {!last || step.action ? (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className="-me-2 ms-auto rounded-full text-muted-foreground"
                  onClick={onSkip}
                >
                  {last ? t("Done") : t("Skip tour")}
                </Button>
              ) : null}
            </div>
            <h2
              id={titleId}
              className="mt-2 font-display text-[24px] leading-[1.1] tracking-[-0.02em]"
            >
              {step.title}
              {step.turn ? (
                <em className="block font-light italic">{step.turn}</em>
              ) : null}
            </h2>
            <p
              id={bodyId}
              className="mt-3 text-small leading-5 text-muted-foreground"
            >
              {step.body}
            </p>
            <div className="mt-5 flex items-center gap-2">
              <div className="flex gap-1.5" aria-hidden>
                {Array.from({ length: total }, (_, index) => (
                  <span
                    key={index}
                    className={
                      index === position - 1
                        ? "h-1.5 w-4 rounded-full bg-lavender"
                        : "h-1.5 w-1.5 rounded-full bg-border"
                    }
                  />
                ))}
              </div>
              <div className="ms-auto flex items-center gap-1">
                {canGoBack ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="rounded-full text-muted-foreground transition-transform duration-150 ease-out active:scale-[0.96]"
                    onClick={onBack}
                  >
                    {t("Back")}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full px-4 transition-transform duration-150 ease-out active:scale-[0.96]"
                  onClick={onNext}
                >
                  {primaryLabel}
                </Button>
              </div>
            </div>
          </motion.div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
