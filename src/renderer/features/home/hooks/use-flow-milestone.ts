import { useCallback, useEffect, useRef, useState } from "react";
import { localDateKey } from "@shared/flow-insights";
import { milestoneProgress, type FlowMilestone } from "@shared/flow-milestones";
import { markMilestonesShown, pickMilestone } from "../lib/flow-milestone-store";

/** A take reaches the gateway a few seconds after it's pasted. */
const RECHECK_AFTER_TAKE_MS = 5_000;

export interface FlowMilestoneNudge {
  milestone: FlowMilestone;
  totalWords: number;
  streak: number;
  dictatedToday: boolean;
}

/**
 * The Flow milestone to celebrate on Home, if any, from the gateway's per-user
 * insights: checked when Home opens and again shortly after each take. It's
 * recorded as shown only once the card is on screen, and no other one is picked
 * until it's dismissed. Hidden while Flow is in use. Does nothing while
 * milestone notes are off.
 */
export function useFlowMilestone(userId: string | null) {
  const [picked, setPicked] = useState<(FlowMilestoneNudge & { shown: string[] }) | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const showing = useRef(false);

  useEffect(() => {
    const voice = window.collabute.voice;
    if (!voice) return;
    let active = true;
    const apply = (kind: string) => {
      if (active) setVoiceBusy(kind !== "idle" && kind !== "notice");
    };
    const unsubscribe = voice.onState((state) => apply(state.kind));
    void voice
      .getState()
      .then((state) => apply(state.kind))
      .catch(() => {});
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let enabled = false;
    let timer: number | null = null;

    const check = async () => {
      if (!active || !enabled || showing.current) return;
      const result = await window.collabute.flow.getInsights().catch(() => null);
      if (!active || !result?.ok || showing.current) return;
      const progress = milestoneProgress(result.data, localDateKey(new Date()));
      const next = pickMilestone(localStorage, userId, progress);
      if (!next) return;
      showing.current = true;
      setPicked({ ...next, ...progress });
    };

    const unsubscribe = window.collabute.dictation.onStats(() => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => void check(), RECHECK_AFTER_TAKE_MS);
    });
    void window.collabute.ui
      .getPreferences()
      .then((preferences) => {
        enabled = preferences.dictationMilestones !== false;
        return check();
      })
      .catch(() => {});

    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
      unsubscribe();
    };
  }, [userId]);

  const visible = picked !== null && !voiceBusy;
  useEffect(() => {
    if (visible && picked && userId) markMilestonesShown(localStorage, userId, picked.shown);
  }, [visible, picked, userId]);

  const dismiss = useCallback(() => {
    showing.current = false;
    setPicked(null);
  }, []);

  return { nudge: visible ? picked : null, dismiss };
}
