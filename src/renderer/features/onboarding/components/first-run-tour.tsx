import { useCallback, useEffect, useMemo, useState } from "react";
import { TourHost, type TourEvent } from "@renderer/features/tour";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { isVoicePlatform, voiceKeyPlatform } from "@renderer/lib/platform";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import { buildFirstRunTourSteps } from "../lib/first-run-tour-steps";

interface FirstRunTourProps {
  run: boolean;
  /** Started again from the account menu. */
  replay: boolean;
  onFinish: () => void;
  onConnectTools: () => void;
}

/** Its own flow in analytics, inside the first-run flow that also counts the first ask. */
const APP_TOUR_FLOW_ID = "app-tour-v1";

const TOUR_EVENT_NAMES = {
  step_viewed: ONBOARDING_EVENTS.VIEWED_STEP,
  next: ONBOARDING_EVENTS.CLICKED_NEXT,
  back: ONBOARDING_EVENTS.CLICKED_BACK,
  skipped: ONBOARDING_EVENTS.SKIPPED_STEP,
  finished: ONBOARDING_EVENTS.COMPLETED_FLOW,
} as const;

/** The app tour on Home: five stops, ending on connecting tools. */
export function FirstRunTour({
  run,
  replay,
  onFinish,
  onConnectTools,
}: FirstRunTourProps) {
  const [dictationShortcut, setDictationShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [agentShortcut, setAgentShortcut] = useState<DictationShortcut>(
    DEFAULT_AGENT_SHORTCUT
  );
  const health = useVoiceShortcutHealth();
  const voiceOn = isVoicePlatform();

  useEffect(() => {
    const dictation = window.collabute?.dictation;
    if (!voiceOn || !dictation) return;
    let active = true;
    void dictation
      .getShortcut()
      .then((next) => {
        if (active) setDictationShortcut(next);
      })
      .catch(() => {});
    void dictation
      .getAgentShortcut()
      .then((next) => {
        if (active) setAgentShortcut(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [voiceOn]);

  const steps = useMemo(
    () =>
      buildFirstRunTourSteps({
        voiceOn,
        keyPlatform: voiceKeyPlatform(),
        dictationShortcut,
        agentShortcut,
        agentShortcutFailed: shortcutFailed(health, "flow"),
        onConnectTools,
      }),
    [voiceOn, dictationShortcut, agentShortcut, health, onConnectTools]
  );

  const handleEvent = useCallback(
    (event: TourEvent) => {
      if (event.type === "started") {
        trackEvent(ONBOARDING_EVENTS.STARTED_FLOW, {
          flowId: APP_TOUR_FLOW_ID,
          replay,
        });
        return;
      }
      trackEvent(TOUR_EVENT_NAMES[event.type], {
        flowId: APP_TOUR_FLOW_ID,
        stepId: event.stepId,
        stepIndex: event.index,
        replay,
      });
    },
    [replay]
  );

  return (
    <TourHost
      steps={steps}
      run={run}
      onEvent={handleEvent}
      onFinish={onFinish}
    />
  );
}
