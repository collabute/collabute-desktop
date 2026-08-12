import {
  BEHAVIORAL_EVENTS,
  CONTEXT_EVENTS,
  type AnalyticsEventName,
} from "./events";
import { trackEvent } from "./tracker";

const STORAGE_VERSION = 1;
const STORAGE_PREFIX = "collabute:analytics-heuristics";
const RETENTION_DAYS = 120;
const DAY_MS = 24 * 60 * 60 * 1000;

type HeuristicActionKind =
  | "search"
  | "shortcut"
  | "pointer"
  | "meeting"
  | "ticket"
  | "context";

type ContextTarget = "home" | "meeting" | "task";

type FeatureKey =
  | "search"
  | "recording"
  | "settings"
  | "meeting"
  | "ticket"
  | "inbox"
  | "support"
  | "schedule";

export interface AnalyticsHeuristicAction {
  kind: HeuristicActionKind;
  feature?: FeatureKey;
  contextTarget?: ContextTarget;
  timestamp: string;
}

export interface AnalyticsFeatureUsage {
  uses: string[];
  firstUsedAt: string;
  lastUsedAt: string;
  emitted: Partial<
    Record<"discovered" | "repeated" | "mastered" | "abandoned" | "rediscovered", true>
  >;
}

export interface AnalyticsHeuristicState {
  version: number;
  userId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  sessionStarts: string[];
  activeDates: string[];
  actions: AnalyticsHeuristicAction[];
  features: Partial<Record<FeatureKey, AnalyticsFeatureUsage>>;
  emittedKeys: string[];
  patternStates: Partial<Record<string, boolean>>;
  streakLength: number;
  lastStreakDate: string | null;
}

export type AnalyticsHeuristicSignal =
  | { type: "session"; timestamp?: number }
  | {
      type: "action";
      kind: HeuristicActionKind;
      feature?: FeatureKey;
      contextTarget?: ContextTarget;
      timestamp?: number;
    };

export interface AnalyticsHeuristicResult {
  nextState: AnalyticsHeuristicState;
  events: Array<{ name: AnalyticsEventName; properties?: Record<string, unknown> }>;
}

let activeIdentity:
  | {
      userId: string;
      organizationId?: string;
    }
  | null = null;

export function createEmptyHeuristicState(
  userId: string,
  timestamp = Date.now(),
): AnalyticsHeuristicState {
  const iso = new Date(timestamp).toISOString();
  return {
    version: STORAGE_VERSION,
    userId,
    firstSeenAt: iso,
    lastSeenAt: iso,
    sessionStarts: [],
    activeDates: [],
    actions: [],
    features: {},
    emittedKeys: [],
    patternStates: {},
    streakLength: 0,
    lastStreakDate: null,
  };
}

export function setAnalyticsHeuristicIdentity(identity: {
  userId?: string | null;
  organizationId?: string | null;
}): void {
  if (!identity.userId) {
    activeIdentity = null;
    return;
  }

  activeIdentity = {
    userId: identity.userId,
    organizationId: identity.organizationId ?? undefined,
  };
}

export function recordAnalyticsHeuristicSignal(
  signal: AnalyticsHeuristicSignal,
): void {
  if (typeof window === "undefined" || !activeIdentity?.userId) {
    return;
  }

  const current = loadHeuristicState(activeIdentity.userId);
  const { nextState, events } = applyHeuristicSignal(
    current,
    signal,
    signal.timestamp ?? Date.now(),
  );

  saveHeuristicState(nextState);

  for (const event of events) {
    trackEvent(event.name, {
      userId: activeIdentity.userId,
      organizationId: activeIdentity.organizationId,
      ...event.properties,
    });
  }
}

