import type { CSSProperties, ReactNode } from "react";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import type {
  CalendarEvent,
  ProactiveCard,
  ProactiveDeckResponse,
} from "@shared/types";
import type { BriefingMeetingItem } from "../lib/briefing-meeting";
import { getDayPhase, getGreeting } from "../lib/day-phase";
import { buildHomeSummary } from "../lib/home-summary";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { DayTimeline } from "./day-timeline";
import { HomeLandscape, landscapeInkStyle } from "./home-landscape";
import { buildMeetingRows, HomeMeetingsCard } from "./home-meetings-card";
import { NeedsYouCard } from "./needs-you-card";
import { getSourceType } from "./source-icon";
import { WeeklyReceiptCard } from "./weekly-receipt-card";

const formatClock = (date: Date) =>
  date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });

interface ProactiveDeckProps {
  deck?: ProactiveDeckResponse | null;
  deckLoading?: boolean;
  onCardOpen: (
    card: ProactiveCard,
    target?: ProactiveCard["clickTarget"]
  ) => void;
  onEscalateBlocker?: (card: ProactiveCard) => void;
  onSuggestionClick?: (suggestion: string) => void;
  userName?: string;
  meetings?: BriefingMeetingItem[];
  onMeetingOpen?: (meeting: BriefingMeetingItem) => void;
  /** Calendar events for the day timeline. */
  events?: CalendarEvent[];
  onEventOpen?: (event: CalendarEvent) => void;
  /** Inline notice shown under the greeting (e.g. a navigation error). */
  notice?: ReactNode;
}

/**
 * Home: a landscape that follows the time of day, a greeting written from real
 * counts, what needs the user, today's meetings, and the shape of the day.
 */
export function ProactiveDeck({
  deck,
  deckLoading,
  onCardOpen,
  onSuggestionClick,
  userName = "there",
  meetings = [],
  onMeetingOpen,
  events = [],
  onEventOpen,
  notice,
}: ProactiveDeckProps) {
  const now = useMinuteClock();
  const phase = getDayPhase(now);
  const cards = [
    deck?.featuredCard,
    ...(deck?.cards ?? []),
    ...(deck?.projectTaskCards ?? []),
  ].filter(
    (card): card is ProactiveCard =>
      Boolean(card) && getSourceType(card as ProactiveCard) !== "integration"
  );
  const firstName = userName.trim().split(/\s+/)[0] || "there";
  const greeting = getGreeting(now);
  const greetingLine =
    firstName === "there"
      ? t("{greeting}, there.", { greeting })
      : t("{greeting}, {name}.", { greeting, name: firstName });

  const rows = buildMeetingRows(meetings, now);
  const live = rows.find((row) => row.state === "live");
  const next = rows.find((row) => row.state === "next");
  const summary = buildHomeSummary({
    phase,
    needsYouCount: cards.length,
    liveMeeting: live ? { title: live.meeting.title } : null,
    nextMeeting: next?.start
      ? { title: next.meeting.title, startTime: next.start }
      : null,
    formatTime: formatClock,
    now,
  });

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
            <em className="block font-light italic">{summary.turn}</em>
          </h1>
          <p className="headline-arrive-sub mt-3.5 max-w-xl text-[14.5px] font-[450] leading-6 text-[var(--hero-ink-muted)]">
            {summary.lede}
          </p>
        </header>

        {notice ? <div className="mt-6">{notice}</div> : null}

        <DayTimeline
          events={events}
          now={now}
          onOpenEvent={onEventOpen}
          className="home-rise mt-12 @[860px]/home:mt-14"
          style={{ "--home-rise-delay": "320ms" } as CSSProperties}
        />

        <div
          className="home-rise mt-4 grid grid-cols-1 gap-4 @[860px]/home:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
          style={{ "--home-rise-delay": "440ms" } as CSSProperties}
        >
          <NeedsYouCard
            cards={cards}
            loading={deckLoading}
            onOpen={onCardOpen}
            onSuggestionClick={onSuggestionClick}
          />
          <HomeMeetingsCard
            meetings={meetings}
            now={now}
            onOpen={onMeetingOpen}
          />
        </div>

        <WeeklyReceiptCard
          now={now}
          name={firstName === "there" ? undefined : firstName}
          className="home-rise mt-4"
          style={{ "--home-rise-delay": "560ms" } as CSSProperties}
        />
      </div>
    </section>
  );
}
