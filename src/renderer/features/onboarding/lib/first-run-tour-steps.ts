import type { TourStep } from "@renderer/features/tour";
import { t } from "@renderer/lib/i18n";
import {
  dictationShortcutParts,
  dictationShortcutsMatch,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcutLabel,
} from "@shared/flow-shortcut";

export interface FirstRunTourContext {
  /** Dictation and Obvee run system-wide here (macOS and Windows). */
  voiceOn: boolean;
  keyPlatform: "mac" | "windows";
  dictationShortcut: DictationShortcut;
  agentShortcut: DictationShortcut;
  /** Windows: Obvee's shortcut couldn't be registered. */
  agentShortcutFailed: boolean;
  onConnectTools: () => void;
}

/** The app tour's stops on Home, in order; stops for features this platform lacks are left out. */
export function buildFirstRunTourSteps(ctx: FirstRunTourContext): TourStep[] {
  const steps: (TourStep | null)[] = [
    ctx.voiceOn
      ? {
          id: "home.talk",
          anchor: "home.talk",
          eyebrow: t("Obvee"),
          title: t("Ask from here,"),
          turn: t("or from any app."),
          body: obveeShortcutBody(ctx),
          side: "bottom",
          padding: 6,
        }
      : null,
    {
      id: "home.jobs",
      anchor: "home.jobs",
      eyebrow: t("Activity"),
      title: t("Longer asks"),
      turn: t("run here."),
      body: t(
        "Research and coding tasks keep going while you work. Finished ones wait in Activity."
      ),
      side: "top",
    },
    {
      id: "sidebar.meetings",
      anchor: "sidebar.meetings",
      eyebrow: t("Meetings"),
      title: t("Every call,"),
      turn: t("written down."),
      body: t(
        "Recorded calls land here with the transcript, summary, and action items. No bot joins."
      ),
      side: "end",
      padding: 4,
    },
    ctx.voiceOn
      ? {
          id: "sidebar.dictation",
          anchor: "sidebar.dictation",
          eyebrow: t("Dictation"),
          title: t("What you dictated,"),
          turn: t("and your dictionary."),
          body: t(
            "Everything Flow typed for you, plus the words and names it should get right."
          ),
          side: "end",
          padding: 4,
        }
      : null,
    {
      id: "sidebar.account",
      anchor: "sidebar.account",
      eyebrow: t("Your tools"),
      title: t("Connect Slack, Linear,"),
      turn: t("and your calendar."),
      body: t(
        "Settings live here. Once they're connected, Obvee can post to Slack, file Linear tickets, and check your day."
      ),
      side: "end",
      padding: 4,
      action: { label: t("Connect your tools"), onSelect: ctx.onConnectTools },
    },
  ];
  return steps.filter((step): step is TourStep => step !== null);
}

/** Obvee's real shortcut, said the way the first-ask card says it. */
function obveeShortcutBody(ctx: FirstRunTourContext): string {
  const windows = ctx.keyPlatform === "windows";
  const agentOn = windows
    ? !flowBlockedByDictation(ctx.dictationShortcut, "windows") &&
      !ctx.agentShortcutFailed
    : !dictationShortcutsMatch(ctx.dictationShortcut, ctx.agentShortcut);
  if (!agentOn) {
    return t(
      "Click here to talk to Obvee. Its shortcut is off for now; turn it on in Settings to ask from any app."
    );
  }

  const keys = windows
    ? flowShortcutLabel("windows")
    : dictationShortcutParts(ctx.agentShortcut).join(" ");
  return windows || ctx.agentShortcut.kind === "combo"
    ? t("Press {keys} in any app to ask Obvee. This button does the same.", {
        keys,
      })
    : t(
        "Double-tap {keys} in any app to ask Obvee. This button does the same.",
        { keys }
      );
}
