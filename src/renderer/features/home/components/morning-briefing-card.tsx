import {
  BrainIcon,
  CalendarIcon,
  CaretRightIcon,
  ChatCircleIcon,
  FileTextIcon,
} from "@renderer/lib/hugeicons";
import type {
  DailyBriefingResponse,
  MorningBriefingAction,
  ProactiveCard,
  ProactiveDeckResponse,
} from "@shared/types";
import {
  getBriefingMeetingMeta,
  type BriefingMeetingItem,
  type BriefingMeetingProvider,
} from "../lib/briefing-meeting";
import { getMorningBriefingCardTitle } from "./morning-briefing-card-title";

function getSourceType(card: ProactiveCard): string {
  return card.sourceTypes[0] ?? card.sources[0]?.type ?? "memory";
}

function SourceIcon({
  card,
  className,
}: {
  card: ProactiveCard;
  className?: string;
}) {
  const iconClassName = className ?? "h-5 w-5";

  switch (getSourceType(card)) {
    case "calendar":
    case "meeting":
      return (
        <img
          src="/google-calendar-logo.png"
          alt=""
          className={`${iconClassName} object-contain`}
        />
      );
    case "slack":
      return (
        <img
          src="/slack-logo.png"
          alt=""
          className={`${iconClassName} object-contain`}
        />
      );
    case "linear":
      return (
        <>
          <img
            src="/linear-icon.png"
            alt=""
            className={`${iconClassName} object-contain dark:hidden`}
          />
          <img
            src="/linear-dark.webp"
            alt=""
            className={`${iconClassName} hidden object-contain dark:block`}
          />
        </>
      );
    case "jira":
      return (
        <img
          src="/jira-logo.png"
          alt=""
          className={`${iconClassName} object-contain`}
        />
      );
    case "mcp":
      return (
        <img
          src="/logo.png"
          alt=""
          className={`${iconClassName} rounded-full object-contain`}
        />
      );
    case "chat":
      return (
        <ChatCircleIcon
          className={iconClassName}
          strokeWidth={1.7}
          aria-hidden="true"
        />
      );
    case "memory":
      return (
        <BrainIcon
          className={iconClassName}
          strokeWidth={1.7}
          aria-hidden="true"
        />
      );
    default:
      return (
        <FileTextIcon
          className={iconClassName}
          strokeWidth={1.7}
          aria-hidden="true"
        />
      );
  }
}

function GreetingHeader({
  firstName,
  stats,
}: {
  firstName: string;
  stats?: { meetings?: number; tasks?: number };
}) {
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const summary: string[] = [];

  if (stats?.meetings) summary.push(`${stats.meetings} upcoming meetings`);
  if (stats?.tasks) summary.push(`${stats.tasks} tasks due today`);

  return (
    <header className="mb-9">
      <h1 className="text-[17px] font-semibold tracking-[-0.01em] text-foreground">
        {greeting}, {firstName}.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
        Here are the most useful updates from your work today
        {summary.length > 0 ? ` · ${summary.join(" · ")}` : ""}.
      </p>
    </header>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-sm font-semibold text-foreground">{children}</h2>
  );
}

function PrimaryActionCard({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: (card: ProactiveCard, target?: ProactiveCard["clickTarget"]) => void;
}) {
  const title = getMorningBriefingCardTitle(card);

  return (
    <button
      type="button"
      onClick={() => onOpen(card, card.cta ?? card.clickTarget)}
      className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-border/45 bg-muted/60 p-4 text-left outline-none transition-[transform,background-color,border-color,box-shadow] delay-0 duration-200 ease-out hover:-translate-y-px hover:border-border/70 hover:bg-muted/80 hover:shadow-sm hover:delay-75 focus-visible:border-border/70 focus-visible:bg-muted/80 focus-visible:ring-2 focus-visible:ring-accent/50 motion-reduce:transform-none motion-reduce:transition-none"
      aria-label={`Open ${title}`}
    >
      <span className="inline-flex h-5 w-5 items-center justify-center text-muted-foreground transition-[color,transform] delay-0 duration-200 ease-out group-hover:scale-[1.04] group-hover:text-foreground/80 group-hover:delay-75 motion-reduce:transform-none motion-reduce:transition-none">
        <SourceIcon card={card} />
      </span>
      <span className="mt-7 text-sm font-medium leading-5 text-foreground transition-colors delay-0 duration-200 ease-out group-hover:text-foreground group-hover:delay-75 motion-reduce:transition-none">
        {title}
      </span>
    </button>
  );
}

