import { describe, expect, it } from "bun:test";
import type { CalendarEvent } from "@shared/types";
import {
  chooseDayTimeline,
  formatDuration,
  layoutDayTimeline,
} from "./day-timeline";

const at = (hour: number, minute = 0, day = 7) =>
  new Date(2026, 9, day, hour, minute, 0, 0);

function event(id: string, start: Date, end: Date, title = id): CalendarEvent {
  return {
    id,
    title,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    meetingUrl: null,
    attendees: [],
  };
}

describe("layoutDayTimeline", () => {
  it("opens the window an hour before now and spans twelve hours", () => {
    const layout = layoutDayTimeline([], at(9, 40));
    expect(layout.start.getTime()).toBe(at(8).getTime());
    expect(layout.end.getTime()).toBe(at(20).getTime());
    expect(layout.ticks).toHaveLength(13);
    expect(layout.ticks.filter((tick) => tick.labeled)).toHaveLength(7);
    expect(layout.nowLeft).toBeCloseTo((100 / 12) * (100 / 60), 5);
  });

  it("marks past, live, next and upcoming meetings", () => {
    const layout = layoutDayTimeline(
      [
        event("standup", at(8, 30), at(9)),
        event("design", at(9, 30), at(10)),
        event("launch", at(11), at(11, 30)),
        event("acme", at(14, 30), at(15, 15)),
      ],
      at(9, 40)
    );
    expect(layout.blocks.map((block) => block.state)).toEqual([
      "past",
      "live",
      "next",
      "upcoming",
    ]);
    expect(layout.live?.event.id).toBe("design");
    // Labels may run until the next meeting on the same lane.
    expect(layout.blocks[2].room).toBeCloseTo(
      layout.blocks[3].left - layout.blocks[2].left,
      5
    );
    expect(layout.blocks[3].room).toBeCloseTo(100 - layout.blocks[3].left, 5);
    expect(layout.next?.event.id).toBe("launch");
    expect(layout.remainingCount).toBe(3);
    // 20m left of design + 30m launch + 45m acme
    expect(layout.remainingBusyMinutes).toBe(95);
  });

  it("puts overlapping meetings on a second lane and merges their time", () => {
    const layout = layoutDayTimeline(
      [
        event("a", at(10), at(11)),
        event("b", at(10, 30), at(11, 30)),
        event("c", at(10, 45), at(11, 15)),
      ],
      at(9)
    );
    expect(layout.blocks.map((block) => block.lane)).toEqual([0, 1, 1]);
    expect(layout.laneCount).toBe(2);
    expect(layout.remainingBusyMinutes).toBe(90);
  });

  it("drops all-day holds and counts meetings after the window", () => {
    const layout = layoutDayTimeline(
      [
        event("holiday", at(0), at(23, 59)),
        event("tomorrow", at(10, 0, 8), at(11, 0, 8)),
        event("lunch", at(12), at(13)),
      ],
      at(9)
    );
    expect(layout.blocks.map((block) => block.event.id)).toEqual(["lunch"]);
    expect(layout.laterCount).toBe(1);
  });

  it("flags midnight when the window crosses into tomorrow", () => {
    const layout = layoutDayTimeline([], at(22, 15));
    const midnight = layout.ticks.find((tick) => tick.newDay);
    expect(midnight?.time.getHours()).toBe(0);
  });

  it("ignores events with invalid times", () => {
    const layout = layoutDayTimeline(
      [{ ...event("bad", at(10), at(11)), startTime: "not a date" }],
      at(9)
    );
    expect(layout.blocks).toHaveLength(0);
  });
});

describe("chooseDayTimeline", () => {
  const tomorrowStandup = event("standup", at(9, 30, 8), at(10, 0, 8));

  it("keeps today while meetings are left", () => {
    const { mode } = chooseDayTimeline(
      [event("late", at(19), at(19, 30)), tomorrowStandup],
      at(18)
    );
    expect(mode).toBe("today");
  });

  it("looks ahead to tomorrow once the evening is clear", () => {
    const { mode, layout } = chooseDayTimeline([tomorrowStandup], at(21, 30));
    expect(mode).toBe("tomorrow");
    expect(layout.start.getTime()).toBe(at(8, 0, 8).getTime());
    expect(layout.nowInWindow).toBe(false);
    expect(layout.next?.event.id).toBe("standup");
  });

  it("stays on today during the day even if nothing is left", () => {
    expect(chooseDayTimeline([tomorrowStandup], at(13)).mode).toBe("today");
  });
});

describe("formatDuration", () => {
  it("reads like a person wrote it", () => {
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(95)).toBe("1h 35m");
  });
});