export function applyHeuristicSignal(
  state: AnalyticsHeuristicState,
  signal: AnalyticsHeuristicSignal,
  timestamp = Date.now(),
): AnalyticsHeuristicResult {
  const nowIso = new Date(timestamp).toISOString();
  const nextState: AnalyticsHeuristicState = {
    ...state,
    version: STORAGE_VERSION,
    lastSeenAt: nowIso,
    sessionStarts: [...state.sessionStarts],
    activeDates: [...state.activeDates],
    actions: state.actions.map((action) => ({ ...action })),
    features: cloneFeatures(state.features),
    emittedKeys: [...state.emittedKeys],
    patternStates: { ...state.patternStates },
  };
  const events: Array<{ name: AnalyticsEventName; properties?: Record<string, unknown> }> = [];

  pruneState(nextState, timestamp);

  if (signal.type === "session") {
    nextState.sessionStarts.push(nowIso);
  } else {
    nextState.actions.push({
      kind: signal.kind,
      feature: signal.feature,
      contextTarget: signal.contextTarget,
      timestamp: nowIso,
    });
  }

  const currentDate = toDayKey(timestamp);
  const wasActiveToday = nextState.activeDates.includes(currentDate);
  if (!wasActiveToday) {
    const previousStreakLength = nextState.streakLength;
    const previousStreakDate = nextState.lastStreakDate;

    nextState.activeDates.push(currentDate);
    nextState.activeDates.sort();

    const dayGap = previousStreakDate
      ? dayDiff(previousStreakDate, currentDate)
      : null;

    if (previousStreakDate && dayGap !== null && dayGap > 1 && previousStreakLength >= 2) {
      emitOnce(nextState, events, `streak:broken:${previousStreakDate}`, {
        name: BEHAVIORAL_EVENTS.STREAK_BROKEN,
        properties: { previousStreakLength },
      });
    }

    if (previousStreakDate && dayGap === 1) {
      nextState.streakLength = previousStreakLength + 1;
      nextState.lastStreakDate = currentDate;
      if (previousStreakLength < 2 && nextState.streakLength >= 2) {
        emitOnce(nextState, events, `streak:started:${currentDate}`, {
          name: BEHAVIORAL_EVENTS.STREAK_STARTED,
          properties: { streakLength: nextState.streakLength },
        });
      } else if (nextState.streakLength > 2) {
        emitOnce(nextState, events, `streak:continued:${currentDate}`, {
          name: BEHAVIORAL_EVENTS.STREAK_CONTINUED,
          properties: { streakLength: nextState.streakLength },
        });
      }
    } else {
      nextState.streakLength = 1;
      nextState.lastStreakDate = currentDate;
    }
  }

  if (signal.type === "action" && signal.feature) {
    updateFeatureUsage(nextState, events, signal.feature, timestamp);
  }

  if (
    signal.type === "action" &&
    signal.kind === "context" &&
    signal.contextTarget
  ) {
    const contextEvent =
      signal.contextTarget === "meeting"
        ? CONTEXT_EVENTS.SWITCHED_TO_MEETING
        : signal.contextTarget === "task"
          ? CONTEXT_EVENTS.SWITCHED_TO_TICKET
          : undefined;
    if (contextEvent) {
      events.push({
        name: contextEvent,
        properties: {
          target: signal.contextTarget,
        },
      });
    }
  }

  evaluateMilestones(nextState, events, timestamp);
  evaluatePatterns(nextState, events, timestamp);

  return { nextState, events };
}

function loadHeuristicState(userId: string): AnalyticsHeuristicState {
  if (typeof window === "undefined") {
    return createEmptyHeuristicState(userId);
  }

  const raw = window.localStorage.getItem(getStorageKey(userId));
  if (!raw) {
    return createEmptyHeuristicState(userId);
  }

  try {
    const parsed = JSON.parse(raw) as AnalyticsHeuristicState;
    if (parsed.version !== STORAGE_VERSION || parsed.userId !== userId) {
      return createEmptyHeuristicState(userId);
    }
    return parsed;
  } catch {
    return createEmptyHeuristicState(userId);
  }
}