function BriefingRow({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: (card: ProactiveCard, target?: ProactiveCard["clickTarget"]) => void;
}) {
  const title = getMorningBriefingCardTitle(card);

  return (
    <li className="border-t border-border/35 first:border-t-0">
      <button
        type="button"
        onClick={() => onOpen(card, card.cta ?? card.clickTarget)}
        className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-xl px-2 py-4 text-left outline-none transition-[background-color,box-shadow] delay-0 duration-200 ease-out hover:bg-muted/55 hover:shadow-sm hover:delay-75 focus-visible:bg-muted/55 focus-visible:ring-2 focus-visible:ring-accent/50 motion-reduce:transition-none"
        aria-label={`Open ${title}`}
      >
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground transition-[color,transform] delay-0 duration-200 ease-out group-hover:scale-[1.04] group-hover:text-foreground/80 group-hover:delay-75 motion-reduce:transform-none motion-reduce:transition-none">
          <SourceIcon card={card} />
        </span>
        <span className="truncate text-sm font-normal text-foreground/90 transition-colors delay-0 duration-200 ease-out group-hover:text-foreground group-hover:delay-75 motion-reduce:transition-none">
          {title}
        </span>
      </button>
    </li>
  );
}

const MEETING_PROVIDER_ASSETS: Partial<
  Record<BriefingMeetingProvider, { src: string; label: string }>
> = {
  "google-meet": { src: "/google-meet-logo.svg", label: "Google Meet" },
  zoom: { src: "/zoom-meeting-logo.svg", label: "Zoom" },
  teams: { src: "/teams-logo.png", label: "Microsoft Teams" },
};

function MeetingProviderIcon({
  provider,
}: {
  provider: BriefingMeetingProvider;
}) {
  const asset = MEETING_PROVIDER_ASSETS[provider];

  if (asset) {
    return (
      <img
        src={asset.src}
        alt=""
        className="h-5 w-5 object-contain"
        title={asset.label}
      />
    );
  }

  return (
    <CalendarIcon
      className="h-5 w-5 text-muted-foreground"
      strokeWidth={1.7}
      aria-hidden="true"
    />
  );
}

