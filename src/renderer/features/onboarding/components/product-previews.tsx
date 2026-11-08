import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { EASE_OUT } from "../lib/motion";

/**
 * Small, made-up previews of what each part of Collabute looks like while it
 * works, set on the onboarding scene: a meeting being written down, Flow
 * typing into Slack, Obvee answering from the top of the screen.
 */

const GLASS =
  "rounded-[18px] border border-white/10 bg-[#141416]/80 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] backdrop-blur-2xl backdrop-saturate-150";

/** Lines arrive one after another, as if they were being written. */
function Line({ index, children }: { index: number; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.45,
        delay: 0.35 + index * 0.55,
        ease: EASE_OUT,
      }}
    >
      {children}
    </motion.div>
  );
}

/** A small sound wave that moves while something listens or talks. */
export function VoiceWave({
  className,
  active = true,
}: {
  className?: string;
  active?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <span
      aria-hidden
      className={cn("inline-flex h-[18px] items-center gap-[3px]", className)}
    >
      {[0, 1, 2, 3].map((bar) => (
        <motion.span
          key={bar}
          className="h-full w-[3px] origin-center rounded-full bg-lavender"
          initial={{ scaleY: 0.3 }}
          animate={
            active && !reduceMotion
              ? { scaleY: [0.3, 1, 0.3] }
              : { scaleY: active ? 0.6 : 0.3 }
          }
          transition={
            active && !reduceMotion
              ? {
                  duration: 1,
                  ease: "easeInOut",
                  repeat: Infinity,
                  delay: bar * 0.15,
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </span>
  );
}

export function MeetingPreview({ className }: { className?: string }) {
  return (
    <div className={cn(GLASS, "w-[380px] p-[18px]", className)} dir="ltr">
      <div className="flex items-center justify-between text-[12px] text-white/60">
        <span className="flex items-center gap-2">
          <motion.span
            className="size-2 rounded-full bg-recording"
            animate={{ opacity: [1, 0.35, 1] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
          {t("Recording · Weekly sync")}
        </span>
        <span className="font-mono">12:41</span>
      </div>
      <div className="mt-3 space-y-1.5 text-[13px] leading-5">
        <Line index={0}>
          <span className="me-1.5 font-semibold text-lavender">Maya</span>
          {t("Let’s ship the beta on Friday if QA signs off.")}
        </Line>
        <Line index={1}>
          <span className="me-1.5 font-semibold text-[var(--tone-mint)]">Sam</span>
          {t("I’ll take the release notes.")}
        </Line>
      </div>
      <Line index={2}>
        <div className="mt-3 border-t border-white/10 pt-2.5 text-[12px] text-white/60">
          {t("Action item")} ·{" "}
          <span className="text-white">
            {t("Sam: release notes by Thursday")}
          </span>
        </div>
      </Line>
    </div>
  );
}

export function FlowPreview({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion();
  const words = t(
    "Looks great, let’s move the launch to Thursday so QA has a day."
  ).split(" ");
  return (
    <div className={cn(GLASS, "w-[360px] p-4", className)}>
      <p className="text-[11px] text-white/55">{t("Slack · #design")}</p>
      <p dir="auto" className="mt-2 text-[14px] leading-[21px]">
        {words.map((word, index) => (
          <motion.span
            key={`${word}-${index}`}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.4 + index * 0.12 }}
          >
            {word}{" "}
          </motion.span>
        ))}
        <motion.span
          aria-hidden
          className="inline-block h-4 w-0.5 translate-y-[3px] bg-lavender"
          animate={{ opacity: [1, 0, 1] }}
          transition={{ duration: 1, repeat: Infinity }}
        />
      </p>
      <p className="mt-2.5 flex items-center gap-2 text-[12px] text-lavender">
        <VoiceWave />
        {t("Flow is typing what you say")}
      </p>
    </div>
  );
}

/**
 * Obvee's card as it hangs from the top of the screen. `line` is what it
 * says; `label` the small status above it.
 */
export function ObveePreview({
  label,
  line,
  listening = true,
  actions,
  className,
}: {
  label?: string;
  line: ReactNode;
  listening?: boolean;
  actions?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "w-[400px] rounded-b-[24px] border border-t-0 border-white/10 bg-black px-5 pb-4 pt-4 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)]",
        className
      )}
    >
      <p className="flex items-center gap-2.5 text-[12px] text-white/60">
        <VoiceWave active={listening} />
        {label ?? "Obvee"}
      </p>
      <p
        dir="auto"
        className="mt-2 font-display text-[17px] leading-[1.3] tracking-[-0.01em]"
      >
        {line}
      </p>
      {actions ? (
        <div className="mt-3 flex gap-2 text-[12px]">
          <span className="rounded-full bg-white px-3 py-1 font-semibold text-black">
            {t("Send")}
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1">
            {t("Show me")}
          </span>
        </div>
      ) : null}
    </div>
  );
}
