import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  AiVoiceIcon,
  ArrowRight01Icon,
  InboxIcon,
  StopIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { useInboxUnreadCount } from "@renderer/features/inbox/hooks/use-inbox-queries";
import { useAgentJobs } from "@renderer/features/activity/hooks/use-agent-jobs";
import { AgentJobRow } from "@renderer/features/activity/components/agent-job-row";
import {
  groupAgentJobs,
  jobsFinishedSince,
} from "@renderer/features/activity/lib/agent-job-groups";
import { isLiveRecordingSession } from "@renderer/features/recording/lib/is-live-recording-session";
import type { CalendarEvent, RecordingState } from "@shared/types";
import type { FlowVoiceState } from "@shared/types/notch";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutLabel,
  dictationShortcutParts,
  dictationShortcutsMatch,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcutLabel,
} from "@shared/flow-shortcut";
import { voiceKeyPlatform } from "@renderer/lib/platform";
import { tourAnchor } from "@renderer/features/tour";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import { getDayPhase, getGreeting } from "../lib/day-phase";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { DayTimeline } from "./day-timeline";
import { ReferralGiftCard } from "./referral-gift-card";
import { FlowMilestoneCard } from "./flow-milestone-card";
import { HomeLandscape, landscapeInkStyle } from "./home-landscape";
import { YearInReviewBanner } from "@renderer/features/year-in-review";

/** Shortcut hints sit on the landscape; a dark pill keeps them readable. */
const HERO_HINT_CLASS = "rounded-full bg-black/25 px-3 py-1 backdrop-blur-sm";

/** When the user last had Flow home open; "While you were away" starts here. */
const LAST_SEEN_KEY = "flow-home:last-seen";
/** Never look further back than this. */
const AWAY_WINDOW_MS = 12 * 60 * 60_000;
const MAX_JOB_ROWS = 4;

const formatClock = (date: Date) =>
  date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });

interface FlowHomeProps {
  userName: string;
  recording: RecordingState | null;
  /** The next 24 hours of calendar events. */
  events: CalendarEvent[];
  onOpenEvent: (event: CalendarEvent) => void;
  onRecordEvent: (event: CalendarEvent) => void;
  onOpenActivity?: () => void;
  /** Signed-in user, for the Flow milestones already shown to them. */
  userId?: string | null;
  /** Settings › Refer & earn. */
  onOpenReferrals?: () => void;
  /** Inline notice under the greeting (e.g. a navigation error). */
  notice?: ReactNode;
}

/**
 * Flow home: talk first. The greeting and Talk to Flow up top, then what Flow
 * is doing and what waits on the user, what happened while they were away,
 * and the next meeting. Typing stays in the composer below.
 */
