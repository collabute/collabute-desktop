import { useCallback, useEffect, useRef, useState } from "react";
import type { DictationStats } from "@shared/dictation-stats";
import { localDateKey, type FlowInsights } from "@shared/flow-insights";
import {
  milestoneProgress,
  nextMilestone,
  parseShownMilestones,
  type FlowMilestone,
} from "@shared/flow-milestones";

const shownKey = (userId: string) => `flow-milestones:shown:${userId}`;

export interface FlowMilestoneNudge {
  milestone: FlowMilestone;
  totalWords: number;
  streak: number;
}

/**
 * The Flow milestone to celebrate on Home, if any. It checks once the gateway's
 * insights load and again after each take this Mac counts. A milestone is stored
 * as shown the moment it's picked, so it never shows twice, and no other one is
 * picked until this one is dismissed. Hidden while Flow is in use.
 */
export function useFlowMilestone(userId: string | null) {
  const [nudge, setNudge] = useState<FlowMilestoneNudge | null>(null);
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
    const dictation = window.collabute.dictation;
    let active = true;
    let insights: FlowInsights | null = null;
    let local: DictationStats | null = null;
    let localWordsAtLoad = 0;

    const evaluate = () => {
      if (!active || !insights || !local || showing.current) return;
      const progress = milestoneProgress({
        insights,
        localDays: local.days,
        localWords: local.totalWords,
        localWordsAtLoad,
        today: localDateKey(new Date()),
      });
      const key = shownKey(userId);
      const decision = nextMilestone(progress, parseShownMilestones(localStorage.getItem(key)));
      localStorage.setItem(key, JSON.stringify(decision.shown));
      if (!decision.milestone) return;
      showing.current = true;
      setNudge({ milestone: decision.milestone, ...progress });
    };

    const unsubscribe = dictation.onStats((stats) => {
      local = stats;
      evaluate();
    });
    void (async () => {
      try {
        const preferences = await window.collabute.ui.getPreferences();
        if (!active || preferences.dictationMilestones === false) return;
        const stats = await dictation.getStats();
        const result = await window.collabute.flow.getInsights();
        if (!active || !result.ok) return;
        // Words this Mac counts from here on are added to the gateway's total.
        localWordsAtLoad = stats.totalWords;
        local ??= stats;
        insights = result.data;
        evaluate();
      } catch {
        // No nudge without the gateway's totals.
      }
    })();

    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  const dismiss = useCallback(() => {
    showing.current = false;
    setNudge(null);
  }, []);

  return { nudge: voiceBusy ? null : nudge, dismiss };
}
