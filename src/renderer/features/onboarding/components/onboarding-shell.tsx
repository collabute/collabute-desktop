import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import profileArt from "@renderer/assets/onboarding/profile.webp";
import permissionsArt from "@renderer/assets/onboarding/permissions.webp";
import planArt from "@renderer/assets/onboarding/plan.webp";
import { cn } from "@renderer/lib/utils";
import { createNumberFormat, t } from "@renderer/lib/i18n";
import { isMacPlatform } from "@renderer/lib/platform";
import { EASE_IN, EASE_OUT, ENTER, GLIDE, LEAVE } from "../lib/motion";

export type OnboardingStep =
  | "welcome"
  | "voice"
  | "profile"
  | "obvee"
  | "chrome"
  | "permissions"
  | "plan";

/**
 * First-run setup on the Mac: what Collabute is, then Flow (dictation), the
 * profile, a first try of Obvee (the voice assistant), and Chrome.
 */
const FIRST_RUN_STEPS = [
  { id: "welcome", label: t("Welcome") },
  { id: "voice", label: t("Flow") },
  { id: "profile", label: t("You") },
  { id: "obvee", label: t("Obvee") },
  { id: "chrome", label: t("Chrome") },
] as const;

const STEP_NUMBER = createNumberFormat({
  minimumIntegerDigits: 2,
});

/** The scenes from collabute.ai (About, Flow, Pricing). */
export type OnboardingScene = "permissions" | "profile" | "plan";

const SCENE_ART: Record<OnboardingScene, { src: string; position: string }> = {
  permissions: { src: permissionsArt, position: "45% 50%" },
  profile: { src: profileArt, position: "50% 55%" },
  plan: { src: planArt, position: "55% 60%" },
};

/** Each step borrows a scene from collabute.ai (About, Flow, Pricing). */
const STEP_ART: Record<OnboardingStep, { src: string; position: string }> = {
  welcome: SCENE_ART.permissions,
  voice: { src: permissionsArt, position: "45% 50%" },
  profile: { src: profileArt, position: "50% 55%" },
  obvee: { src: planArt, position: "40% 45%" },
  chrome: { src: planArt, position: "40% 50%" },
  permissions: { src: permissionsArt, position: "45% 50%" },
  plan: { src: planArt, position: "55% 60%" },
};

function StepRail({ current }: { current: OnboardingStep }) {
  // Flow and Obvee need the Mac's keys; elsewhere setup is the profile and
  // Chrome, which need no rail. Plan and the recording permissions show up
  // later, on their own.
  const steps = isMacPlatform()
    ? FIRST_RUN_STEPS
    : FIRST_RUN_STEPS.filter((step) => step.id === "profile");
  const currentIndex = steps.findIndex((step) => step.id === current);
  if (currentIndex === -1 || steps.length < 2) return null;
  return (
    <ol
      className="mb-7 flex items-center gap-5 font-mono text-xs"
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
              "relative flex items-center gap-1.5 pb-1.5 transition-colors duration-300",
              state === "current"
                ? "text-foreground"
                : state === "done"
                  ? "text-muted-foreground"
                  : "text-muted-foreground/55"
            )}
          >
            <span
              className={cn(
                "transition-colors duration-300",
                state === "current" ? "text-lavender" : undefined,
                state === "done" &&
                  "line-through decoration-muted-foreground/40"
              )}
            >
              {STEP_NUMBER.format(index + 1)}
            </span>
            {step.label}
            {state === "current" ? (
              <motion.span
                layoutId="onboarding-step-rail"
                transition={GLIDE}
                className="absolute inset-x-0 bottom-0 h-px rounded-full bg-lavender"
              />
            ) : null}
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
  /** Plays the hand-off to Home: the whole screen settles back and fades. */
  leaving?: boolean;
  /** Another scene than the step's own (the welcome tour changes it per slide). */
  scene?: OnboardingScene;
  /** Changes when the aside should arrive again, within one step. */
  asideKey?: string;
  children: ReactNode;
}

/**
 * Setup screens: the form on the left with a step rail, and a scene from the
 * website on the right. The right panel steps aside on narrow windows.
 *
 * Keep one shell mounted across steps: the rail's marker glides to the next
 * step, the scene crossfades, and only the form changes. Content is anchored
 * to the top, so a section appearing below never shifts the headline.
 */
export function OnboardingShell({
  step,
  aside,
  leaving = false,
  scene,
  asideKey,
  children,
}: OnboardingShellProps) {
  const art = scene ? SCENE_ART[scene] : STEP_ART[step];
  return (
    <motion.div
      className="relative flex h-screen w-full select-none bg-background"
      animate={
        leaving ? { opacity: 0, scale: 0.985 } : { opacity: 1, scale: 1 }
      }
      transition={{ duration: 0.32, ease: EASE_IN }}
    >
      <div className="drag-region absolute inset-x-0 top-0 z-20 h-8" />

      <div className="flex min-h-0 w-full flex-col overflow-y-auto lg:w-[46%]">
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-8 pb-12 pt-14 sm:px-10">
          <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            <img src="/logo.png" alt="" className="size-[22px] rounded-full" />
            Collabute
          </span>
          <div className="flex flex-1 flex-col pb-10 pt-[9vh]">
            <StepRail current={step} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={ENTER.initial}
                animate={ENTER.animate}
                exit={LEAVE}
                transition={ENTER.transition}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="hidden min-h-0 p-3 ps-0 lg:block lg:w-[54%]">
        <div className="relative h-full overflow-hidden rounded-[24px] bg-muted">
          <AnimatePresence initial={false}>
            <motion.img
              key={art.src}
              src={art.src}
              alt=""
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: art.position }}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: EASE_OUT }}
            />
          </AnimatePresence>
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-black/35" />
          {/* Transform only: opacity or blur on this wrapper would stop the
              glass notes inside from blurring the scene. They fade themselves. */}
          <AnimatePresence initial={false}>
            {aside ? (
              <motion.div
                key={asideKey ? `${step}:${asideKey}` : step}
                className="absolute inset-x-8 bottom-8 top-8 flex flex-col justify-between"
                initial={{ y: 16 }}
                animate={{ y: 0 }}
                exit={{
                  opacity: 0,
                  transition: { duration: 0.14, ease: EASE_IN },
                }}
                transition={{ duration: 0.6, delay: 0.12, ease: EASE_OUT }}
              >
                {aside}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

/** Headline used at the top of every setup step. */
export function OnboardingHeadline({
  title,
  turn,
  lede,
  arrive = true,
}: {
  title: ReactNode;
  turn: ReactNode;
  lede?: ReactNode;
  /** The site's slow headline entrance, for the first screen only. Later
   *  steps arrive with the shell's quicker step transition instead. */
  arrive?: boolean;
}) {
  return (
    <div>
      <h1
        className={cn(
          "font-display text-[40px] leading-[1.03] tracking-[-0.03em] text-foreground",
          arrive && "headline-arrive"
        )}
      >
        {title}
        <em className="block font-light italic">{turn}</em>
      </h1>
      {lede ? (
        <p
          className={cn(
            "mt-4 max-w-sm text-[14px] leading-6 text-muted-foreground",
            arrive && "headline-arrive-sub"
          )}
        >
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
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, delay: 0.2, ease: EASE_OUT }}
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
    </motion.div>
  );
}