function BriefingMeetingRows({
  meetings,
  onOpen,
}: {
  meetings: BriefingMeetingItem[];
  onOpen?: (meeting: BriefingMeetingItem) => void;
}) {
  if (meetings.length === 0) return null;

  return (
    <div className="mt-8">
      <SectionTitle>Meetings:</SectionTitle>
      <ul className="space-y-2" aria-label="Meetings">
        {meetings.map((meeting) => {
          const meta = getBriefingMeetingMeta(meeting);
          return (
            <li key={`${meeting.kind}:${meeting.id}`}>
              <button
                type="button"
                onClick={() => onOpen?.(meeting)}
                className="group flex min-h-11 w-full items-center gap-3 rounded-xl bg-muted/60 px-3 py-2.5 text-left outline-none transition-[background-color,box-shadow] duration-200 ease-out hover:bg-muted/85 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-accent/50 motion-reduce:transition-none"
                aria-label={`Open ${meeting.title}, ${meta}`}
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
                  <MeetingProviderIcon provider={meeting.provider} />
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground/90 group-hover:text-foreground">
                    {meeting.title}
                  </span>
                  {meeting.prep ? (
                    <span className="shrink-0 rounded-full bg-background px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Prep
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {meta}
                </span>
                <CaretRightIcon
                  className="h-4 w-4 shrink-0 text-muted-foreground/65 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function EmptyBriefing({
  onSuggestionClick,
}: {
  onSuggestionClick: (suggestion: string) => void;
}) {
  const suggestions = ["What's on my schedule?", "Show my recent meetings"];

  return (
    <div className="border-t border-border/65 py-6">
      <p className="text-sm text-muted-foreground">
        No high-confidence updates from connected context yet.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="rounded-xl border border-border/70 bg-muted/45 px-3 py-2 text-xs font-medium text-foreground outline-none transition-[background-color,border-color,box-shadow] delay-0 duration-200 ease-out hover:border-border hover:bg-muted/70 hover:shadow-sm hover:delay-75 focus-visible:border-border focus-visible:bg-muted/70 focus-visible:ring-2 focus-visible:ring-accent/50 motion-reduce:transition-none"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

interface ProactiveDeckProps {
  deck?: ProactiveDeckResponse | null;
  onCardOpen: (
    card: ProactiveCard,
    target?: ProactiveCard["clickTarget"]
  ) => void;
  onEscalateBlocker?: (card: ProactiveCard) => void;
  onSuggestionClick?: (suggestion: string) => void;
  userName?: string;
  upcomingMeetings?: number;
  tasksDue?: number;
  meetings?: BriefingMeetingItem[];
  onMeetingOpen?: (meeting: BriefingMeetingItem) => void;
}

export function ProactiveDeck({
  deck,
  onCardOpen,
  onSuggestionClick,
  userName = "there",
  upcomingMeetings,
  tasksDue,
  meetings = [],
  onMeetingOpen,
}: ProactiveDeckProps) {
  const cards = [
    deck?.featuredCard,
    ...(deck?.cards ?? []),
    ...(deck?.projectTaskCards ?? []),
  ].filter(
    (card): card is ProactiveCard =>
      Boolean(card) && getSourceType(card as ProactiveCard) !== "integration"
  );
  const primaryCards = cards.slice(0, 2);
  const remainingCards = cards.slice(2);
  const firstName = userName.trim().split(/\s+/)[0] || "there";
  const stats =
    upcomingMeetings !== undefined || tasksDue !== undefined
      ? { meetings: upcomingMeetings, tasks: tasksDue }
      : undefined;

  return (
    <section className="mx-auto w-full max-w-[680px] px-1">
      <GreetingHeader firstName={firstName} stats={stats} />

      {cards.length > 0 ? (
        <>
          <div>
            <SectionTitle>Start with what matters:</SectionTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {primaryCards.map((card) => (
                <PrimaryActionCard
                  key={card.id}
                  card={card}
                  onOpen={onCardOpen}
                />
              ))}
            </div>
          </div>

          {remainingCards.length > 0 ? (
            <div className="mt-8">
              <SectionTitle>When you're ready, continue with:</SectionTitle>
              <ul>
                {remainingCards.map((card) => (
                  <BriefingRow key={card.id} card={card} onOpen={onCardOpen} />
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyBriefing onSuggestionClick={onSuggestionClick ?? (() => {})} />
      )}

      <BriefingMeetingRows meetings={meetings} onOpen={onMeetingOpen} />
    </section>
  );
}

interface DailyBriefingCardProps {
  briefing: DailyBriefingResponse;
  onDismiss?: () => void;
  onAction: (action: MorningBriefingAction) => void;
  userName?: string;
  upcomingMeetings?: number;
  tasksDue?: number;
}

export function DailyBriefingCard({
  briefing,
  onAction,
  userName,
  upcomingMeetings,
  tasksDue,
}: DailyBriefingCardProps) {
  const deck: ProactiveDeckResponse = {
    id: briefing.id,
    profile: briefing.profile,
    profileLabel: briefing.profileLabel,
    localDate: briefing.localDate,
    timezone: briefing.timezone,
    slot: "morning",
    generatedAt: briefing.generatedAt,
    freshness: briefing.freshness,
    featuredCard: briefing.actions[0]
      ? actionToProactiveCard(briefing.actions[0])
      : null,
    cards: briefing.actions.slice(1, 4).map(actionToProactiveCard),
    projectTaskCards: [],
  };

  return (
    <ProactiveDeck
      deck={deck}
      onCardOpen={(card) => {
        const action = briefing.actions.find(
          (item) => `briefing:${item.id}` === card.id
        );
        if (action) onAction(action);
      }}
      userName={userName}
      upcomingMeetings={upcomingMeetings}
      tasksDue={tasksDue}
    />
  );
}

function actionToProactiveCard(action: MorningBriefingAction): ProactiveCard {
  const targetType =
    action.cta.targetType === "decision" ? "chat" : action.cta.targetType;

  return {
    id: `briefing:${action.id}`,
    kind: action.actionType === "respond_decision" ? "decision" : "action",
    title: action.title,
    body: action.reason,
    priority:
      action.priority === "urgent"
        ? "critical"
        : action.priority === "high"
          ? "high"
          : "normal",
    confidence: action.confidence,
    sourceTypes: action.sources.map((source) =>
      source.type === "meeting"
        ? "meeting"
        : source.type === "task"
          ? "linear"
          : "memory"
    ),
    sources: action.sources,
    cta: {
      label: action.cta.label,
      targetType,
      targetId: action.cta.targetId,
      prompt: action.cta.prompt,
    },
    clickTarget: {
      targetType,
      targetId: action.cta.targetId,
      prompt: action.cta.prompt,
    },
  };
}

export const MorningBriefingCard = DailyBriefingCard;
