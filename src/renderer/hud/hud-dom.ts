/**
 * Draws a HudView (src/shared/windows-hud.ts) into the HUD page: the content
 * of native/CollabuteNotch's NotchView, as a floating card instead of a
 * notch. Text only ever goes in through textContent; icons are fixed SVG.
 */
import {
  HUD_CAPSULE_HEIGHT,
  HUD_MAX_CARD_HEIGHT,
  type HudButton,
  type HudIcon,
  type HudJobRow,
  type HudView,
} from "../../shared/windows-hud";
import { truncateHead } from "./truncate";

const SVG_NS = "http://www.w3.org/2000/svg";

type SvgPart =
  | { tag: "path"; d: string; fill?: boolean; stroke?: number }
  | {
      tag: "circle";
      cx: number;
      cy: number;
      r: number;
      fill?: boolean;
      stroke?: number;
    }
  | { tag: "rect"; x: number; y: number; w: number; h: number; rx: number };

function svg(
  viewBox: string,
  parts: SvgPart[],
  className: string
): SVGSVGElement {
  const root = document.createElementNS(SVG_NS, "svg");
  root.setAttribute("viewBox", viewBox);
  root.setAttribute("aria-hidden", "true");
  root.setAttribute("class", className);
  for (const part of parts) {
    const node = document.createElementNS(SVG_NS, part.tag);
    if (part.tag === "path") node.setAttribute("d", part.d);
    if (part.tag === "circle") {
      node.setAttribute("cx", String(part.cx));
      node.setAttribute("cy", String(part.cy));
      node.setAttribute("r", String(part.r));
    }
    if (part.tag === "rect") {
      node.setAttribute("x", String(part.x));
      node.setAttribute("y", String(part.y));
      node.setAttribute("width", String(part.w));
      node.setAttribute("height", String(part.h));
      node.setAttribute("rx", String(part.rx));
      node.setAttribute("fill", "currentColor");
    } else if (part.fill) {
      node.setAttribute("fill", "currentColor");
    } else {
      node.setAttribute("fill", "none");
      node.setAttribute("stroke", "currentColor");
      node.setAttribute("stroke-width", String(part.stroke ?? 2));
      node.setAttribute("stroke-linecap", "round");
      node.setAttribute("stroke-linejoin", "round");
    }
    root.appendChild(node);
  }
  return root;
}

const ICONS = {
  mic: () =>
    svg(
      "0 0 24 24",
      [
        { tag: "rect", x: 9, y: 3, w: 6, h: 11, rx: 3 },
        { tag: "path", d: "M6 11a6 6 0 0 0 12 0M12 17v3.5", stroke: 2 },
      ],
      "icon mic"
    ),
  check: () =>
    svg(
      "0 0 24 24",
      [{ tag: "path", d: "M5 12.5l4.5 4.5L19 7.5", stroke: 3 }],
      "icon check"
    ),
  chevron: () =>
    svg(
      "0 0 24 24",
      [{ tag: "path", d: "M9 6l6 6-6 6", stroke: 2.6 }],
      "icon chevron"
    ),
  stop: () =>
    svg(
      "0 0 10 10",
      [{ tag: "rect", x: 1.5, y: 1.5, w: 7, h: 7, rx: 1.4 }],
      "icon stop"
    ),
  cancel: () =>
    svg(
      "0 0 24 24",
      [{ tag: "path", d: "M7 7l10 10M17 7L7 17", stroke: 3.2 }],
      "icon cancel"
    ),
  /** A filled circle with a black glyph: notice and finished-job icons. */
  badge: (glyph: "check" | "bang" | "info" | "minus", className: string) => {
    const glyphs: Record<typeof glyph, SvgPart[]> = {
      check: [{ tag: "path", d: "M7.5 12.3l3 3 6-6.3", stroke: 2.4 }],
      bang: [
        { tag: "path", d: "M12 7v6", stroke: 2.4 },
        { tag: "circle", cx: 12, cy: 16.6, r: 1.3, fill: true },
      ],
      info: [
        { tag: "path", d: "M12 11v6", stroke: 2.4 },
        { tag: "circle", cx: 12, cy: 7.6, r: 1.3, fill: true },
      ],
      minus: [{ tag: "path", d: "M7.5 12h9", stroke: 2.4 }],
    };
    const root = svg(
      "0 0 24 24",
      [{ tag: "circle", cx: 12, cy: 12, r: 10, fill: true }],
      `icon badge ${className}`
    );
    const inner = svg("0 0 24 24", glyphs[glyph], "");
    for (const child of Array.from(inner.childNodes)) {
      (child as SVGElement).setAttribute("class", "glyph");
      root.appendChild(child);
    }
    return root;
  },
};

