import { describe, expect, it } from "bun:test";
import {
  buildCreateScheduleRequest,
  buildFollowUpRunAt,
  buildTryNowPrompt,
  commandContextForRoutine,
  getFeaturedRoutines,
  getRoutineById,
  getRoutineBySlash,
  matchRoutineForMeetingAction,
  resolveScheduleCoverId,
  ROUTINES,
} from "./routines";

describe("routines catalog", () => {
  it("has unique ids and slash names", () => {
    const ids = ROUTINES.map((routine) => routine.id);
    const slashes = ROUTINES.map((routine) => routine.slash);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(slashes).size).toBe(slashes.length);
  });

  it("looks up by id and slash", () => {
    expect(getRoutineById("monday-team-brief")?.slash).toBe("monday-brief");
    expect(getRoutineBySlash("follow-up")?.id).toBe("follow-up-reminder");
  });

  it("builds a confirm-first create payload", () => {
    const routine = getRoutineById("monday-team-brief");
    expect(routine).toBeDefined();
    const request = buildCreateScheduleRequest(routine!, "America/New_York");
    expect(request.name).toBe("Monday team brief");
    expect(request.kind).toBe("RECURRING");
    expect(request.trustMode).toBe("confirm_preview");
    expect(request.delivery).toEqual({ inbox: true });
    expect(request.context).toEqual({ routineId: "monday-team-brief" });
    expect(request.scheduleSpec).toEqual({
      type: "cron",
      expression: "0 9 * * 1",
    });
  });

  it("builds a try-now prompt that leads with the deliverable", () => {
    const routine = getRoutineById("friday-wrap")!;
    const prompt = buildTryNowPrompt(routine);
    expect(prompt.startsWith(routine.prompt)).toBe(true);
    expect(prompt).toContain("Do not create a schedule or routine");
    expect(prompt).toContain("still write the full answer from available data");
    expect(prompt).not.toMatch(/^Run the "Friday wrap" routine once now using my recent meetings/);
  });

  it("scopes a try-now prompt to an open meeting", () => {
    const routine = getRoutineById("pre-meeting-brief")!;
    const prompt = buildTryNowPrompt(routine, {
      meetingTitle: "Design sync",
      meetingId: "mtg_1",
    });
    expect(prompt).toContain("Focus on this meeting: Design sync.");
    expect(prompt).toContain("Meeting ID: mtg_1.");
  });

  it("tags every routine with a job, scope, and moment", () => {
    for (const routine of ROUTINES) {
      expect(routine.job.length).toBeGreaterThan(0);
      expect(["meeting", "week"]).toContain(routine.scope);
      expect(["before", "after", "week"]).toContain(routine.moment);
    }
    expect(getFeaturedRoutines().map((routine) => routine.id)).toEqual([
      "pre-meeting-brief",
      "follow-up-reminder",
      "monday-team-brief",
    ]);
    expect(commandContextForRoutine(getRoutineById("monday-team-brief")!)).toEqual([
      "home",
    ]);
    expect(commandContextForRoutine(getRoutineById("follow-up-reminder")!)).toEqual([
      "both",
    ]);
  });

  it("schedules follow-up three days out at 10:00", () => {
    const now = new Date("2026-08-12T15:00:00");
    const runAt = new Date(buildFollowUpRunAt(now));
    expect(runAt.getDate()).toBe(15);
    expect(runAt.getHours()).toBe(10);
  });

  it("resolves cover ids from routine context", () => {
    expect(
      resolveScheduleCoverId({
        name: "Custom",
        iconUrl: null,
        context: { routineId: "monday-team-brief" },
      })
    ).toBe("monday-team-brief");
  });

  it("matches meeting follow-ups to the follow-up routine", () => {
    expect(
      matchRoutineForMeetingAction({
        kind: "CREATE_SCHEDULE",
        intent: "FOLLOW_UP",
        scheduleKind: "ONE_SHOT",
      })?.id
    ).toBe("follow-up-reminder");
  });
});