function saveHeuristicState(state: AnalyticsHeuristicState): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(getStorageKey(state.userId), JSON.stringify(state));
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}:v${STORAGE_VERSION}:${userId}`;
}

function cloneFeatures(
  features: AnalyticsHeuristicState["features"],
): AnalyticsHeuristicState["features"] {
  return Object.fromEntries(
    Object.entries(features).map(([key, value]) => [
      key,
      value
        ? {
            uses: [...value.uses],
            firstUsedAt: value.firstUsedAt,
            lastUsedAt: value.lastUsedAt,
            emitted: { ...value.emitted },
          }
        : value,
    ]),
  );
}

function pruneState(state: AnalyticsHeuristicState, timestamp: number): void {
  const cutoff = timestamp - RETENTION_DAYS * DAY_MS;
  state.sessionStarts = state.sessionStarts.filter(
    (value) => new Date(value).getTime() >= cutoff,
  );
  state.actions = state.actions.filter(
    (value) => new Date(value.timestamp).getTime() >= cutoff,
  );
  state.activeDates = state.activeDates.filter(
    (value) => new Date(`${value}T00:00:00.000Z`).getTime() >= cutoff,
  );

  for (const feature of Object.values(state.features)) {
    if (!feature) continue;
    feature.uses = feature.uses.filter(
      (value) => new Date(value).getTime() >= cutoff,
    );
  }
}

function updateFeatureUsage(
  state: AnalyticsHeuristicState,
  events: AnalyticsHeuristicResult["events"],
  feature: FeatureKey,
  timestamp: number,
): void {
  const iso = new Date(timestamp).toISOString();
  const usage =
    state.features[feature] ??
    ({
      uses: [],
      firstUsedAt: iso,
      lastUsedAt: iso,
      emitted: {},
    } satisfies AnalyticsFeatureUsage);

  if (usage.uses.length === 0 && !usage.emitted.discovered) {
    usage.emitted.discovered = true;
    events.push({
      name: BEHAVIORAL_EVENTS.FEATURE_DISCOVERED_FIRST,
      properties: { feature },
    });
  }

  const previousLastUsedAt = usage.lastUsedAt;
  const previousUses = usage.uses.length;
  usage.uses.push(iso);
  usage.lastUsedAt = iso;
  state.features[feature] = usage;

  const repeatedCount = countRecentDates(usage.uses, timestamp, 14);
  if (repeatedCount >= 5 && !usage.emitted.repeated) {
    usage.emitted.repeated = true;
    events.push({
      name: BEHAVIORAL_EVENTS.FEATURE_USED_REPEATEDLY,
      properties: { feature, usageCount: repeatedCount },
    });
  }

  const masteredCount = countRecentDates(usage.uses, timestamp, 30);
  if (masteredCount >= 20 && !usage.emitted.mastered) {
    usage.emitted.mastered = true;
    events.push({
      name: BEHAVIORAL_EVENTS.FEATURE_MASTERED,
      properties: { feature, usageCount: masteredCount },
    });
  }

  if (
    previousUses >= 3 &&
    previousLastUsedAt &&
    timestamp - new Date(previousLastUsedAt).getTime() >= 21 * DAY_MS &&
    !usage.emitted.abandoned
  ) {
    usage.emitted.abandoned = true;
    usage.emitted.rediscovered = true;
    events.push({
      name: BEHAVIORAL_EVENTS.FEATURE_ABANDONED,
      properties: { feature },
    });
    events.push({
      name: BEHAVIORAL_EVENTS.FEATURE_REDISCOVERED,
      properties: { feature },
    });
  }
}

function evaluateMilestones(
  state: AnalyticsHeuristicState,
  events: AnalyticsHeuristicResult["events"],
  timestamp: number,
): void {
  const meetingCount = state.actions.filter((action) => action.kind === "meeting").length;
  const ticketCount = state.actions.filter((action) => action.kind === "ticket").length;
  const activeDays = state.activeDates.length;

  emitMilestone(state, events, "meeting:first", meetingCount >= 1, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_FIRST_MEETING,
  });
  emitMilestone(state, events, "meeting:10", meetingCount >= 10, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_10_MEETINGS,
  });
  emitMilestone(state, events, "meeting:100", meetingCount >= 100, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_100_MEETINGS,
  });

  emitMilestone(state, events, "ticket:first", ticketCount >= 1, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_FIRST_TICKET,
  });
  emitMilestone(state, events, "ticket:10", ticketCount >= 10, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_10_TICKETS,
  });
  emitMilestone(state, events, "ticket:100", ticketCount >= 100, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_100_TICKETS,
  });

  emitMilestone(state, events, "active:7", activeDays >= 7, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_7_DAYS_ACTIVE,
  });
  emitMilestone(state, events, "active:30", activeDays >= 30, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_30_DAYS_ACTIVE,
  });
  emitMilestone(state, events, "active:90", activeDays >= 90, {
    name: BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_90_DAYS_ACTIVE,
  });

  const lastActionAt = state.actions[state.actions.length - 1]?.timestamp;
  if (lastActionAt) {
    const previousActionAt = state.actions[state.actions.length - 2]?.timestamp;
    if (
      previousActionAt &&
      timestamp - new Date(previousActionAt).getTime() >= 21 * DAY_MS
    ) {
      emitOnce(state, events, `engagement:return:${toDayKey(timestamp)}`, {
        name: BEHAVIORAL_EVENTS.ENGAGEMENT_RETURNING_AFTER_ABSENCE,
        properties: { daysAbsent: Math.floor((timestamp - new Date(previousActionAt).getTime()) / DAY_MS) },
      });
      emitOnce(state, events, `engagement:reactivated:${toDayKey(timestamp)}`, {
        name: BEHAVIORAL_EVENTS.ENGAGEMENT_REACTIVATED,
      });
    }
  }
}

function evaluatePatterns(
  state: AnalyticsHeuristicState,
  events: AnalyticsHeuristicResult["events"],
  timestamp: number,
): void {
  const actions30 = countActions(state, timestamp, 30);
  const activeDays30 = countRecentDayKeys(state.activeDates, timestamp, 30);
  const searches7 = countActions(state, timestamp, 7, "search");
  const meetings7 = countActions(state, timestamp, 7, "meeting");
  const shortcuts14 = countActions(state, timestamp, 14, "shortcut");
  const pointers14 = countActions(state, timestamp, 14, "pointer");
  const sessions30 = countRecentDates(state.sessionStarts, timestamp, 30);
  const morningSessions = countSessionsByBucket(state.sessionStarts, timestamp, 30, "morning");
  const eveningSessions = countSessionsByBucket(state.sessionStarts, timestamp, 30, "evening");
  const weekendSessions = countSessionsByBucket(state.sessionStarts, timestamp, 30, "weekend");
  const firstSeenGapDays = Math.floor(
    (timestamp - new Date(state.firstSeenAt).getTime()) / DAY_MS,
  );
  const shortcutShare = shortcuts14 + pointers14 > 0 ? shortcuts14 / (shortcuts14 + pointers14) : 0;

  transitionPattern(
    state,
    events,
    "power-user",
    activeDays30 >= 15 || actions30 >= 75,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_POWER_USER,
  );
  transitionPattern(
    state,
    events,
    "casual-user",
    firstSeenGapDays >= 14 && activeDays30 >= 1 && activeDays30 <= 5 && actions30 < 15,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_CASUAL_USER,
  );
  transitionPattern(
    state,
    events,
    "frequent-searcher",
    searches7 >= 10,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_FREQUENT_SEARCHER,
  );
  transitionPattern(
    state,
    events,
    "meeting-heavy",
    meetings7 >= 8,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_MEETING_HEAVY,
  );
  transitionPattern(
    state,
    events,
    "keyboard-shortcut-user",
    shortcuts14 >= 12 && shortcuts14 > pointers14,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_KEYBOARD_SHORTCUT_USER,
  );
  transitionPattern(
    state,
    events,
    "mouse-user",
    pointers14 >= 20 && shortcutShare < 0.25,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_MOUSE_USER,
  );
  transitionPattern(
    state,
    events,
    "morning-user",
    sessions30 >= 8 && morningSessions / sessions30 > 0.6,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_MORNING_USER,
  );
  transitionPattern(
    state,
    events,
    "evening-user",
    sessions30 >= 8 && eveningSessions / sessions30 > 0.6,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_EVENING_USER,
  );
  transitionPattern(
    state,
    events,
    "weekend-user",
    sessions30 >= 8 && weekendSessions / sessions30 > 0.25,
    BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_WEEKEND_USER,
  );

  const last7 = countActions(state, timestamp, 7);
  const previous7 = countActionsBetween(state, timestamp - 14 * DAY_MS, timestamp - 7 * DAY_MS);
  transitionPattern(
    state,
    events,
    "engagement-high",
    actions30 >= 75,
    BEHAVIORAL_EVENTS.ENGAGEMENT_HIGH_ACTIVITY,
  );
  transitionPattern(
    state,
    events,
    "engagement-low",
    firstSeenGapDays >= 14 && actions30 < 15,
    BEHAVIORAL_EVENTS.ENGAGEMENT_LOW_ACTIVITY,
  );
  transitionPattern(
    state,
    events,
    "engagement-increased",
    previous7 >= 4 && last7 >= Math.ceil(previous7 * 1.25),
    BEHAVIORAL_EVENTS.ENGAGEMENT_INCREASED,
  );
  transitionPattern(
    state,
    events,
    "engagement-decreased",
    previous7 >= 6 && last7 <= Math.floor(previous7 * 0.75),
    BEHAVIORAL_EVENTS.ENGAGEMENT_DECREASED,
  );
  transitionPattern(
    state,
    events,
    "engagement-churn",
    previous7 >= 6 && last7 <= 1,
    BEHAVIORAL_EVENTS.ENGAGEMENT_CHURNING_SIGNALS_DETECTED,
  );
}

function emitMilestone(
  state: AnalyticsHeuristicState,
  events: AnalyticsHeuristicResult["events"],
  key: string,
  condition: boolean,
  event: { name: AnalyticsEventName; properties?: Record<string, unknown> },
): void {
  if (!condition) return;
  emitOnce(state, events, `milestone:${key}`, event);
}

function transitionPattern(
  state: AnalyticsHeuristicState,
  events: AnalyticsHeuristicResult["events"],
  key: string,
  active: boolean,
  eventName: AnalyticsEventName,
): void {
  const previous = state.patternStates[key] ?? false;
  state.patternStates[key] = active;
  if (active && !previous) {
    events.push({ name: eventName });
  }
}

function emitOnce(
  state: AnalyticsHeuristicState,
  events: AnalyticsHeuristicResult["events"],
  key: string,
  event: { name: AnalyticsEventName; properties?: Record<string, unknown> },
): void {
  if (state.emittedKeys.includes(key)) {
    return;
  }
  state.emittedKeys.push(key);
  events.push(event);
}

function countActions(
  state: AnalyticsHeuristicState,
  timestamp: number,
  days: number,
  kind?: HeuristicActionKind,
): number {
  const cutoff = timestamp - days * DAY_MS;
  return state.actions.filter((action) => {
    if (new Date(action.timestamp).getTime() < cutoff) return false;
    return kind ? action.kind === kind : true;
  }).length;
}

function countActionsBetween(
  state: AnalyticsHeuristicState,
  start: number,
  end: number,
): number {
  return state.actions.filter((action) => {
    const value = new Date(action.timestamp).getTime();
    return value >= start && value < end;
  }).length;
}

function countRecentDates(values: string[], timestamp: number, days: number): number {
  const cutoff = timestamp - days * DAY_MS;
  return values.filter((value) => new Date(value).getTime() >= cutoff).length;
}

function countRecentDayKeys(values: string[], timestamp: number, days: number): number {
  const cutoff = timestamp - days * DAY_MS;
  return values.filter(
    (value) => new Date(`${value}T00:00:00.000Z`).getTime() >= cutoff,
  ).length;
}

function countSessionsByBucket(
  values: string[],
  timestamp: number,
  days: number,
  bucket: "morning" | "evening" | "weekend",
): number {
  const cutoff = timestamp - days * DAY_MS;
  return values.filter((value) => {
    const date = new Date(value);
    if (date.getTime() < cutoff) return false;
    const day = date.getDay();
    const hour = date.getHours();
    if (bucket === "weekend") {
      return day === 0 || day === 6;
    }
    if (bucket === "morning") {
      return hour >= 5 && hour < 12;
    }
    return hour >= 17 || hour < 5;
  }).length;
}

function toDayKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function dayDiff(previousDayKey: string, currentDayKey: string): number {
  const previous = new Date(`${previousDayKey}T00:00:00.000Z`).getTime();
  const current = new Date(`${currentDayKey}T00:00:00.000Z`).getTime();
  return Math.round((current - previous) / DAY_MS);
}
