import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy01Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { LoadingState } from "@renderer/components/ui/loading-state";
import { FLOW_INSIGHTS_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { createNumberFormat, getIntlLocale, isRtl, t } from "@renderer/lib/i18n";
import type { VoiceProfile, VoiceProfileState } from "@shared/flow-voice-profile";
import { renderShareCard } from "../lib/flow-share-card";

const CARD = "rounded-2xl border border-border bg-card p-5";

/** "Tuesday mornings" in the app language, from the busiest weekday (0 = Sunday) and hour. */
function mostActiveLabel(weekday: number, hour: number): string {
  // 1 January 2023 was a Sunday.
  const day = new Intl.DateTimeFormat(getIntlLocale(), { weekday: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2023, 0, 1 + weekday))
  );
  if (hour >= 5 && hour < 12) return t("{day} mornings", { day });
  if (hour >= 12 && hour < 17) return t("{day} afternoons", { day });
  if (hour >= 17 && hour < 21) return t("{day} evenings", { day });
  return t("{day} nights", { day });
}

function hourLabel(hour: number): string {
  return new Intl.DateTimeFormat(getIntlLocale(), { hour: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(2023, 0, 1, hour))
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 bg-card px-4 py-3">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-small font-medium text-foreground" title={value}>
        {value}
      </p>
      {note ? <p className="mt-0.5 truncate text-caption text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function ShareVoice({ profile }: { profile: VoiceProfile }) {
  const [status, setStatus] = useState<"idle" | "busy" | "copied" | "saved" | "failed">("idle");
  const share = async (action: "copy" | "save") => {
    setStatus("busy");
    try {
      const png = await renderShareCard({
        rtl: isRtl(),
        title: t("My voice with Flow dictation"),
        stats: [{ label: t("Your Voice"), value: profile.archetype }],
        footer: t("Talk, and it types. collabute.ai"),
      });
      const done = await window.collabute.flow.shareCard(png, action);
      if (done) trackEvent(FLOW_INSIGHTS_EVENTS.SHARED, { action, card: "voice" });
      setStatus(done ? (action === "copy" ? "copied" : "saved") : "idle");
    } catch {
      setStatus("failed");
    }
  };
  return (
    <div className="flex items-center gap-2">
      <span className="text-caption text-muted-foreground" aria-live="polite">
        {status === "copied"
          ? t("Image copied")
          : status === "saved"
            ? t("Image saved")
            : status === "failed"
              ? t("Couldn't make the image")
              : ""}
      </span>
      <Button variant="outline" size="sm" disabled={status === "busy"} onClick={() => void share("copy")}>
        <HugeiconsIcon icon={Copy01Icon} size={14} />
        {t("Share")}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("Save image")}
        title={t("Save image")}
        disabled={status === "busy"}
        onClick={() => void share("save")}
      >
        <HugeiconsIcon icon={Download01Icon} size={14} />
      </Button>
    </div>
  );
}

function RetryLine({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
      <span>{message}</span>
      <Button size="xs" variant="ghost" onClick={onRetry}>
        {t("Try again")}
      </Button>
    </div>
  );
}

function errorMessage(error: "offline" | "signed_out" | "failed"): string {
  if (error === "offline") return t("You're offline. Your Voice loads when you're back online.");
  if (error === "signed_out") return t("Sign in to see Your Voice.");
  return t("Your Voice couldn't load.");
}

/**
 * Flow "Your Voice": a short profile of how you dictate. Locked until the first word threshold;
 * the main process caches it and only asks the gateway again at the next threshold.
 */
export function DictationVoiceProfileCard() {
  const [state, setState] = useState<VoiceProfileState | null>(null);
  const number = useMemo(() => createNumberFormat(), []);

  const load = useCallback((retry: boolean) => {
    setState(null);
    void window.collabute.flow
      .getVoiceProfile(retry)
      .catch((): VoiceProfileState => ({ status: "error", totalWords: 0, error: "failed" }))
      .then(setState);
  }, []);

  useEffect(() => load(false), [load]);
  const retry = () => load(true);

  const heading = (
    <h3 className="text-small font-medium text-foreground" id="dictation-voice-profile-heading">
      {t("Your Voice")}
    </h3>
  );

  if (!state) {
    return (
      <section className={CARD} aria-labelledby="dictation-voice-profile-heading">
        {heading}
        <div className="mt-3">
          <LoadingState label={t("Loading Your Voice…")} rows={2} />
        </div>
      </section>
    );
  }

  if (state.status === "locked") {
    const progress = Math.min(1, state.totalWords / state.unlockAt);
    return (
      <section className={CARD} aria-labelledby="dictation-voice-profile-heading">
        {heading}
        <p className="mt-1 text-caption text-muted-foreground">
          {t("Dictate {count} more words to unlock a profile of how you communicate.", {
            count: number.format(Math.max(0, state.unlockAt - state.totalWords)),
          })}
        </p>
        <div
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]"
          role="progressbar"
          aria-label={t("Progress to unlock Your Voice")}
          aria-valuemin={0}
          aria-valuemax={state.unlockAt}
          aria-valuenow={Math.min(state.totalWords, state.unlockAt)}
        >
          <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <p className="mt-2 text-caption text-muted-foreground tabular-nums">
          {t("{count} of {goal} words", {
            count: number.format(state.totalWords),
            goal: number.format(state.unlockAt),
          })}
        </p>
      </section>
    );
  }

  if (state.status === "error") {
    return (
      <section className={CARD} aria-labelledby="dictation-voice-profile-heading">
        {heading}
        <div className="mt-2">
          <RetryLine message={errorMessage(state.error)} onRetry={retry} />
        </div>
      </section>
    );
  }

  const { profile } = state;
  const active = profile.mostActive;
  return (
    <section className={CARD} aria-labelledby="dictation-voice-profile-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {heading}
        <ShareVoice profile={profile} />
      </div>
      <p className="mt-3 font-display text-[28px] leading-tight tracking-[-0.02em] text-foreground">{profile.archetype}</p>
      <p className="mt-2 text-small text-muted-foreground">{profile.description}</p>
      <div className="mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border @[640px]/page:grid-cols-3">
        <Fact label={t("Catchphrase")} value={profile.catchphrase ? `“${profile.catchphrase}”` : "—"} />
        <Fact
          label={t("Most corrected word")}
          value={
            profile.mostCorrectedWord
              ? t("{from} → {to}", profile.mostCorrectedWord)
              : "—"
          }
        />
        <Fact
          label={t("Most productive")}
          value={active ? mostActiveLabel(active.weekday, active.hour) : "—"}
          note={active ? t("Busiest around {time}", { time: hourLabel(active.hour) }) : undefined}
        />
      </div>
      {profile.tips.length > 0 ? (
        <div className="mt-4">
          <p className="text-caption text-muted-foreground">{t("Tips")}</p>
          <ul className="mt-1.5 list-disc space-y-1 ps-5 text-small text-foreground">
            {profile.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-4">
        {state.refreshError ? (
          <RetryLine message={t("Your Voice couldn't update. Showing the last one.")} onRetry={retry} />
        ) : (
          <p className="text-caption text-muted-foreground">
            {state.nextRefreshAt !== null
              ? t("Updates at {count} words.", { count: number.format(state.nextRefreshAt) })
              : t("Made from this Mac's dictation history.")}
          </p>
        )}
      </div>
    </section>
  );
}
