import { useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIONS,
  EVENTS,
  Joyride,
  STATUS,
  type EventData,
  type Step,
  type TooltipRenderProps,
} from "react-joyride";
import { Button } from "@renderer/components/ui/button";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { t } from "@renderer/lib/i18n";
import {
  PRODUCT_ONBOARDING_TOUR_ID,
  PRODUCT_ONBOARDING_TOUR_TARGETS,
  type ProductOnboardingTourStep,
} from "@renderer/features/onboarding/lib/product-onboarding-tour";

interface ProductOnboardingTourProps {
  run: boolean;
  stepIndex: number;
  completedSteps: ProductOnboardingTourStep[];
  onStepIndexChange: (index: number) => void;
  onNavigateToStep: (index: number) => void;
  onDismiss: (reason: "finished" | "skipped") => void;
}

const STEP_IDS: ProductOnboardingTourStep[] = [
  "connect_integration",
  "capture_meeting",
  "ask_chat",
];

const TOUR_Z_INDEX = 2147483647;
const TOUR_PORTAL_ID = "collabute-product-onboarding-tour-portal";

export function ProductOnboardingTour({
  run,
  stepIndex,
  completedSteps,
  onStepIndexChange,
  onNavigateToStep,
  onDismiss,
}: ProductOnboardingTourProps) {
  const hasStartedRef = useRef(false);
  const viewedStepsRef = useRef<Set<ProductOnboardingTourStep>>(new Set());
  const portalElement = useProductOnboardingPortal();

  const steps = useMemo<Step[]>(
    () => [
      {
        target: PRODUCT_ONBOARDING_TOUR_TARGETS.connectIntegration,
        title: t("Connect your first workspace"),
        content: t(
          "Start from Home. Use this to connect Linear or Slack, then come back here for meeting capture and chat."
        ),
        placement: "bottom",
        skipBeacon: true,
      },
      {
        target: PRODUCT_ONBOARDING_TOUR_TARGETS.captureMeeting,
        title: t("Capture or replay a meeting"),
        content: t(
          "Use the record control for your first meeting. This step completes when capture starts or your first meeting is available to review."
        ),
        placement: "bottom-end",
        skipBeacon: true,
      },
      {
        target: PRODUCT_ONBOARDING_TOUR_TARGETS.askChat,
        title: t("Ask Collabute"),
        content: t(
          "Ask a question about your meetings, schedule, or next actions. This step completes after your first chat message."
        ),
        placement: "top",
        skipBeacon: true,
      },
    ],
    []
  );

  useEffect(() => {
    if (!run || hasStartedRef.current) return;

    hasStartedRef.current = true;
    trackEvent(ONBOARDING_EVENTS.STARTED_FLOW, {
      flowId: PRODUCT_ONBOARDING_TOUR_ID,
      flowType: "interactive_tutorial",
    });
  }, [run]);

  useEffect(() => {
    if (!run) return;

    const stepId = STEP_IDS[stepIndex];
    if (!stepId || viewedStepsRef.current.has(stepId)) return;

    viewedStepsRef.current.add(stepId);
    trackEvent(ONBOARDING_EVENTS.VIEWED_STEP, {
      flowId: PRODUCT_ONBOARDING_TOUR_ID,
      stepId,
      stepIndex,
      completed: completedSteps.includes(stepId),
    });
  }, [completedSteps, run, stepIndex]);

  const handleEvent = (data: EventData) => {
    const { action, index, status, type } = data;
    const currentStepId = STEP_IDS[index] ?? STEP_IDS[stepIndex];

    if (type === EVENTS.TARGET_NOT_FOUND) {
      onNavigateToStep(index);
      return;
    }

    if (type === EVENTS.STEP_AFTER) {
      if (action === ACTIONS.NEXT || action === ACTIONS.PREV) {
        const nextIndex = action === ACTIONS.PREV ? index - 1 : index + 1;
        const boundedIndex = Math.max(0, Math.min(nextIndex, steps.length - 1));

        trackEvent(
          action === ACTIONS.PREV
            ? ONBOARDING_EVENTS.CLICKED_BACK
            : ONBOARDING_EVENTS.CLICKED_NEXT,
          {
            flowId: PRODUCT_ONBOARDING_TOUR_ID,
            stepId: currentStepId,
            stepIndex: index,
          }
        );

        onStepIndexChange(boundedIndex);
        onNavigateToStep(boundedIndex);
      }
      return;
    }

    if (status === STATUS.FINISHED || status === STATUS.SKIPPED) {
      const reason = status === STATUS.FINISHED ? "finished" : "skipped";
      trackEvent(
        reason === "finished"
          ? ONBOARDING_EVENTS.COMPLETED_FLOW
          : ONBOARDING_EVENTS.SKIPPED_STEP,
        {
          flowId: PRODUCT_ONBOARDING_TOUR_ID,
          stepId: currentStepId,
          stepIndex: index,
          completedSteps,
        }
      );
      onDismiss(reason);
    }
  };

  return portalElement ? (
    <Joyride
      continuous
      onEvent={handleEvent}
      options={{
        arrowColor: "var(--popover)",
        backgroundColor: "var(--popover)",
        blockTargetInteraction: false,
        buttons: ["back", "skip", "primary"],
        closeButtonAction: "skip",
        hideOverlay: true,
        primaryColor: "var(--primary)",
        showProgress: true,
        textColor: "var(--popover-foreground)",
        width: 360,
        zIndex: TOUR_Z_INDEX,
      }}
      portalElement={portalElement}
      run={run}
      scrollToFirstStep
      stepIndex={stepIndex}
      steps={steps}
      locale={{
        back: t("Back"),
        close: t("Close"),
        last: t("Done"),
        next: t("Next"),
        skip: t("Skip"),
      }}
      tooltipComponent={ProductOnboardingTooltip}
      styles={{
        floater: {
          filter: "none",
          pointerEvents: "auto",
          zIndex: TOUR_Z_INDEX,
        },
        overlay: {
          display: "none",
        },
      }}
    />
  ) : null;
}

