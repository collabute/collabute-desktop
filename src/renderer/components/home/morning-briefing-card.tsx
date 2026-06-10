import { useState } from "react";
import type {
  DailyBriefingResponse,
  MorningBriefingAction,
  ProactiveCard,
  ProactiveDeckResponse,
  ProactiveCardSourceType,
  ProjectHealthSignal,
} from "../../../shared/types";

/* ────────────────────────────────────────────────────────────
   Morning Briefing — Bento Grid
   
   Card shells with source-specific layouts. Calendar cards use
   richContent.calendar (attendees, time, location). Project task
   cards use richContent.projectTask.
   ──────────────────────────────────────────────────────────── */

// ─── Color tokens per source type ──────────────────────────
const SOURCE_COLORS: Record<string, string> = {
  calendar: "#217ce5",
  meeting: "#217ce5",
  slack: "#9b59b6",
  linear: "#217ce5",
  jira: "#217ce5",
  integration: "#6b7280",
  chat: "#ec4899",
  memory: "#42d392",
  mcp: "#14b8a6",
};

const SOURCE_LABELS: Record<string, string> = {
  calendar: "CALENDAR",
  meeting: "CALENDAR",
  slack: "SLACK",
  linear: "LINEAR",
  jira: "JIRA",
  integration: "INTEGRATIONS",
  chat: "CHAT CONTEXT",
  memory: "MEETING CONTEXT",
  mcp: "FOLLOW-UP",
};

function getSourceType(card: ProactiveCard): string {
  return card.sourceTypes[0] ?? card.sources[0]?.type ?? "memory";
}

function getSourceColor(card: ProactiveCard): string {
  return SOURCE_COLORS[getSourceType(card)] ?? "#6b7280";
}

function getSourceLabel(card: ProactiveCard): string {
  return SOURCE_LABELS[getSourceType(card)] ?? "CONTEXT";
}

function taskProviderActionLabel(card: ProactiveCard): string {
  return getSourceType(card) === "jira" ? "Open in Jira" : "Open in Linear";
}

// ─── Shared components ─────────────────────────────────────

function SourceDot({ card }: { card: ProactiveCard }) {
  return (
    <span
      className="inline-block rounded-full shrink-0"
      style={{
        width: 8,
        height: 8,
        backgroundColor: getSourceColor(card),
      }}
      aria-hidden="true"
    />
  );
}

function SourceHeader({
  card,
  timestamp,
}: {
  card: ProactiveCard;
  timestamp?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 mb-1.5">
      <div className="flex items-center gap-2">
        <SourceDot card={card} />
        <span
          className="text-[11px] font-medium uppercase tracking-[0.15em]"
          style={{ color: "var(--muted-foreground)" }}
        >
          {getSourceLabel(card)}
        </span>
      </div>
      {timestamp ? (
        <span
          className="text-[11px]"
          style={{ color: "var(--muted-foreground)", opacity: 0.7 }}
        >
          {timestamp}
        </span>
      ) : null}
    </div>
  );
}

function ActionPill({
  label,
  onClick,
  className,
}: {
  label: string;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`mc-action-pill inline-flex items-center ${className ?? ""}`}
    >
      {label}
    </button>
  );
}

function CardShell({
  children,
  onClick,
  className = "",
  span = 1,
  noHover = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  span?: 1 | 2 | 3;
  noHover?: boolean;
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`mc-card-shell ${noHover ? "mc-card-shell-no-hover " : ""}${className}`}
      style={
        span && span > 1
          ? ({ gridColumn: `span ${span}` } as React.CSSProperties)
          : undefined
      }
    >
      {children}
    </div>
  );
}

// ─── Card type renderers ───────────────────────────────────

function attendeeInitials(attendee: { displayName: string | null; email: string }): string {
  const name = attendee.displayName?.trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  return attendee.email.slice(0, 2).toUpperCase();
}

