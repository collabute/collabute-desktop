/**
 * The Windows voice HUD page (hud.html). Draws the views main sends and
 * reports which action id is under the pointer, so main can make the window
 * catch clicks there and let every other click fall through to the app
 * beneath. A click is a press and release on the same target.
 */
import "./hud.css";
import { hudHitTest, type HudView } from "../../shared/windows-hud";
import { HudPainter } from "./hud-dom";

interface HudBridge {
  onView(listener: (view: HudView) => void): void;
  onLevel(listener: (level: number) => void): void;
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

  const targets = () =>
    Array.from(root.querySelectorAll<HTMLElement>("[data-action]")).map(
      (node) => ({
        id: node.dataset.action ?? "",
        rect: node.getBoundingClientRect(),
      })
    );

  // HUD-DIAG
  const diag = (what: string, event?: MouseEvent) =>
    console.warn(
      `[hud-diag] ${Date.now()} page ${what}${event ? ` at ${event.clientX},${event.clientY} button ${event.button} buttons ${event.buttons}` : ""} hovered=${String(hovered)} pressed=${String(pressed)}`
    );
  for (const type of ["mouseenter", "pointerdown", "pointerup", "click"] as const) {
    document.addEventListener(type, (event) => diag(type, event as MouseEvent), true);
  }
  window.addEventListener("blur", () => diag("window blur"));
  window.addEventListener("focus", () => diag("window focus"));

  const updateHover = () => {
    const id = pointer ? hudHitTest(pointer, targets()) : null;
    if (id === hovered) return;
    diag(`hover -> ${String(id)} from pointer ${JSON.stringify(pointer)}`); // HUD-DIAG
    hovered = id;
    painter.setHovered(id);
    bridge.hover(id);
  };

  document.addEventListener("mousemove", (event) => {
    diag("mousemove", event); // HUD-DIAG
    pointer = { x: event.clientX, y: event.clientY };
    updateHover();
  });
  document.addEventListener("mouseleave", (event) => {
    diag("mouseleave", event); // HUD-DIAG
    pointer = null;
    pressed = null;
    painter.setPressed(null);
    updateHover();
  });
  document.addEventListener("mousedown", (event) => {
    diag("mousedown", event); // HUD-DIAG
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY };
    updateHover();
    pressed = hovered;
    painter.setPressed(pressed);
  });
  document.addEventListener("mouseup", (event) => {
    diag("mouseup", event); // HUD-DIAG
    if (event.button !== 0) return;
    pointer = { x: event.clientX, y: event.clientY };
    updateHover();
    const id = hovered && hovered === pressed ? hovered : null;
    pressed = null;
    painter.setPressed(null);
    diag(`mouseup resolves action ${String(id)}`); // HUD-DIAG
    if (id) bridge.action(id);
  });

  bridge.onView((view) => {
    stats.views += 1;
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
