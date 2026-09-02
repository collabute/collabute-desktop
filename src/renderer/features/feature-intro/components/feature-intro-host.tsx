import { useEffect, useState } from "react";
import { FEATURE_INTROS } from "../catalog/intros";
import type { FeatureIntro } from "../catalog/schema";
import {
  markIntroSeen,
  readSeenIntroIds,
  writeSeenIntroIds,
} from "../lib/seen-intros";
import {
  seedSeenIntroIds,
  selectPendingFeatureIntro,
} from "../lib/select-intro";
import { FeatureIntroModal } from "./feature-intro-modal";

interface FeatureIntroHostProps {
  userId: string | null | undefined;
  enabled: boolean;
}

export function FeatureIntroHost({ userId, enabled }: FeatureIntroHostProps) {
  const [intro, setIntro] = useState<FeatureIntro | null>(null);

  useEffect(() => {
    if (!enabled || !userId) {
      setIntro(null);
      return;
    }

    const stored = readSeenIntroIds(localStorage, userId);
    const seen = stored ?? seedSeenIntroIds(FEATURE_INTROS);
    if (stored === null) {
      writeSeenIntroIds(localStorage, userId, seen);
    }

    setIntro(selectPendingFeatureIntro(FEATURE_INTROS, seen));
  }, [enabled, userId]);

  if (!intro || !userId) return null;

  const finish = () => {
    markIntroSeen(localStorage, userId, intro.id);
    setIntro(null);
  };

  return (
    <FeatureIntroModal intro={intro} onDismiss={finish} onComplete={finish} />
  );
}