function AttendeeStack({
  attendees,
}: {
  attendees: Array<{ email: string; displayName: string | null; avatarUrl: string | null }>;
}) {
  if (attendees.length === 0) return null;

  const visible = attendees.slice(0, 4);
  const overflow = attendees.length - visible.length;

  return (
    <div className="flex items-center gap-2 mb-2">
      <div className="flex items-center -space-x-1.5">
        {visible.map((attendee) => (
          <span
            key={attendee.email}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-medium shrink-0"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--muted)",
              color: "var(--foreground)",
            }}
            title={attendee.displayName ?? attendee.email}
          >
            {attendee.avatarUrl ? (
              <img
                src={attendee.avatarUrl}
                alt=""
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              attendeeInitials(attendee)
            )}
          </span>
        ))}
      </div>
      <span className="text-[11px] truncate" style={{ color: "var(--muted-foreground)" }}>
        {overflow > 0
          ? `${attendeeDisplayName(visible[0]!)} +${attendees.length - 1}`
          : attendees.length === 1
            ? attendeeDisplayName(attendees[0]!)
            : `${attendees.length} attendees`}
      </span>
    </div>
  );
}

function attendeeDisplayName(attendee: {
  displayName: string | null;
  email: string;
}): string {
  return attendee.displayName?.trim() || attendee.email.split("@")[0] || attendee.email;
}

function CalendarCard({
  card,
  onOpen,
  onCtaClick,
}: {
  card: ProactiveCard;
  onOpen: () => void;
  onCtaClick: () => void;
}) {
  const calendar = card.richContent?.calendar;
  const timeText = calendar?.timeLabel ?? compactBody(card.body).split(" · ")[0] ?? "Today";
  const locationText =
    calendar?.location?.trim() ||
    compactBody(card.body)
      .split(" · ")
      .slice(1)
      .find((part) => !part.toLowerCase().includes("attendee")) ||
    "";
  const attendees = calendar?.attendees ?? [];
  const ctaLabel = card.cta?.label ?? "Prepare Notes";

  return (
    <CardShell onClick={onOpen} span={2}>
      <SourceHeader card={card} timestamp={calendar?.dateLabel} />

      <h3 className="text-[15px] font-semibold leading-tight mb-1.5">
        {compactTitle(calendar?.title ?? card.title)}
      </h3>

      <div className="min-w-0 mb-1.5">
        <p className="text-[12px] font-medium">{timeText}</p>
        {locationText ? (
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--muted-foreground)" }}
          >
            {locationText}
          </p>
        ) : null}
      </div>

      <AttendeeStack attendees={attendees} />

      <ActionPill
        label={ctaLabel}
        onClick={(e) => {
          e.stopPropagation();
          onCtaClick();
        }}
      />
    </CardShell>
  );
}

function SlackCard({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: () => void;
}) {
  return (
    <CardShell onClick={onOpen}>
      <SourceHeader card={card} />

      <h3 className="text-[14px] font-semibold leading-tight mb-1.5">
        {compactTitle(card.title)}
      </h3>

      <div
        className="text-[12px] leading-normal mb-2 pl-3 border-l-2"
        style={{
          color: "var(--muted-foreground)",
          borderColor: getSourceColor(card),
        }}
      >
        "{compactBody(card.body)}"
      </div>

      <ActionPill
        label="Reply in Thread"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      />
    </CardShell>
  );
}

function MeetingContextCard({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: () => void;
}) {
  const bullets = extractBullets(card.body);

  return (
    <CardShell onClick={onOpen}>
      <SourceHeader card={card} />

      <h3 className="text-[14px] font-semibold leading-tight mb-1.5">
        {compactTitle(card.title)}
      </h3>

      {bullets.length > 0 ? (
        <ul className="space-y-1.5 mb-1.5">
          {bullets.map((bullet, i) => (
            <li
              key={i}
              className="text-[12px] leading-normal flex items-start gap-2"
              style={{ color: "var(--muted-foreground)" }}
            >
              <span
                className="mt-1.5 shrink-0 w-1 h-1 rounded-full"
                style={{ backgroundColor: getSourceColor(card) }}
              />
              {bullet}
            </li>
          ))}
        </ul>
      ) : (
        <p
          className="text-[12px] leading-normal mb-1.5 line-clamp-3"
          style={{ color: "var(--muted-foreground)" }}
        >
          {compactBody(card.body)}
        </p>
      )}

      <ActionPill
        label="Review All"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      />
    </CardShell>
  );
}

function ChatContextCard({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: () => void;
}) {
  return (
    <CardShell onClick={onOpen}>
      <SourceHeader card={card} />

      <p
        className="text-[12px] leading-normal mb-1.5 line-clamp-3"
        style={{ color: "var(--muted-foreground)" }}
      >
        {compactBody(card.body)}
      </p>

      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[12px] font-medium">
          {compactTitle(card.title)}
        </span>
      </div>

      <ActionPill
        label="Continue"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      />
    </CardShell>
  );
}

