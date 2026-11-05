import { describe, expect, test } from "bun:test";
import {
  HIDDEN_HUD_VIEW,
  HUD_CARD_WIDTH,
  HUD_SIDE_MARGIN,
  HUD_WINDOW_WIDTH,
  HudHoverGate,
  hudActionIds,
  hudHitTest,
  parseHudActionId,
  type HudView,
} from "./windows-hud";

describe("hudHitTest", () => {
  const row = { id: "open:a", rect: { x: 20, y: 40, width: 380, height: 36 } };
  const approve = {
    id: "approve:a",
    rect: { x: 330, y: 47, width: 60, height: 22 },
  };

  test("the smallest target under the point wins: a button inside its row", () => {
    expect(hudHitTest({ x: 350, y: 55 }, [row, approve])).toBe("approve:a");
    expect(hudHitTest({ x: 350, y: 55 }, [approve, row])).toBe("approve:a");
    expect(hudHitTest({ x: 60, y: 55 }, [row, approve])).toBe("open:a");
  });

  test("allows a few pixels of slack, and no more", () => {
    expect(hudHitTest({ x: 17, y: 40 }, [row])).toBe("open:a");
    expect(hudHitTest({ x: 16, y: 40 }, [row])).toBeNull();
    expect(hudHitTest({ x: 16, y: 40 }, [row], 0)).toBeNull();
  });

  test("nothing under the point, or empty rects, is null", () => {
    expect(hudHitTest({ x: 5, y: 5 }, [row, approve])).toBeNull();
    expect(
      hudHitTest({ x: 0, y: 0 }, [
        { id: "x", rect: { x: 0, y: 0, width: 0, height: 10 } },
      ])
    ).toBeNull();
    expect(hudHitTest({ x: 0, y: 0 }, [])).toBeNull();
  });
});

describe("hudActionIds", () => {
  test("a hidden view offers nothing", () => {
    expect(hudActionIds(HIDDEN_HUD_VIEW).size).toBe(0);
    const stale: HudView = {
      ...HIDDEN_HUD_VIEW,
      answer: { buttons: [{ id: "x", label: "X", primary: true }] },
    };
    expect(hudActionIds(stale).size).toBe(0);
  });
});

describe("parseHudActionId", () => {
  test("accepts short non-empty strings only", () => {
    expect(parseHudActionId("stop")).toBe("stop");
    expect(parseHudActionId("")).toBeNull();
    expect(parseHudActionId("x".repeat(201))).toBeNull();
    expect(parseHudActionId(7)).toBeNull();
    expect(parseHudActionId(null)).toBeNull();
    expect(parseHudActionId({ id: "stop" })).toBeNull();
  });
});

test("the window is the card plus its shadow margins", () => {
  expect(HUD_WINDOW_WIDTH).toBe(HUD_CARD_WIDTH + 2 * HUD_SIDE_MARGIN);
});

describe("HudHoverGate", () => {
  test("a button that appears under a resting pointer isn't hovered", () => {
    const gate = new HudHoverGate();
    gate.viewChanged({ x: 100, y: 40 });
    expect(gate.hover("confirm", null)).toBeNull();
    // Windows' own move as the window appears, a pixel off: still resting.
    gate.pointerMoved({ x: 101, y: 40 });
    expect(gate.hover("confirm", null)).toBeNull();
    // A real move: now it's a target.
    gate.pointerMoved({ x: 106, y: 40 });
    expect(gate.hover("confirm", null)).toBe("confirm");
  });

  test("a button already hovered stays hovered across a view change", () => {
    const gate = new HudHoverGate();
    gate.viewChanged({ x: 100, y: 40 });
    expect(gate.hover("stop", "stop")).toBe("stop");
    // A different button in its place is new: not until the pointer moves.
    expect(gate.hover("confirm", "stop")).toBeNull();
  });

  test("off the window, or after leaving, the next move decides", () => {
    const gate = new HudHoverGate();
    gate.viewChanged(null);
    expect(gate.hover("confirm", null)).toBe("confirm");
    gate.viewChanged({ x: 10, y: 10 });
    gate.pointerLeft();
    expect(gate.hover("confirm", null)).toBe("confirm");
  });
});
