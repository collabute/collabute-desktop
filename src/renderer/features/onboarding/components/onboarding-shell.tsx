import type { ReactNode } from "react";
import profileArt from "@renderer/assets/onboarding/profile.webp";
import permissionsArt from "@renderer/assets/onboarding/permissions.webp";
import planArt from "@renderer/assets/onboarding/plan.webp";
import { cn } from "@renderer/lib/utils";
import { getIntlLocale, t } from "@renderer/lib/i18n";

export type OnboardingStep = "profile" | "permissions" | "plan";

const STEPS: Array<{ id: OnboardingStep; label: string }> = [
  { id: "profile", label: t("Profile") },
  { id: "permissions", label: t("Permissions") },
  { id: "plan", label: t("Plan") },
];

const STEP_NUMBER = new Intl.NumberFormat(getIntlLocale(), {
  minimumIntegerDigits: 2,
});

/** Each step borrows a scene from collabute.ai (About, Flow, Pricing). */
const STEP_ART: Record<OnboardingStep, { src: string; position: string }> = {
  profile: { src: profileArt, position: "50% 55%" },
  permissions: { src: permissionsArt, position: "45% 50%" },
  plan: { src: planArt, position: "55% 60%" },
};

function StepRail({ current }: { current: OnboardingStep }) {
  // Plan isn't part of first-run setup; it only appears when billing asks.
  const steps =
    current === "plan" ? STEPS : STEPS.filter((step) => step.id !== "plan");
  const currentIndex = steps.findIndex((step) => step.id === current);
  return (
    <ol
      className="flex items-center gap-5 font-mono text-xs"
      aria-label={t("Setup steps")}
    >
      {steps.map((step, index) => {
        const state =
          index < currentIndex
            ? "done"
            : index === currentIndex
              ? "current"
              : "next";
        return (
          <li
            key={step.id}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "flex items-center gap-1.5",
              state === "current"
                ? "text-foreground"
                : state === "done"
                  ? "text-muted-foreground"
                  : "text-muted-foreground/55"
            )}
          >
            <span
              className={cn(
                state === "current" ? "text-lavender" : undefined,
                state === "done" &&
                  "line-through decoration-muted-foreground/40"
              )}
            >
              {STEP_NUMBER.format(index + 1)}
            </span>
            {step.label}
          </li>
        );
      })}
    </ol>
  );
}

interface OnboardingShellProps {
  step: OnboardingStep;
  /** Floating content over the scene on the right. */
  aside?: ReactNode;
  children: ReactNode;
}

/**
 * Setup screens: the form on the left with a step rail, and a scene from the
 * website on the right. The right panel steps aside on narrow windows.
 */
export function OnboardingShell({
  step,
  aside,
  children,
}: OnboardingShellProps) {
  const art = STEP_ART[step];
  return (
    <div className="relative flex h-screen w-full bg-background">
      <div className="drag-region absolute inset-x-0 top-0 z-20 h-8" />

      <div className="flex min-h-0 w-full flex-col overflow-y-auto lg:w-[46%]">
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-8 pb-12 pt-14 sm:px-10">
          <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            <img src="/logo.png" alt="" className="size-[22px] rounded-full" />
            Collabute
          </span>
          <div className="flex flex-1 flex-col justify-center py-10">
            <div className="mb-7">
              <StepRail current={step} />
            </div>
            {children}
          </div>
        </div>
      </div>

      <div className="hidden min-h-0 p-3 ps-0 lg:block lg:w-[54%]">
        <div className="relative h-full overflow-hidden rounded-[24px] bg-muted">
          <img
            src={art.src}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: art.position }}
          />
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-black/35" />
          {aside ? (
            <div className="absolute inset-x-8 bottom-8 top-8 flex flex-col justify-between">
              {aside}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Headline used at the top of every setup step. */
export function OnboardingHeadline({
  title,
  turn,
  lede,
}: {
  title: ReactNode;
  turn: ReactNode;
  lede?: ReactNode;
}) {
  return (
    <div>
      <h1 className="headline-arrive font-display text-[40px] leading-[1.03] tracking-[-0.03em] text-foreground">
        {title}
        <em className="block font-light italic">{turn}</em>
      </h1>
      {lede ? (
        <p className="headline-arrive-sub mt-4 max-w-sm text-[14px] leading-6 text-muted-foreground">
          {lede}
        </p>
      ) : null}
    </div>
  );
}

/** A dark glass note that sits on the scene. */
export function SceneNote({
  eyebrow,
  children,
  className,
}: {
  eyebrow?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[18px] border border-white/15 bg-[#141017]/55 p-5 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)] backdrop-blur-2xl backdrop-saturate-150",
        className
      )}
    >
      {eyebrow ? (
        <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/60">
          {eyebrow}
        </p>
      ) : null}
      {children}
    </div>
  );
}
