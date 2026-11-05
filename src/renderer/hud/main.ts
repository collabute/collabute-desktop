/**
 * The Windows voice HUD page (hud.html). Draws the views main sends and
 * reports which action id is under the pointer, so main can make the window
 * catch clicks there and let every other click fall through to the app
 * beneath. A click is a press and release on the same target; main sees the
 * press and checks the release this page reports.
 */
import "./hud.css";
import {
  HudHoverGate,
  hudHitTest,
  type HudView,
} from "../../shared/windows-hud";
import { HudPainter } from "./hud-dom";

interface HudBridge {
  onView(listener: (view: HudView) => void): void;
  onLevel(listener: (level: number) => void): void;
  onPressed(listener: (id: string) => void): void;
  onPointer(listener: (point: { x: number; y: number } | null) => void): void;
  ready(): void;
  hover(id: string | null): void;
  action(id: string): void;
}

declare global {
  interface Window {
    collabuteHud?: HudBridge;
    /** Read by scripts/windows-hud-smoke.ts. */
    __collabuteHudStats?: { views: number; levels: number };
  }
}

const bridge = window.collabuteHud;
const root = document.getElementById("hud");

if (bridge && root) {
  const painter = new HudPainter(root);
  const stats = { views: 0, levels: 0 };
  window.__collabuteHudStats = stats;

  let hovered: string | null = null;
  let pressed: string | null = null;
  let pointer: { x: number; y: number } | null = null;
  // A button that appears under a resting pointer isn't hovered until the
  // pointer moves, so it can't take a click meant for the app beneath.
  const gate = new HudHoverGate();

  const targets = () =>
    Array.from(root.querySelectorAll<HTMLElement>("[data-action]")).map(
      (node) => ({
        id: node.dataset.action ?? "",
        rect: node.getBoundingClientRect(),
      })
    );

  const updateHover = () => {
    const hit = pointer ? hudHitTest(pointer, targets()) : null;
    const id = gate.hover(hit, hovered);
    if (id === hovered) return;
    hovered = id;
    painter.setHovered(id);
    bridge.hover(id);
  };

  document.addEventListener("mousemove", (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    gate.pointerMoved(pointer);
    updateHover();
  });
  document.addEventListener("mouseleave", () => {
    pointer = null;
    gate.pointerLeft();
    pressed = null;
    painter.setPressed(null);
    updateHover();
  });
  // On Windows the press never reaches the page (the window can't be
  // activated, so Windows drops the button-down); main sees it and says
  // which target it landed on. Main also decides whether a release is a
  // click, so the page just reports where the button came up.
  bridge.onPressed((id) => {
    pressed = id;
    painter.setPressed(id);
  });
  document.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY };
    updateHover();
    pressed = hovered;
    painter.setPressed(pressed);
  });
  document.addEventListener("mouseup", (event) => {
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY };
    updateHover();
    const id = hovered;
    pressed = null;
    painter.setPressed(null);
    if (id) bridge.action(id);
  });

  // Main sends the real pointer before each view; hit-test the new view
  // against that, not a position from before the window hid.
  bridge.onPointer((point) => {
    pointer = point;
    // Off the window: drop the hover main has already refused.
    if (point === null) updateHover();
  });
  bridge.onView((view) => {
    stats.views += 1;
    gate.viewChanged(pointer);
    painter.render(view);
    // Buttons moved or went away under a still pointer.
    requestAnimationFrame(updateHover);
  });
  bridge.onLevel((level) => {
    stats.levels += 1;
    painter.setLevel(level);
  });
  bridge.ready();
}
