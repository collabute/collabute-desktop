import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import {
  AiVoiceIcon,
  Calendar03Icon,
  CheckListIcon,
  Folder01Icon,
  Home01Icon,
  Settings01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "../../src/renderer/components/ui/button";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { applyInitialLanguage } from "../../src/renderer/lib/i18n";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import {
  TourHost,
  tourAnchor,
  type TourEvent,
  type TourStep,
} from "../../src/renderer/features/tour";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

/**
 * The spotlight tour engine over a stand-in shell (not the real Home).
 * Step 3 points at an anchor that isn't on the page, so the tour passes it.
 *
 * ?step=<1-6>&theme=light|dark&lang=en|fa|ar&compact=1
 *
 * Every TourEvent is pushed to window.__tourEvents; body[data-tour-step]
 * holds the index of the step on screen, body[data-tour-done] the reason.
 */

const params = new URLSearchParams(location.search);
const compact = params.get("compact") === "1";
const targetStep = Math.max(0, Number(params.get("step") ?? "1") - 1);
applyInitialLanguage();
installIpcMock({});

const events: TourEvent[] = [];
(window as unknown as { __tourEvents: TourEvent[] }).__tourEvents = events;

const steps: TourStep[] = [
  {
    id: "meetings",
    anchor: "sidebar.meetings",
    eyebrow: "Meetings",
    title: "Every call,",
    turn: "written down.",
    body: "Recordings, transcripts, and summaries land here after each meeting.",
    side: "end",
    padding: 4,
  },
  {
    id: "ask",
    anchor: "home.ask",
    eyebrow: "Obvee",
    title: "Ask out loud,",
    turn: "from anywhere.",
    body: "Talk to Obvee here, or double-tap the shortcut in any app.",
    side: "bottom",
  },
  {
    id: "inbox",
    anchor: "home.inbox",
    eyebrow: "Inbox",
    title: "This step",
    turn: "has no anchor.",
    body: "The engine waits half a second for it, then moves on.",
  },
  {
    id: "day",
    anchor: "home.day",
    eyebrow: "Your day",
    title: "Your day,",
    turn: "at a glance.",
    body: "Upcoming meetings and the time between them, always on Home.",
    side: "top",
  },
  {
    id: "tasks",
    anchor: "sidebar.tasks",
    eyebrow: "Tasks",
    title: "Action items",
    turn: "become tasks.",
    body: "What people agree to in a meeting shows up here, assigned.",
    side: "end",
    padding: 4,
  },
  {
    id: "settings",
    anchor: "sidebar.settings",
    eyebrow: "Settings",
    title: "Bring in",
    turn: "your tools.",
    body: "Connect Slack, Linear, and your calendar so Obvee can act on them.",
    side: "end",
    padding: 4,
    action: { label: "Connect your tools", onSelect: () => {} },
  },
];

function advanceTo(index: number) {
  if (index >= targetStep) return;
  window.setTimeout(() => {
    const buttons = document.querySelectorAll<HTMLButtonElement>(
      "[role=dialog] button"
    );
    buttons[buttons.length - 1]?.click();
  }, 450);
}

function onEvent(event: TourEvent) {
  events.push(event);
  console.info("[tour]", event);
  if (event.type === "step_viewed") {
    document.body.dataset.tourStep = String(event.index);
    advanceTo(event.index);
  }
}

const NAV = [
  { label: "Home", icon: Home01Icon, anchor: "sidebar.home" },
  { label: "Meetings", icon: Calendar03Icon, anchor: "sidebar.meetings" },
  { label: "Tasks", icon: CheckListIcon, anchor: "sidebar.tasks" },
  { label: "Documents", icon: Folder01Icon, anchor: null },
];

function Shell() {
  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside
        className={
          compact
            ? "flex w-[60px] shrink-0 flex-col items-center gap-1 border-e border-border px-2 py-4"
            : "flex w-60 shrink-0 flex-col gap-1 border-e border-border px-3 py-4"
        }
      >
        <p
          className={
            compact
              ? "mb-4 font-display text-[18px]"
              : "mb-4 px-2 font-display text-[18px]"
          }
        >
          {compact ? "C" : "Collabute"}
        </p>
        {NAV.map((item) => (
          <button
            key={item.label}
            type="button"
            {...(item.anchor ? tourAnchor(item.anchor) : {})}
            className={
              compact
                ? "grid size-10 place-items-center rounded-[10px] text-muted-foreground hover:bg-muted"
                : "flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-small text-muted-foreground hover:bg-muted"
            }
            aria-label={item.label}
          >
            <HugeiconsIcon icon={item.icon} className="size-4" />
            {compact ? null : item.label}
          </button>
        ))}
        <button
          type="button"
          {...tourAnchor("sidebar.settings")}
          className={
            compact
              ? "mt-auto grid size-10 place-items-center rounded-[10px] text-muted-foreground hover:bg-muted"
              : "mt-auto flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-small text-muted-foreground hover:bg-muted"
          }
          aria-label="Settings"
        >
          <HugeiconsIcon icon={Settings01Icon} className="size-4" />
          {compact ? null : "Settings"}
        </button>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto px-10 py-12">
        <p className="text-eyebrow">Saturday, November 15</p>
        <h1 className="mt-3 font-display text-[44px] leading-[1.03] tracking-[-0.03em]">
          Good morning, Behrooz.
          <em className="block font-light italic">Two meetings left today.</em>
        </h1>
        <Button
          type="button"
          className="mt-6 gap-1.5 rounded-full px-5"
          {...tourAnchor("home.ask")}
        >
          <HugeiconsIcon icon={AiVoiceIcon} className="size-4" />
          Talk to Obvee
        </Button>
        <section
          {...tourAnchor("home.day")}
          className="mt-10 max-w-2xl rounded-[18px] border border-border bg-card p-5"
        >
          <p className="text-eyebrow">Your day</p>
          <ul className="mt-4 space-y-3 text-small">
            <li className="flex justify-between">
              <span>Design review</span>
              <span className="font-mono text-muted-foreground">11:00</span>
            </li>
            <li className="flex justify-between">
              <span>Weekly sync with Sara</span>
              <span className="font-mono text-muted-foreground">15:30</span>
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}

function Preview() {
  const [run, setRun] = useState(true);
  return (
    <>
      <Shell />
      <TourHost
        steps={steps}
        run={run}
        onEvent={onEvent}
        onFinish={(reason) => {
          document.body.dataset.tourDone = reason;
          setRun(false);
        }}
      />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <MotionConfig reducedMotion="user">
      <Preview />
    </MotionConfig>
  </ThemeProvider>
);
