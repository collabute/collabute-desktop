import { t } from "@renderer/lib/i18n";
import type { CalendarEvent } from "@shared/types";

const HOUR_MS = 60 * 60 * 1000;
/** Longer events are treated as all-day holds and kept off the timeline. */
const ALL_DAY_THRESHOLD_MS = 20 * HOUR_MS;
const MAX_LANES = 2;

export type DayTimelineBlockState = "past" | "live" | "next" | "upcoming";

export interface DayTimelineBlock {
  event: CalendarEvent;
  start: Date;
  end: Date;
  /** Position and size as a percentage of the window width. */
  left: number;
  width: number;
  /** Free width to the right for a label, up to the next block in the lane. */
  room: number;
  lane: number;
  state: DayTimelineBlockState;
}

export interface DayTimelineTick {
  time: Date;
  left: number;
  /** Ticks every other hour carry a label. */
  labeled: boolean;
  /** First tick of a new calendar day. */
  newDay: boolean;
}

export interface DayTimelineLayout {
  start: Date;
  end: Date;
  now: Date;
  nowLeft: number;
  /** False when the window shows a later day. */
  nowInWindow: boolean;
  ticks: DayTimelineTick[];
  blocks: DayTimelineBlock[];
  laneCount: number;
  live: DayTimelineBlock | null;
  next: DayTimelineBlock | null;
  /** Meetings that haven't ended yet inside the window. */
  remainingCount: number;
  /** Minutes still to spend in meetings inside the window, overlaps merged. */
  remainingBusyMinutes: number;
  /** Events after the window ends. */
  laterCount: number;
}

interface LayoutOptions {
  hours?: number;
  /** Hours shown before the anchor. */
  leadHours?: number;
  /** Where the window starts from; defaults to now. */
  anchor?: Date;
}

function toDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function layoutDayTimeline(
  events: CalendarEvent[],
  now: Date,
  { hours = 12, leadHours = 1, anchor = now }: LayoutOptions = {}
): DayTimelineLayout {
  const start = new Date(anchor);
  start.setMinutes(0, 0, 0);
  start.setTime(start.getTime() - leadHours * HOUR_MS);
  const end = new Date(start.getTime() + hours * HOUR_MS);
  const span = end.getTime() - start.getTime();
  const pct = (time: number) =>
    Math.min(100, Math.max(0, ((time - start.getTime()) / span) * 100));

  const ticks: DayTimelineTick[] = [];
  for (let i = 0; i <= hours; i += 1) {
    const time = new Date(start.getTime() + i * HOUR_MS);
    ticks.push({
      time,
      left: pct(time.getTime()),
      labeled: time.getHours() % 2 === 0,
      newDay: i > 0 && time.getHours() === 0,
    });
  }

  const timed = events
    .map((event) => ({
      event,
      start: toDate(event.startTime),
      end: toDate(event.endTime),
    }))
    .filter(
      (item): item is { event: CalendarEvent; start: Date; end: Date } =>
        item.start !== null &&
        item.end !== null &&
        item.end.getTime() > item.start.getTime() &&
        item.end.getTime() - item.start.getTime() < ALL_DAY_THRESHOLD_MS
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const inWindow = timed.filter(
    (item) =>
      item.end.getTime() > start.getTime() &&
      item.start.getTime() < end.getTime()
  );
  const laterCount = timed.filter(
    (item) => item.start.getTime() >= end.getTime()
  ).length;

  const laneEnds: number[] = [];
  let nextAssigned = false;
  const blocks: DayTimelineBlock[] = inWindow.map((item) => {
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= item.start.getTime());
    if (lane === -1) {
      lane = laneEnds.length < MAX_LANES ? laneEnds.length : MAX_LANES - 1;
    }
    laneEnds[lane] = Math.max(laneEnds[lane] ?? 0, item.end.getTime());

    let state: DayTimelineBlockState;
    if (item.end.getTime() <= now.getTime()) {
      state = "past";
    } else if (item.start.getTime() <= now.getTime()) {
      state = "live";
    } else if (!nextAssigned) {
      state = "next";
      nextAssigned = true;
    } else {
      state = "upcoming";
    }

    const left = pct(item.start.getTime());
    return {
      ...item,
      left,
      width: Math.max(0.6, pct(item.end.getTime()) - left),
      room: 100 - left,
      lane,
      state,
    };
  });

  for (const block of blocks) {
    const following = blocks.find(
      (other) =>
        other !== block && other.lane === block.lane && other.left > block.left
    );
    if (following) block.room = following.left - block.left;
  }

  const remaining = blocks.filter((block) => block.state !== "past");
  let busy = 0;
  let cursor = now.getTime();
  for (const block of remaining) {
    const from = Math.max(cursor, block.start.getTime(), now.getTime());
    const to = Math.min(block.end.getTime(), end.getTime());
    if (to > from) {
      busy += to - from;
      cursor = to;
    }
  }

  return {
    start,
    end,
    now,
    nowLeft: pct(now.getTime()),
    nowInWindow:
      now.getTime() >= start.getTime() && now.getTime() <= end.getTime(),
    ticks,
    blocks,
    laneCount: Math.max(1, laneEnds.length),
    live: blocks.find((block) => block.state === "live") ?? null,
    next: blocks.find((block) => block.state === "next") ?? null,
    remainingCount: remaining.length,
    remainingBusyMinutes: Math.round(busy / 60000),
    laterCount,
  };
}

export type DayTimelineMode = "today" | "tomorrow";

/**
 * In the evening, once nothing is left today, look ahead to the first meeting
 * of the next day instead of showing an empty night.
 */
export function chooseDayTimeline(
  events: CalendarEvent[],
  now: Date
): { mode: DayTimelineMode; layout: DayTimelineLayout } {
  const today = layoutDayTimeline(events, now);
  const hour = now.getHours();
  const isEvening = hour >= 17 || hour < 5;
  if (!isEvening || today.remainingCount > 0) {
    return { mode: "today", layout: today };
  }

  const firstLater = events
    .map((event) => toDate(event.startTime))
    .filter(
      (start): start is Date =>
        start !== null && start.getTime() > now.getTime()
    )
    .sort((a, b) => a.getTime() - b.getTime())[0];
  if (!firstLater) return { mode: "today", layout: today };

  return {
    mode: "tomorrow",
    layout: layoutDayTimeline(events, now, { anchor: firstLater }),
  };
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return t("{count}m", { count: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0
    ? t("{count}h", { count: h })
    : t("{hours}h {minutes}m", { hours: h, minutes: m });
}
