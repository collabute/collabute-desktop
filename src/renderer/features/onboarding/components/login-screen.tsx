import { useState } from "react";
import {
  HomeLandscape,
  landscapeInkStyle,
} from "@renderer/features/home/components/home-landscape";
import { useMinuteClock } from "@renderer/features/home/hooks/use-minute-clock";
import { getDayPhase } from "@renderer/features/home/lib/day-phase";
import { t } from "@renderer/lib/i18n";
import { renderSlots } from "../lib/render-slots";

type LoginState = "idle" | "opening" | "waiting";

const TERMS_URL = "https://collabute.ai/terms-and-conditions";
const PRIVACY_URL = "https://collabute.ai/privacy-policy";

/**
 * Sign in and sign up share one button: the browser flow handles both. The
 * scene is Home's landscape for the current time of day, as on collabute.ai.
 */
export function LoginScreen({ authError }: { authError: string | null }) {
  const phase = getDayPhase(useMinuteClock());
  const [state, setState] = useState<LoginState>("idle");

  const handleLogin = async () => {
    setState("opening");
    try {
      await window.collabute.auth.login();
      setState("waiting");
    } catch (error) {
      console.error("Login failed:", error);
      setState("idle");
    }
  };

  const openLink = (url: string) => {
    void window.collabute.shell.openExternal(url);
  };

  return (
    <div
      className="relative flex h-screen flex-col overflow-hidden bg-[#0d0d0d]"
      style={landscapeInkStyle(phase)}
    >
      <HomeLandscape phase={phase} fade={false} className="absolute inset-0" />
      <div className="drag-region absolute inset-x-0 top-0 z-20 h-10" />

      <header className="relative z-10 flex justify-center pt-7">
        <span className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-[var(--hero-ink)]">
          <img src="/logo.png" alt="" className="size-6 rounded-full" />
          Collabute
        </span>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center px-8 pt-[13vh] text-center">
        <h1 className="headline-arrive font-display text-[52px] leading-[1.02] tracking-[-0.03em] text-[var(--hero-ink)] sm:text-[64px]">
          {t("Say it.")}
          <em className="block font-light italic">{t("It gets done.")}</em>
        </h1>
        <p className="headline-arrive-sub mt-5 max-w-[26rem] text-[15.5px] font-[450] leading-6 text-[var(--hero-ink-muted)]">
          {t(
            "The voice for work. Talk instead of typing and clicking, and Collabute does the work."
          )}
        </p>

        <div className="home-rise mt-8 flex flex-col items-center gap-3 [--home-rise-delay:320ms]">
          <button
            type="button"
            onClick={() => void handleLogin()}
            disabled={state === "opening"}
            className="inline-flex h-12 items-center gap-2.5 rounded-full bg-[var(--hero-ink)] px-7 text-[15px] font-medium text-[var(--hero-on-ink)] shadow-[0_18px_40px_-18px_rgb(0_0_0/0.45)] outline-none transition-[transform,opacity] duration-[var(--motion-fast)] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:scale-[0.98] disabled:cursor-progress"
          >
            {state === "idle" ? (
              t("Continue with Collabute")
            ) : (
              <>
                <span className="size-4 animate-spin rounded-full border-2 border-[var(--hero-on-ink)]/30 border-t-[var(--hero-on-ink)]" />
                {state === "opening"
                  ? t("Opening your browser…")
                  : t("Waiting for your browser…")}
              </>
            )}
          </button>
          <p
            className="text-small text-[var(--hero-ink-muted)]"
            aria-live="polite"
          >
            {state === "waiting" ? (
              <>
                {t("Finish signing in in the browser window we opened.")}{" "}
                <button
                  type="button"
                  onClick={() => void handleLogin()}
                  className="font-medium text-[var(--hero-ink)] underline decoration-[var(--hero-ink-muted)] underline-offset-[3px]"
                >
                  {t("Open it again")}
                </button>
              </>
            ) : (
              t("New here? The same button sets up your account.")
            )}
          </p>

          {authError ? (
            <p
              role="alert"
              className="mt-2 max-w-sm rounded-[14px] border border-white/15 bg-black/45 px-4 py-2.5 text-small text-white backdrop-blur-md"
            >
              {authError}
            </p>
          ) : null}
        </div>
      </main>

      <footer className="relative z-10 flex justify-center pb-6">
        <p className="rounded-full border border-white/15 bg-black/30 px-4 py-1.5 text-[11.5px] text-white/80 backdrop-blur-md">
          {renderSlots(
            t("By continuing you agree to the {terms} and {privacy}."),
            {
              terms: (
                <button
                  type="button"
                  onClick={() => openLink(TERMS_URL)}
                  className="underline decoration-white/40 underline-offset-2 hover:decoration-white"
                >
                  {t("Terms")}
                </button>
              ),
              privacy: (
                <button
                  type="button"
                  onClick={() => openLink(PRIVACY_URL)}
                  className="underline decoration-white/40 underline-offset-2 hover:decoration-white"
                >
                  {t("Privacy Policy")}
                </button>
              ),
            }
          )}
        </p>
      </footer>
    </div>
  );
}
