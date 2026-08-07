import { afterEach, describe, expect, it, mock } from "bun:test";
import { MeetingEndSoftCancel } from "./meeting-end-soft-cancel";

describe("MeetingEndSoftCancel", () => {
  afterEach(() => {
    mock.restore();
  });

  it("confirms after the delay when not canceled", async () => {
    const softCancel = new MeetingEndSoftCancel(20);
    let confirmed = false;

    softCancel.start(() => {
      confirmed = true;
    });
    expect(softCancel.isPending()).toBe(true);

    await Bun.sleep(35);
    expect(confirmed).toBe(true);
    expect(softCancel.isPending()).toBe(false);
  });

  it("cancel prevents confirm", async () => {
    const softCancel = new MeetingEndSoftCancel(30);
    let confirmed = false;

    softCancel.start(() => {
      confirmed = true;
    });
    softCancel.cancel();
    expect(softCancel.isPending()).toBe(false);

    await Bun.sleep(45);
    expect(confirmed).toBe(false);
  });

  it("starting again replaces the previous callback", async () => {
    const softCancel = new MeetingEndSoftCancel(20);
    let first = false;
    let second = false;

    softCancel.start(() => {
      first = true;
    });
    softCancel.start(() => {
      second = true;
    });

    await Bun.sleep(35);
    expect(first).toBe(false);
    expect(second).toBe(true);
  });
});