function ProductOnboardingTooltip({
  backProps,
  index,
  isLastStep,
  primaryProps,
  size,
  skipProps,
  step,
  tooltipProps,
}: TooltipRenderProps) {
  const titleId = `product-onboarding-title-${index}`;
  const contentId = `product-onboarding-content-${index}`;
  const progress = index + 1;

  return (
    <section
      {...tooltipProps}
      aria-describedby={contentId}
      aria-labelledby={titleId}
      className="react-joyride__tooltip overflow-hidden rounded-lg border border-border/80 bg-popover text-popover-foreground shadow-[var(--shadow-floating)] outline-none"
      data-joyride-step={index}
      style={{
        maxWidth: "calc(100vw - 32px)",
        width: "360px",
      }}
    >
      <div className="border-b border-border/60 px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="rounded-md border border-border/70 bg-muted/55 px-2 py-1 text-caption font-medium text-muted-foreground">
            {t("Step {current} of {total}", {
              current: progress,
              total: size,
            })}
          </span>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: size }).map((_, dotIndex) => (
              <span
                key={dotIndex}
                className={
                  dotIndex <= index
                    ? "h-1.5 w-4 rounded-full bg-primary"
                    : "h-1.5 w-1.5 rounded-full bg-border"
                }
              />
            ))}
          </div>
        </div>
        {step.title ? (
          <h2 id={titleId} className="text-sm font-semibold leading-5">
            {step.title}
          </h2>
        ) : null}
      </div>

      <div
        id={contentId}
        className="px-4 py-4 text-small leading-5 text-muted-foreground"
      >
        {step.content}
      </div>

      <div className="flex items-center gap-2 border-t border-border/60 bg-muted/25 px-4 py-3">
        {!isLastStep ? (
          <button
            {...skipProps}
            type="button"
            className="me-auto rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60"
          >
            {t("Skip")}
          </button>
        ) : (
          <span className="me-auto" />
        )}
        {index > 0 ? (
          <Button
            {...backProps}
            type="button"
            variant="outline"
            size="sm"
            className="min-w-16"
          >
            {t("Back")}
          </Button>
        ) : null}
        <Button
          {...primaryProps}
          type="button"
          variant="default"
          size="sm"
          className="min-w-20 shadow-sm"
        >
          {isLastStep ? t("Done") : t("Next")}
        </Button>
      </div>
    </section>
  );
}

function useProductOnboardingPortal() {
  const [portalElement, setPortalElement] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let portal = document.getElementById(TOUR_PORTAL_ID);
    let createdPortal = false;

    if (!portal) {
      portal = document.createElement("div");
      portal.id = TOUR_PORTAL_ID;
      createdPortal = true;
      document.body.appendChild(portal);
    }

    portal.style.setProperty("inset", "0", "important");
    portal.style.setProperty("isolation", "isolate", "important");
    portal.style.setProperty("overflow", "visible", "important");
    portal.style.setProperty("pointer-events", "none", "important");
    portal.style.setProperty("position", "fixed", "important");
    portal.style.setProperty("transform", "translateZ(0)", "important");
    portal.style.setProperty("z-index", String(TOUR_Z_INDEX), "important");

    setPortalElement(portal);

    return () => {
      setPortalElement(null);
      if (createdPortal && portal.parentNode === document.body) {
        document.body.removeChild(portal);
      }
    };
  }, []);

  return portalElement;
}