function IconBadge({ type }: { type: string }) {
  if (type === "linear" || type === "jira") {
    return (
      <span
        className="inline-flex items-center justify-center rounded-full shrink-0 shadow-sm border"
        style={{
          width: 18,
          height: 18,
          backgroundColor: "var(--card-foreground)",
          borderColor: "var(--border)",
        }}
        aria-hidden="true"
      >
        <img
          src="/linear-dark.webp"
          alt=""
          className="h-3.5 w-3.5 object-contain block dark:hidden"
        />
        <img
          src="/linear-icon.png"
          alt=""
          className="h-3.5 w-3.5 object-contain hidden dark:block"
        />
      </span>
    );
  }

  return (
    <span
      className="inline-block rounded-full shrink-0"
      style={{ width: 8, height: 8, backgroundColor: SOURCE_COLORS[type] ?? "#6b7280" }}
      aria-hidden="true"
    />
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`mc-chevron ${expanded ? "mc-chevron-expanded" : ""}`}
      aria-hidden="true"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function deriveMeta(card: ProactiveCard): { text: string; urgent?: boolean } | null {
  const body = card.body.toLowerCase();
  const priority = card.priority;

  if (body.includes("overdue") || priority === "critical") {
    return { text: "Overdue", urgent: true };
  }
  if (body.includes("due") || body.includes("follow-up")) {
    return { text: "Due", urgent: true };
  }
  if (priority === "high") {
    return { text: "High priority" };
  }
  return null;
}

const HEALTH_LABELS: Record<ProjectHealthSignal, string> = {
  on_track: "On Track",
  at_risk: "At Risk",
  blocked: "Blocked",
};

function HealthPill({ health }: { health: ProjectHealthSignal }) {
  return (
    <span className={`mc-health-pill mc-health-pill-${health}`}>
      {HEALTH_LABELS[health]}
    </span>
  );
}

function ProjectTaskCard({
  card,
  onOpen,
  onEscalateBlocker,
}: {
  card: ProactiveCard;
  onOpen: () => void;
  onEscalateBlocker?: (card: ProactiveCard) => void;
}) {
  const project = card.richContent?.projectTask;
  if (!project) return null;

  const providerType = project.provider === "jira" ? "jira" : "linear";
  const ctaLabel = card.cta?.label ?? "View project";
  const sprintStatus = cleanSegments(project.sprintStatus);

  return (
    <CardShell className="mc-project-task-card" noHover>
      <div className="mc-project-task-header flex w-full items-start gap-2 text-left">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-2 min-w-0">
              <IconBadge type={providerType} />
              <span
                className="text-[11px] font-medium uppercase tracking-[0.15em]"
                style={{ color: "var(--muted-foreground)" }}
              >
                {SOURCE_LABELS[providerType] ?? "PROJECT"}
              </span>
            </div>
            <HealthPill health={project.health} />
          </div>
          <h3 className="text-[14px] font-semibold leading-tight truncate">
            {project.projectName}
          </h3>
          {sprintStatus ? (
            <p
              className="text-[12px] leading-normal"
              style={{ color: "var(--muted-foreground)" }}
            >
              {sprintStatus}
            </p>
          ) : null}
          {project.topBlocker ? (
            <p className="text-[12px] leading-normal line-clamp-1">
              <span style={{ color: "var(--muted-foreground)" }}>Blocker: </span>
              {project.topBlocker.title}
            </p>
          ) : null}
        </div>
      </div>

      <div className="pt-2">
          {project.sprintDetail ? (
            <p
              className="text-[12px] leading-relaxed mb-2"
              style={{ color: "var(--muted-foreground)" }}
            >
              {project.sprintDetail}
            </p>
          ) : null}
          {project.topBlocker?.description ? (
            <p
              className="text-[12px] leading-relaxed mb-3"
              style={{ color: "var(--muted-foreground)" }}
            >
              {project.topBlocker.description}
            </p>
          ) : null}
          {project.topBlocker?.sourceMeeting ? (
            <p
              className="text-[11px] leading-normal mb-3"
              style={{ color: "var(--muted-foreground)" }}
            >
              From {project.topBlocker.sourceMeeting.title}
              {project.topBlocker.sourceMeeting.dateLabel
                ? ` · ${project.topBlocker.sourceMeeting.dateLabel}`
                : ""}
            </p>
          ) : null}
          <p
            className="text-[12px] mb-3"
            style={{ color: "var(--muted-foreground)" }}
          >
            {project.openTaskCount} open
            {project.overdueCount > 0
              ? ` · ${project.overdueCount} overdue`
              : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            {project.topBlocker && onEscalateBlocker ? (
              <ActionPill
                label="Escalate blocker"
                className="bg-accent/15 text-accent border-accent/30"
                onClick={(e) => {
                  e.stopPropagation();
                  onEscalateBlocker(card);
                }}
              />
            ) : null}
            <ActionPill
              label={ctaLabel}
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
            />
          </div>
        </div>
    </CardShell>
  );
}

function ProjectTaskCardsSection({
  cards,
  onCardOpen,
  onEscalateBlocker,
}: {
  cards: ProactiveCard[];
  onCardOpen: (card: ProactiveCard) => void;
  onEscalateBlocker?: (card: ProactiveCard) => void;
}) {
  return (
    <>
      {cards.map((card) => (
        <ProjectTaskCard
          key={card.id}
          card={card}
          onOpen={() => onCardOpen(card)}
          onEscalateBlocker={onEscalateBlocker}
        />
      ))}
    </>
  );
}

function deriveSubtitle(cards: ProactiveCard[]): string {
  const urgentCount = cards.filter(
    (c) =>
      c.priority === "critical" ||
      c.body.toLowerCase().includes("overdue") ||
      c.body.toLowerCase().includes("due")
  ).length;
  const highCount = cards.filter((c) => c.priority === "high").length;

  if (urgentCount > 0) {
    return `${urgentCount} ${urgentCount === 1 ? "task" : "tasks"} need${urgentCount === 1 ? "s" : ""} attention`;
  }
  if (highCount > 0) {
    return `${highCount} high priority ${highCount === 1 ? "task" : "tasks"}`;
  }
  return `${cards.length} active ${cards.length === 1 ? "task" : "tasks"}`;
}

function TasksStack({
  cards,
  onTaskOpen,
}: {
  cards: ProactiveCard[];
  onTaskOpen: (card: ProactiveCard) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const sourceType = cards[0] ? getSourceType(cards[0]) : "linear";
  const label = SOURCE_LABELS[sourceType] ?? "TASKS";
  const color = SOURCE_COLORS[sourceType] ?? "#217ce5";
  const subtitle = deriveSubtitle(cards);

  return (
    <CardShell span={3} className="mc-tasks-stack" noHover>
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <IconBadge type={sourceType} />
        <span
          className="text-[11px] font-medium uppercase tracking-[0.15em]"
          style={{ color: "var(--muted-foreground)" }}
        >
          {label}
        </span>
        <span
          className="mc-task-subtitle text-[11px] ml-auto"
          style={{ color: "var(--muted-foreground)" }}
        >
          {subtitle}
        </span>
      </div>

      {/* Rows */}
      <div className="flex flex-col">
        {cards.map((card, i) => {
          const isExpanded = expandedId === card.id;
          const meta = deriveMeta(card);

          return (
            <div
              key={card.id}
              className="mc-task-item"
              style={{
                borderTop:
                  i > 0
                    ? "1px solid color-mix(in srgb, var(--border) 40%, transparent)"
                    : "none",
              }}
            >
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : card.id)}
                className="mc-task-row flex items-center gap-3 text-left w-full py-2.5 px-0"
                style={{ "--task-accent": color } as React.CSSProperties}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="mc-task-title mc-task-title-default text-[13px] font-medium truncate flex-1 min-w-0">
                  {compactTitle(card.title)}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  {meta ? (
                    <span
                      className={`mc-task-meta ${meta.urgent ? "mc-task-meta-urgent" : ""}`}
                    >
                      {meta.text}
                    </span>
                  ) : null}
                  <ChevronIcon expanded={isExpanded} />
                </div>
              </button>

              {/* Expanded content */}
              {isExpanded ? (
                <div className="mc-task-expand pl-5 pr-0 pb-3 pt-1">
                  <p
                    className="text-[12px] leading-relaxed mb-3"
                    style={{ color: "var(--muted-foreground)" }}
                  >
                    {compactBody(card.body)}
                  </p>
                  <ActionPill
                    label={taskProviderActionLabel(card)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTaskOpen(card);
                    }}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </CardShell>
  );
}

function FollowUpCard({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: () => void;
}) {
  return (
    <CardShell onClick={onOpen}>
      <SourceHeader card={card} />

      <h3 className="text-[14px] font-semibold leading-tight mb-1.5">
        {compactTitle(card.title)}
      </h3>

      <p
        className="text-[12px] leading-normal mb-1.5 line-clamp-3"
        style={{ color: "var(--muted-foreground)" }}
      >
        {compactBody(card.body)}
      </p>

      <ActionPill
        label="Send Reminder"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      />
    </CardShell>
  );
}

function GenericCard({
  card,
  onOpen,
}: {
  card: ProactiveCard;
  onOpen: () => void;
}) {
  const label = card.cta?.label ?? "Open";

  return (
    <CardShell onClick={onOpen}>
      <SourceHeader card={card} />

      <h3 className="text-[14px] font-semibold leading-tight mb-1.5">
        {compactTitle(card.title)}
      </h3>

      <p
        className="text-[12px] leading-normal mb-1.5 line-clamp-3"
        style={{ color: "var(--muted-foreground)" }}
      >
        {compactBody(card.body)}
      </p>

      <ActionPill
        label={label}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      />
    </CardShell>
  );
}

// ─── Card router ───────────────────────────────────────────

function BentoCard({
  card,
  onCardOpen,
  isFeatured = false,
}: {
  card: ProactiveCard;
  onCardOpen: (
    card: ProactiveCard,
    target?: ProactiveCard["clickTarget"]
  ) => void;
  isFeatured?: boolean;
}) {
  const type = getSourceType(card);
  const onOpen = () => onCardOpen(card);
  // Only an explicit CTA (or prep-kind card) routes into meeting prep; cards
  // without one keep the default open-card behavior despite the fallback label.
  const onCtaClick = () => onCardOpen(card, card.cta ?? card.clickTarget);

  // Route by source type
  switch (type) {
    case "calendar":
    case "meeting":
      return (
        <CalendarCard
          card={card}
          onOpen={onOpen}
          onCtaClick={onCtaClick}
        />
      );
    case "slack":
      return <SlackCard card={card} onOpen={onOpen} />;
    case "memory":
      return isFeatured ? (
        <MeetingContextCard card={card} onOpen={onOpen} />
      ) : (
        <GenericCard card={card} onOpen={onOpen} />
      );
    case "chat":
      return <ChatContextCard card={card} onOpen={onOpen} />;
    case "mcp":
      return <FollowUpCard card={card} onOpen={onOpen} />;
    default:
      return <GenericCard card={card} onOpen={onOpen} />;
  }
}

// ─── Greeting header ───────────────────────────────────────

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
  const dateStr = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const parts: string[] = [];
  if (stats?.meetings) parts.push(`${stats.meetings} upcoming meetings`);
  if (stats?.tasks) parts.push(`${stats.tasks} tasks due today`);

  return (
    <div className="text-center mb-6">
      <h1
        className="text-2xl font-semibold mb-1.5"
        style={{ color: "var(--card-foreground)" }}
      >
        {greeting}, {firstName}.
      </h1>
      <p className="text-[12px]" style={{ color: "var(--muted-foreground)" }}>
        {dateStr}
        {parts.length > 0 ? ` \u00b7 ${parts.join(" \u00b7 ")}` : ""}
      </p>
    </div>
  );
}

// ─── Bento layout ──────────────────────────────────────────

const BENTO_MAX_COLS = 4;
const BENTO_DEFAULT_MAX_COLS = 3;
const BENTO_COLUMN_WIDTH = 214;
const BENTO_GAP = 8;
const BENTO_PADDING_X = 14;
const BENTO_SECTION_PADDING_X = 32;

type BentoSpan = 1 | 2;

function getBentoItemSpan(card: ProactiveCard): BentoSpan {
  const type = getSourceType(card);
  if (type === "calendar" || type === "meeting") return 2;
  return 1;
}

function getOrderedBentoSpans(
  displayCards: ProactiveCard[],
  projectTaskCards: ProactiveCard[]
): BentoSpan[] {
  return [
    ...displayCards.map(getBentoItemSpan),
    ...projectTaskCards.map(() => 1 as const),
  ];
}

function getForcedWrapWaste(spans: BentoSpan[], columns: number): number {
  let waste = 0;
  let rowWidth = 0;

  for (const span of spans) {
    if (rowWidth > 0 && rowWidth + span > columns) {
      waste += columns - rowWidth;
      rowWidth = span;
    } else {
      rowWidth += span;
    }

    if (rowWidth === columns) {
      rowWidth = 0;
    }
  }

  return waste;
}

function computeBentoColumnCount(
  displayCards: ProactiveCard[],
  projectTaskCards: ProactiveCard[],
  legacyTaskCards: ProactiveCard[]
): number {
  const spans = getOrderedBentoSpans(displayCards, projectTaskCards);
  const hasLegacyTasks =
    projectTaskCards.length === 0 && legacyTaskCards.length > 0;

  if (spans.length === 0) {
    return hasLegacyTasks ? BENTO_DEFAULT_MAX_COLS : 1;
  }

  const longCardCount = spans.filter((span) => span === 2).length;

  if (longCardCount === 0) {
    return Math.min(BENTO_DEFAULT_MAX_COLS, spans.length);
  }

  if (spans.length === 1) {
    return 2;
  }

  if (longCardCount === 1) {
    return BENTO_DEFAULT_MAX_COLS;
  }

  const candidates = [BENTO_DEFAULT_MAX_COLS, BENTO_MAX_COLS];
  return candidates.reduce((bestColumns, columns) => {
    const bestWaste = getForcedWrapWaste(spans, bestColumns);
    const nextWaste = getForcedWrapWaste(spans, columns);

    if (nextWaste < bestWaste) return columns;
    if (nextWaste > bestWaste) return bestColumns;
    return Math.min(bestColumns, columns);
  }, BENTO_DEFAULT_MAX_COLS);
}

function getBentoSectionMaxWidth(columns: number): number {
  return (
    columns * BENTO_COLUMN_WIDTH +
    Math.max(0, columns - 1) * BENTO_GAP +
    BENTO_PADDING_X * 2 +
    BENTO_SECTION_PADDING_X
  );
}

// ─── Main exports ──────────────────────────────────────────

interface ProactiveDeckProps {
  deck: ProactiveDeckResponse;
  onCardOpen: (
    card: ProactiveCard,
    target?: ProactiveCard["clickTarget"]
  ) => void;
  onEscalateBlocker?: (card: ProactiveCard) => void;
  onSuggestionClick?: (suggestion: string) => void;
  userName?: string;
  upcomingMeetings?: number;
  tasksDue?: number;
}

export function ProactiveDeck({
  deck,
  onCardOpen,
  onEscalateBlocker,
  onSuggestionClick,
  userName = "there",
  upcomingMeetings,
  tasksDue,
}: ProactiveDeckProps) {
  const allCards = [deck.featuredCard, ...deck.cards].filter(
    (card): card is ProactiveCard => Boolean(card)
  );

  // 1. Drop integration cards entirely
  const nonIntegration = allCards.filter(
    (card) => getSourceType(card) !== "integration"
  );

  // 2. Separate task cards (linear/jira) from everything else
  const projectTaskCards = deck.projectTaskCards ?? [];
  const legacyTaskCards = nonIntegration.filter((card) => {
    if (card.kind === "project_task") return false;
    const t = getSourceType(card);
    return t === "linear" || t === "jira";
  });
  const otherCards = nonIntegration.filter((card) => {
    if (card.kind === "project_task") return false;
    const t = getSourceType(card);
    return t !== "linear" && t !== "jira";
  });

  // 3. First remaining non-task card is featured (spans 2 cols)
  const displayCards = otherCards;
  const hasCards =
    displayCards.length > 0 ||
    projectTaskCards.length > 0 ||
    legacyTaskCards.length > 0;

  const stats =
    upcomingMeetings !== undefined || tasksDue !== undefined
      ? { meetings: upcomingMeetings, tasks: tasksDue }
      : undefined;

  const firstName = userName.split(" ")[0] ?? "there";
  const bentoCols = computeBentoColumnCount(
    displayCards,
    projectTaskCards,
    legacyTaskCards
  );
  const sectionMaxWidth = getBentoSectionMaxWidth(bentoCols);

  return (
    <section className="mx-auto w-full px-4" style={{ maxWidth: sectionMaxWidth }}>
      <GreetingHeader firstName={firstName} stats={stats} />

      {hasCards ? (
        <div
          className="mc-bento"
          style={
            {
              "--bento-cols": bentoCols,
              "--bento-column-width": `${BENTO_COLUMN_WIDTH}px`,
            } as React.CSSProperties
          }
        >
          {/* Featured card (first non-task) */}
          {displayCards.length > 0 && (
            <BentoCard
              key={displayCards[0].id}
              card={displayCards[0]}
              onCardOpen={onCardOpen}
              isFeatured
            />
          )}

          {/* Remaining non-task cards */}
          {displayCards.slice(1).map((card) => (
            <BentoCard key={card.id} card={card} onCardOpen={onCardOpen} />
          ))}

          {projectTaskCards.length > 0 && (
            <ProjectTaskCardsSection
              cards={projectTaskCards}
              onCardOpen={onCardOpen}
              onEscalateBlocker={onEscalateBlocker}
            />
          )}

          {projectTaskCards.length === 0 && legacyTaskCards.length > 0 && (
            <TasksStack cards={legacyTaskCards} onTaskOpen={onCardOpen} />
          )}
        </div>
      ) : (
        <BentoEmptyState onSuggestionClick={onSuggestionClick ?? (() => {})} />
      )}

      <MorningStyles />
    </section>
  );
}

function BentoEmptyState({
  onSuggestionClick,
}: {
  onSuggestionClick: (suggestion: string) => void;
}) {
  const suggestions = ["What's on my schedule?", "Show my recent meetings"];

  return (
    <div className="flex flex-col items-center justify-center py-12">
      <p
        className="text-sm text-center max-w-md"
        style={{ color: "var(--muted-foreground)" }}
      >
        No high-confidence updates from connected context yet.
      </p>
      <div className="flex flex-wrap gap-2 justify-center max-w-md mt-6">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestionClick(suggestion)}
            className="px-3 py-1.5 text-sm text-muted-foreground bg-muted rounded-md hover:bg-muted/80 hover:text-foreground transition-colors"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Scoped CSS ────────────────────────────────────────────

function MorningStyles() {
  return (
    <style>{`
      .mc-bento {
        display: grid !important;
        gap: 8px !important;
        padding: 14px !important;
        background-color: var(--muted) !important;
        border-radius: 24px !important;
        width: fit-content !important;
        max-width: 100% !important;
        margin-inline: auto !important;
        grid-template-columns: repeat(var(--bento-cols, 1), minmax(0, var(--bento-column-width, 214px))) !important;
      }
      @media (max-width: 640px) {
        .mc-bento {
          width: 100% !important;
          grid-template-columns: 1fr !important;
        }
      }
      .mc-card-shell {
        background-color: var(--card) !important;
        border-radius: 16px !important;
        padding: 14px !important;
        color: var(--card-foreground) !important;
        border: none !important;
        cursor: pointer !important;
        box-shadow: none !important;
        display: flex !important;
        flex-direction: column !important;
        transition: transform 0.15s ease, background-color 0.15s ease !important;
      }
      .mc-card-shell:hover {
        transform: translateY(-2px) !important;
        background-color: color-mix(in srgb, var(--card) 94%, var(--card-foreground)) !important;
      }
      .mc-card-shell-no-hover:hover {
        transform: none !important;
        background-color: var(--card) !important;
      }
      .mc-card-shell:focus-visible {
        outline: 2px solid var(--accent) !important;
        outline-offset: 2px !important;
      }
      .mc-action-pill {
        height: 30px !important;
        background-color: transparent !important;
        color: var(--accent) !important;
        border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent) !important;
        border-radius: 9999px !important;
        padding: 0 12px !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        cursor: pointer !important;
        transition: background-color 0.15s ease, border-color 0.15s ease !important;
        align-self: flex-start !important;
      }
      .mc-action-pill:hover {
        background-color: color-mix(in srgb, var(--accent) 10%, transparent) !important;
        border-color: var(--accent) !important;
      }
      .mc-action-pill-sm {
        height: 28px !important;
        background-color: transparent !important;
        color: var(--muted-foreground) !important;
        border: 1px solid color-mix(in srgb, var(--border) 60%, transparent) !important;
        border-radius: 9999px !important;
        padding: 0 12px !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        cursor: pointer !important;
        transition: background-color 0.15s ease !important;
      }
      .mc-action-pill-sm:hover {
        background-color: var(--muted) !important;
      }
      .mc-tasks-stack {
        grid-column: span var(--bento-cols, 3) !important;
      }
      @media (max-width: 640px) {
        .mc-tasks-stack {
          grid-column: span 1 !important;
        }
        .mc-card-shell[style*="grid-column"] {
          grid-column: span 1 !important;
        }
      }
      .mc-task-row {
        cursor: pointer !important;
        border-radius: 0 !important;
      }
      .mc-task-title-default {
        color: color-mix(in srgb, var(--card-foreground) 60%, var(--muted-foreground)) !important;
        transition: color 0.15s ease !important;
      }
      .mc-task-row:hover .mc-task-title-default {
        color: var(--card-foreground) !important;
      }
      .mc-task-row:focus-visible {
        outline: none !important;
        box-shadow: 0 0 0 2px var(--accent) !important;
      }
      .mc-task-subtitle {
        opacity: 0.75 !important;
        white-space: nowrap !important;
      }
      .mc-task-item {
        overflow: hidden !important;
      }
      .mc-task-meta {
        font-size: 11px !important;
        color: var(--muted-foreground) !important;
        opacity: 0.75 !important;
        white-space: nowrap !important;
      }
      .mc-task-meta-urgent {
        color: #ef4444 !important;
        opacity: 1 !important;
        font-weight: 500 !important;
      }
      .mc-health-pill {
        font-size: 10px !important;
        font-weight: 600 !important;
        letter-spacing: 0.04em !important;
        text-transform: uppercase !important;
        padding: 2px 8px !important;
        border-radius: 9999px !important;
        white-space: nowrap !important;
      }
      .mc-health-pill-on_track {
        color: #16a34a !important;
        background: color-mix(in srgb, #16a34a 12%, transparent) !important;
        border: 1px solid color-mix(in srgb, #16a34a 28%, transparent) !important;
      }
      .mc-health-pill-at_risk {
        color: #d97706 !important;
        background: color-mix(in srgb, #d97706 12%, transparent) !important;
        border: 1px solid color-mix(in srgb, #d97706 28%, transparent) !important;
      }
      .mc-health-pill-blocked {
        color: #ef4444 !important;
        background: color-mix(in srgb, #ef4444 12%, transparent) !important;
        border: 1px solid color-mix(in srgb, #ef4444 28%, transparent) !important;
      }
      .mc-project-task-header {
        cursor: pointer !important;
      }
      .mc-project-task-header:focus-visible {
        outline: none !important;
        box-shadow: 0 0 0 2px var(--accent) !important;
        border-radius: 8px !important;
      }
      .mc-task-expand {
        animation: mc-expand-in 0.2s ease-out !important;
      }
      @keyframes mc-expand-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .mc-chevron {
        color: var(--muted-foreground) !important;
        opacity: 0.5 !important;
        transition: transform 0.2s ease !important;
        flex-shrink: 0 !important;
      }
      .mc-chevron-expanded {
        transform: rotate(180deg) !important;
        opacity: 0.8 !important;
      }
      .mc-task-row:hover .mc-chevron {
        opacity: 0.8 !important;
      }
      .mc-badge {
        display: inline-flex !important;
        align-items: center !important;
        background-color: var(--muted) !important;
        color: var(--muted-foreground) !important;
        border-radius: 9999px !important;
        padding: 4px 12px !important;
        font-size: 12px !important;
        font-weight: 500 !important;
      }
    `}</style>
  );
}

// ─── Helpers ───────────────────────────────────────────────

function compactTitle(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function compactBody(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

// Drop empty / "null" / "undefined" segments from " · "-joined status strings
// (the gateway emits e.g. "null · 6 days left" when a cycle has no name).
function cleanSegments(value: string): string {
  return value
    .split("·")
    .map((segment) => segment.trim())
    .filter(
      (segment) =>
        segment.length > 0 &&
        segment.toLowerCase() !== "null" &&
        segment.toLowerCase() !== "undefined"
    )
    .join(" · ");
}

function extractBullets(body: string): string[] {
  const clean = compactBody(body);
  // Try to split on bullet chars, newlines, or numbered items
  const split = clean.split(/[\n\r]|\s+[\-\u2022\u2013]\s+|\s+\d+\.\s+/);
  return split
    .map((s) => s.trim())
    .filter((s) => s.length > 5 && s.length < 200);
}

// ─── DailyBriefingCard bridge ──────────────────────────────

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