/** Text that came from the user, an agent or a job: its own direction. */
function userText<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text: string
): HTMLElementTagNameMap[K] {
  const node = el(tag, className, text);
  node.dir = "auto";
  return node;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Starts a looping CSS animation where a shared clock says it is, so a node
 * rebuilt on the next view carries on instead of jumping back to the start.
 */
function inPhase<T extends Element>(node: T, periodMs: number): T {
  (node as unknown as HTMLElement).style.animationDelay =
    `-${Math.round(performance.now() % periodMs)}ms`;
  return node;
}

function spinner(): HTMLElement {
  const node = inPhase(el("span", "spinner"), 900);
  node.appendChild(
    svg(
      "0 0 12 12",
      [{ tag: "path", d: "M6 1.2a4.8 4.8 0 1 1-4.56 3.3", stroke: 1.6 }],
      "spinner-arc"
    )
  );
  return node;
}

function progressRing(progress: number): HTMLElement {
  const node = el("span", "ring");
  const r = 4.5;
  const length = 2 * Math.PI * r;
  const ring = svg(
    "0 0 12 12",
    [
      { tag: "circle", cx: 6, cy: 6, r, stroke: 2 },
      { tag: "circle", cx: 6, cy: 6, r, stroke: 2 },
    ],
    "ring-svg"
  );
  const [track, bar] = Array.from(ring.children) as SVGElement[];
  track.setAttribute("class", "ring-track");
  bar.setAttribute("class", "ring-bar");
  bar.setAttribute(
    "stroke-dasharray",
    `${length * Math.max(0.04, progress)} ${length}`
  );
  node.appendChild(ring);
  return node;
}

function orb(mode: "listening" | "working" | "speaking"): HTMLElement {
  const node = el("span", `orb orb-${mode}`);
  node.appendChild(
    inPhase(el("span", "orb-spin"), mode === "working" ? 1100 : 2800)
  );
  node.appendChild(el("span", "orb-shine"));
  return node;
}

function iconFor(icon: HudIcon, dim: boolean): HTMLElement | SVGSVGElement {
  switch (icon) {
    case "mic": {
      const node = ICONS.mic();
      if (dim) node.classList.add("dim");
      return node;
    }
    case "orb-listening":
      return orb("listening");
    case "orb-working":
      return orb("working");
    case "orb-speaking":
      return orb("speaking");
    case "notice-success":
      return ICONS.badge("check", "tone-success");
    case "notice-error":
      return ICONS.badge("bang", "tone-error");
    case "notice-info":
      return ICONS.badge("info", "tone-info");
  }
}

function pill(button: HudButton, className: string): HTMLElement {
  const node = el(
    "div",
    `pill ${button.primary ? "primary" : "secondary"} ${className}`
  );
  node.dataset.action = button.id;
  node.setAttribute("role", "button");
  if (button.icon) {
    node.classList.add("icon-pill");
    node.appendChild(button.icon === "stop" ? ICONS.stop() : ICONS.cancel());
  } else {
    node.textContent = button.label;
  }
  if (button.ariaLabel) node.setAttribute("aria-label", button.ariaLabel);
  return node;
}

function jobIcon(row: HudJobRow): HTMLElement | SVGSVGElement {
  switch (row.status) {
    case "queued":
    case "running":
      return progressRing(row.progress);
    case "needs_you":
      return inPhase(el("span", "attention"), 1600);
    case "done":
      return ICONS.badge("check", "tone-success");
    case "failed":
      return ICONS.badge("bang", "tone-error");
    case "cancelled":
      return ICONS.badge("minus", "tone-muted");
  }
}

function jobRowNode(row: HudJobRow): HTMLElement {
  const node = el("div", `job status-${row.status}`);
  node.dataset.action = row.id;
  node.setAttribute("role", "button");
  const icon = el("span", "job-icon");
  icon.appendChild(jobIcon(row));
  node.appendChild(icon);
  const text = el("div", "job-text");
  text.appendChild(userText("div", "job-title", row.title));
  if (row.detail) text.appendChild(userText("div", "job-detail", row.detail));
  node.appendChild(text);
  const trailing = el("div", "job-trailing");
  if (row.buttons.length) {
    for (const button of row.buttons)
      trailing.appendChild(pill(button, "row-pill"));
  } else {
    trailing.appendChild(ICONS.chevron());
  }
  node.appendChild(trailing);
  return node;
}

type BodyKind =
  | "none"
  | "caption"
  | "listening"
  | "working"
  | "answer"
  | "tray";

function bodyKind(view: HudView): BodyKind {
  if (view.tray) return "tray";
  if (view.listening) return "listening";
  if (view.working) return "working";
  if (view.answer) return "answer";
  return "none";
}

function buildBody(view: HudView): HTMLElement | null {
  const body = el("div", "body");
  if (view.listening) {
    const { listening } = view;
    const lines = el("div", "transcript-box");
    const text = userText(
      "div",
      `transcript${listening.placeholder ? " placeholder" : ""}`,
      listening.text
    );
    lines.appendChild(text);
    body.appendChild(lines);
    const footer = el("div", "footer");
    footer.appendChild(el("span", "footer-status", listening.status));
    if (listening.hint) {
      const hint = el("span", "hint");
      hint.appendChild(el("span", "keycap", listening.hint.key));
      hint.appendChild(el("span", "hint-label", listening.hint.label));
      footer.appendChild(hint);
    }
    body.appendChild(footer);
    return body;
  }
  if (view.working) {
    const { working } = view;
    if (working.request) {
      body.appendChild(userText("div", "request", working.request));
    }
    const steps = el("div", "steps");
    for (const step of working.done) {
      const row = el("div", "step done");
      const mark = el("span", "step-mark");
      mark.appendChild(ICONS.check());
      row.appendChild(mark);
      row.appendChild(userText("span", "step-text", step));
      steps.appendChild(row);
    }
    const current = el("div", "step current");
    const mark = el("span", "step-mark");
    mark.appendChild(spinner());
    current.appendChild(mark);
    current.appendChild(
      inPhase(userText("span", "step-text shimmer", working.current), 1600)
    );
    steps.appendChild(current);
    body.appendChild(steps);
    return body;
  }
  if (view.answer) {
    const { answer } = view;
    if (answer.title)
      body.appendChild(userText("div", "answer-title", answer.title));
    if (answer.detail)
      body.appendChild(userText("div", "answer-detail", answer.detail));
    if (answer.buttons.length) {
      const row = el("div", "actions");
      for (const button of answer.buttons)
        row.appendChild(pill(button, "card-pill"));
      body.appendChild(row);
    }
    return body;
  }
  if (view.tray) {
    const list = el("div", "jobs");
    for (const row of view.tray.rows) list.appendChild(jobRowNode(row));
    body.appendChild(list);
    if (view.tray.more) body.appendChild(el("div", "more", view.tray.more));
    return body;
  }
  return null;
}

/** Caption row metrics; hud.css .caption-row, .icon.mic and .spinner. */
const CAPTION_PADDING = 14;
const CAPTION_GAP = 10;
const MIC_WIDTH = 15;
const SPINNER_WIDTH = 11;

/** Room for the caption text in its pill, once the pill is at full width. */
function captionRoom(view: HudView): number {
  return (
    view.width -
    2 * CAPTION_PADDING -
    MIC_WIDTH -
    CAPTION_GAP -
    (view.spinner ? SPINNER_WIDTH + CAPTION_GAP : 0)
  );
}

export class HudPainter {
  private readonly card: HTMLDivElement;
  private readonly glow: HTMLDivElement;
  private readonly inner: HTMLDivElement;
  private view: HudView | null = null;
  private iconKey = "";
  private iconNode: Element | null = null;
  private bodyKey: BodyKind = "none";
  private levelTargets: HTMLElement[] = [];

  constructor(private readonly root: HTMLElement) {
    this.card = el("div", "card hidden");
    this.glow = el("div", "glow");
    this.inner = el("div", "inner");
    this.card.append(this.glow, this.inner);
    root.appendChild(this.card);
    new ResizeObserver(() => this.fitHeight()).observe(this.inner);
  }

  render(view: HudView): void {
    this.view = view;
    this.root.dir = view.dir;
    this.root.setAttribute("aria-label", view.label);
    const { card } = this;
    if (view.shape === "hidden") {
      card.classList.add("hidden");
      card.dataset.shape = "hidden";
      return;
    }
    // Waking from idle: appear at the new size instead of morphing from the old one.
    const waking = card.classList.contains("hidden");
    if (waking) card.classList.add("instant");
    card.classList.remove("hidden");
    card.dataset.shape = view.shape;
    card.dataset.glow = view.glow;
    card.style.setProperty("--card-width", `${view.width}px`);

    const icon = view.icon ? `${view.icon}${view.iconDim ? ":dim" : ""}` : "";
    if (icon !== this.iconKey) {
      this.iconKey = icon;
      this.iconNode = view.icon
        ? iconFor(view.icon, view.iconDim === true)
        : null;
    }

    this.inner.replaceChildren();
    if (view.shape === "capsule") {
      if (this.iconNode) this.inner.appendChild(this.iconNode);
    } else if (view.shape === "caption") {
      this.inner.appendChild(this.captionRow(view));
      this.fitCaption(view);
    } else {
      this.inner.appendChild(this.header(view));
      const body = buildBody(view);
      const kind = bodyKind(view);
      if (body) {
        if (kind !== this.bodyKey) body.classList.add("enter");
        this.inner.appendChild(body);
      }
      this.bodyKey = kind;
    }
    if (view.shape !== "card") this.bodyKey = "none";
    this.levelTargets = [
      this.glow,
      ...Array.from(this.inner.querySelectorAll<HTMLElement>(".orb")),
    ];
    this.fitHeight();
    if (waking) {
      void card.offsetHeight;
      requestAnimationFrame(() => card.classList.remove("instant"));
    }
  }

  setLevel(level: number): void {
    const value = Math.max(0, Math.min(1, level)).toFixed(3);
    for (const node of this.levelTargets)
      node.style.setProperty("--level", value);
  }

  setHovered(id: string | null): void {
    for (const node of Array.from(
      this.inner.querySelectorAll<HTMLElement>("[data-action]")
    )) {
      node.classList.toggle("hover", node.dataset.action === id);
    }
  }

  setPressed(id: string | null): void {
    for (const node of Array.from(
      this.inner.querySelectorAll<HTMLElement>("[data-action]")
    )) {
      node.classList.toggle("pressed", node.dataset.action === id);
    }
  }

  private header(view: HudView): HTMLElement {
    const row = el("div", "header");
    if (this.iconNode) {
      const slot = el("span", "header-icon");
      slot.appendChild(this.iconNode);
      row.appendChild(slot);
    }
    if (view.heading) row.appendChild(el("span", "heading", view.heading));
    const trailing = el("span", "header-trailing");
    if (view.headingNote)
      trailing.appendChild(el("span", "heading-note", view.headingNote));
    if (view.spinner) trailing.appendChild(spinner());
    if (view.stop) trailing.appendChild(pill(view.stop, "stop-pill"));
    row.appendChild(trailing);
    return row;
  }

  private captionRow(view: HudView): HTMLElement {
    const row = el("div", "caption-row");
    if (this.iconNode) row.appendChild(this.iconNode);
    const caption = view.caption;
    const text = el("span", `caption${caption?.dim ? " dim" : ""}`);
    text.dir = "auto";
    row.appendChild(text);
    if (view.spinner) row.appendChild(spinner());
    return row;
  }

  /**
   * Fits the caption on its one line, newest words kept. Measured in the
   * caption's own element once it's laid out, so the font is the real one.
   */
  private fitCaption(view: HudView): void {
    const text = this.inner.querySelector<HTMLElement>(".caption");
    if (!text || !view.caption) return;
    // From the layout it's springing to, not the width it has mid-morph.
    const room = captionRoom(view);
    const probe = el("span", "caption-measure");
    text.appendChild(probe);
    const measure = (value: string) => {
      probe.textContent = value;
      return probe.getBoundingClientRect().width;
    };
    const fitted =
      room > 0
        ? truncateHead(view.caption.text, room - 1, measure)
        : view.caption.text;
    probe.remove();
    text.textContent = fitted;
  }

  /** The card is as tall as its content; it springs between heights. */
  private fitHeight(): void {
    const view = this.view;
    if (!view || view.shape === "hidden") return;
    const height =
      view.shape === "card"
        ? Math.min(HUD_MAX_CARD_HEIGHT, Math.ceil(this.inner.scrollHeight))
        : HUD_CAPSULE_HEIGHT;
    this.card.style.setProperty("--card-height", `${height}px`);
  }
}