export function FlowHome({
  userName,
  recording,
  events,
  onOpenEvent,
  onRecordEvent,
  onOpenActivity,
  userId = null,
  onOpenReferrals,
  notice,
}: FlowHomeProps) {
  const now = useMinuteClock();
  const phase = getDayPhase(now);
  const firstName = userName.trim().split(/\s+/)[0] || "";
  const greeting = getGreeting(now);
  const greetingLine = firstName
    ? t("{greeting}, {name}.", { greeting, name: firstName })
    : t("{greeting}, there.", { greeting });

  const { jobs, act } = useAgentJobs();
  const { data: unreadCount = 0 } = useInboxUnreadCount();
  const awaySince = useAwaySince();
  const groups = useMemo(() => groupAgentJobs(jobs), [jobs]);
  const activeJobs = [...groups.needsYou, ...groups.queuedOrRunning];
  const finishedWhileAway = useMemo(
    () => jobsFinishedSince(jobs, awaySince),
    [jobs, awaySince]
  );
  const nextEvent = useMemo(
    () =>
      events
        .filter((event) => Date.parse(event.endTime) > now.getTime())
        .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))[0] ??
      null,
    [events, now]
  );

  return (
    <section className="@container/home relative min-h-full pb-10">
      <HomeLandscape
        phase={phase}
        className="absolute inset-x-0 top-0 h-[400px] overflow-hidden rounded-t-[var(--radius-panel)]"
      />

      <div className="relative mx-auto w-full max-w-[1080px] px-6 @[720px]/home:px-12">
        <header
          className="pt-12 @[720px]/home:pt-14"
          style={landscapeInkStyle(phase)}
        >
          <h1 className="headline-arrive font-display text-[36px] leading-[1.02] tracking-[-0.03em] text-[var(--hero-ink)] @[720px]/home:text-[44px]">
            {greetingLine}
            <em className="block font-light italic">
              {t("What do you need?")}
            </em>
          </h1>
          <p className="headline-arrive-sub mt-3.5 max-w-xl text-[14.5px] font-[450] leading-6 text-[var(--hero-ink-muted)]">
            {t(
              "Say it and Obvee gets it done: a draft, a coding task, a ticket, or a catch-up on what you missed."
            )}
          </p>
          <FlowVoiceControl />
        </header>

        {notice ? <div className="mt-6">{notice}</div> : null}

        <YearInReviewBanner className="home-rise mt-8" />

        <FlowMilestoneCard
          userId={userId}
          onOpenReferrals={onOpenReferrals}
          className="home-rise mt-8"
        />

        <ReferralGiftCard className="home-rise mt-8" />

        <DayTimeline
          events={events}
          now={now}
          onOpenEvent={onOpenEvent}
          className="home-rise mt-12 @[860px]/home:mt-14"
          style={{ "--home-rise-delay": "320ms" } as CSSProperties}
        />

        <div
          className="home-rise mt-4 grid grid-cols-1 gap-4 @[860px]/home:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
          style={{ "--home-rise-delay": "440ms" } as CSSProperties}
        >
          <HomeCard
            title={t("Obvee is on it")}
            anchor="home.jobs"
            action={
              onOpenActivity && jobs.length > 0 ? (
                <SeeAllButton onClick={onOpenActivity} />
              ) : undefined
            }
          >
            {activeJobs.length === 0 ? (
              <EmptyLine
                title={t("Nothing running.")}
                detail={t(
                  "Longer asks, like research or a coding task, run here while you keep working."
                )}
              />
            ) : (
              <div className="space-y-0.5 px-1.5 pb-2">
                {activeJobs.slice(0, MAX_JOB_ROWS).map((job) => (
                  <AgentJobRow
                    key={job.id}
                    job={job}
                    onAction={(action, jobId) => void act(action, jobId)}
                    compact
                  />
                ))}
              </div>
            )}
          </HomeCard>

          <div className="flex flex-col gap-4">
            <HomeCard title={t("While you were away")}>
              {finishedWhileAway.length === 0 && unreadCount === 0 ? (
                <EmptyLine
                  title={t("You’re all caught up.")}
                  detail={t("Ask Obvee “what did I miss?” any time.")}
                />
              ) : (
                <div className="space-y-0.5 px-1.5 pb-2">
                  {finishedWhileAway.slice(0, 3).map((job) => (
                    <AgentJobRow
                      key={job.id}
                      job={job}
                      onAction={(action, jobId) => void act(action, jobId)}
                      compact
                    />
                  ))}
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onOpenActivity}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start transition-colors hover:bg-muted/50"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
                        <HugeiconsIcon icon={InboxIcon} size={15} />
                      </span>
                      <span className="min-w-0 flex-1 text-meta font-medium text-foreground">
                        {t("{count} unread in your inbox", {
                          count: unreadCount,
                        })}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </HomeCard>

            <HomeCard title={t("Next meeting")}>
              {nextEvent ? (
                <NextMeeting
                  event={nextEvent}
                  now={now}
                  recording={recording}
                  onOpen={() => onOpenEvent(nextEvent)}
                  onRecord={() => onRecordEvent(nextEvent)}
                />
              ) : (
                <EmptyLine
                  title={t("A clear calendar.")}
                  detail={t("No meetings in the next 24 hours.")}
                />
              )}
            </HomeCard>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Mirrors the notch: Talk to Flow when idle, its state and Stop otherwise. */
function FlowVoiceControl() {
  const [state, setState] = useState<FlowVoiceState>({ kind: "idle" });
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [agentShortcut, setAgentShortcut] = useState<DictationShortcut>(
    DEFAULT_AGENT_SHORTCUT
  );
  const [notice, setNotice] = useState<string | null>(null);
  const health = useVoiceShortcutHealth();

  useEffect(() => {
    const voice = window.collabute.voice;
    if (!voice) return;
    let cancelled = false;
    const unsubscribe = voice.onState((next) => {
      if (!cancelled) setState(next);
    });
    void voice
      .getState()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch(() => {});
    void window.collabute.dictation
      .getShortcut()
      .then((next) => {
        if (!cancelled) setShortcut(next);
      })
      .catch(() => {});
    void window.collabute.dictation
      .getAgentShortcut()
      .then((next) => {
        if (!cancelled) setAgentShortcut(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const busy =
    state.kind === "listening" ||
    state.kind === "working" ||
    state.kind === "speaking";
  const label =
    state.kind === "listening"
      ? t("Listening…")
      : state.kind === "working"
        ? t("Working on it…")
        : state.kind === "speaking"
          ? t("Speaking…")
          : t("Talk to Obvee");

  const handleClick = async () => {
    setNotice(null);
    if (busy) {
      await window.collabute.voice.stopFlow();
      return;
    }
    const result = await window.collabute.voice.startFlow();
    if (result.success) return;
    setNotice(
      result.reason === "meeting"
        ? t("Obvee pauses while a meeting is recording.")
        : result.reason === "busy"
          ? t("Finish dictating first.")
          : t("Obvee isn’t available on this computer yet.")
    );
  };

  const keyPlatform = voiceKeyPlatform();
  const keys = dictationShortcutLabel(shortcut, keyPlatform);
  // Windows: a shortcut that couldn't be set up isn't offered as working.
  const dictationBroken = shortcutFailed(health, "dictation");
  const flowBroken = shortcutFailed(health, "flow");
  const dictationHint = dictationBroken
    ? t("The dictation shortcut isn’t working. Open Settings › Dictation.")
    : shortcut.kind === "modifier"
      ? t("Double-tap {keys} to dictate anywhere", { keys })
      : t("Press {keys} to dictate anywhere", { keys });
  const windows = keyPlatform === "windows";
  const agentOn = windows
    ? !flowBlockedByDictation(shortcut, "windows")
    : !dictationShortcutsMatch(shortcut, agentShortcut);
  const agentKeys = windows
    ? flowShortcutLabel("windows")
    : dictationShortcutParts(agentShortcut).join(" ");
  const agentHint = !agentOn
    ? null
    : windows || agentShortcut.kind === "combo"
      ? t("Press {keys} to talk to Obvee", { keys: agentKeys })
      : t("Double-tap {keys} to talk to Obvee", { keys: agentKeys });
  const caption = busy && state.text ? state.text : null;

  return (
    <div className="headline-arrive-sub mt-7">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-live="polite"
          {...tourAnchor("home.talk")}
          className={cn(
            "group inline-flex h-12 items-center gap-2.5 rounded-full ps-2 pe-5 text-[15px] font-medium shadow-sm transition-colors",
            busy
              ? "bg-foreground text-background hover:bg-foreground/90"
              : "bg-card text-foreground hover:bg-card/90"
          )}
        >
          <span
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full",
              busy ? "bg-background/15" : "bg-primary text-primary-foreground"
            )}
          >
            <HugeiconsIcon
              icon={busy ? StopIcon : AiVoiceIcon}
              size={16}
              className={cn(
                state.kind === "listening" && "motion-safe:animate-pulse"
              )}
            />
          </span>
          {label}
        </button>
        <div className="flex flex-wrap items-center gap-2 text-small text-white">
          {(agentOn || (windows && flowBroken)) && (
            <span className={HERO_HINT_CLASS}>
              {windows && flowBroken
                ? t(
                    "The Obvee shortcut isn’t working. Click Talk to Obvee instead."
                  )
                : agentHint}
            </span>
          )}
          <span className={HERO_HINT_CLASS}>{dictationHint}</span>
        </div>
      </div>
      {caption && (
        <p
          dir="auto"
          className="mt-3 max-w-xl truncate text-small text-[var(--hero-ink-muted)]"
        >
          {caption}
        </p>
      )}
      {notice && (
        <p className="mt-3 text-small text-[var(--hero-ink-muted)]">{notice}</p>
      )}
    </div>
  );
}

function NextMeeting({
  event,
  now,
  recording,
  onOpen,
  onRecord,
}: {
  event: CalendarEvent;
  now: Date;
  recording: RecordingState | null;
  onOpen: () => void;
  onRecord: () => void;
}) {
  const start = new Date(event.startTime);
  const live = start.getTime() <= now.getTime();
  const recordingNow = isLiveRecordingSession(recording?.status);
  return (
    <div className="flex items-center gap-3 px-[18px] pb-4 pt-1">
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 text-start"
      >
        <p
          dir="auto"
          className="truncate text-meta font-medium text-foreground"
        >
          {event.title?.trim() || t("Untitled meeting")}
        </p>
        <p className="mt-0.5 text-small text-muted-foreground tabular-nums">
          {live ? t("Now") : formatClock(start)}
        </p>
      </button>
      {!recordingNow && (
        <Button size="sm" variant="outline" onClick={onRecord}>
          <HugeiconsIcon icon={Video02Icon} size={14} />
          {t("Record")}
        </Button>
      )}
    </div>
  );
}

function HomeCard({
  title,
  action,
  anchor,
  children,
}: {
  title: string;
  action?: ReactNode;
  /** A first-run tour stop. */
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      {...(anchor ? tourAnchor(anchor) : {})}
      className="overflow-hidden rounded-[18px] border border-border bg-card"
    >
      <header className="flex items-center justify-between px-[18px] pb-2 pt-4">
        <h2 className="text-eyebrow">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function SeeAllButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
    >
      {t("See all")}
      <HugeiconsIcon
        icon={ArrowRight01Icon}
        size={12}
        className="rtl:-scale-x-100"
      />
    </button>
  );
}

function EmptyLine({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="px-[18px] pb-5 pt-2">
      <p className="font-display text-[19px] leading-snug tracking-[-0.015em] text-foreground">
        {title}
      </p>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{detail}</p>
    </div>
  );
}

/**
 * The cutoff for "While you were away": when Flow home was last open, at most
 * 12 hours back. It stays fixed while the page is open and moves forward when
 * the user leaves the window or the page.
 */
function useAwaySince(): number {
  const [since] = useState(() => {
    const floor = Date.now() - AWAY_WINDOW_MS;
    const stored = Number(localStorage.getItem(LAST_SEEN_KEY));
    return Number.isFinite(stored) && stored > floor ? stored : floor;
  });

  useEffect(() => {
    const markSeen = () =>
      localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
    window.addEventListener("blur", markSeen);
    return () => {
      window.removeEventListener("blur", markSeen);
      markSeen();
    };
  }, []);

  return since;
}
