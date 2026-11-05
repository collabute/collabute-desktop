import { useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { isVoicePlatform, voiceKeyPlatform } from "@renderer/lib/platform";
import { t } from "@renderer/lib/i18n";
import type { SettingsTabId } from "@shared/types";
import type { DictationShortcut } from "@shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcutKeys,
  flowShortcutLabel,
} from "@shared/flow-shortcut";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { VoiceRepliesSetting } from "./voice-replies-setting";
import { VoiceLanguageSetting } from "./voice-language-setting";

/**
 * Settings → Voice: how you talk to Flow and how it answers. Dictation has
 * its own tab; Flow's shortcut (a ⌘ double-tap, Ctrl+Space on Windows) only
 * works while dictation doesn't use it.
 */
export function VoiceSettings({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const voiceOn = isVoicePlatform();

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("Flow")}
        description={t("Say what you need. Flow does it and tells you.")}
      >
        {voiceOn ? <FlowShortcutRow onOpenTab={onOpenTab} /> : null}
        <VoiceRepliesSetting />
        <VoiceLanguageSetting />
      </SettingsSection>
    </div>
  );
}

function FlowShortcutRow({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const [shortcut, setShortcut] = useState<DictationShortcut | null>(null);

  useEffect(() => {
    let active = true;
    void window.collabute.dictation
      .getShortcut()
      .then((stored) => {
        if (active) setShortcut(stored);
      })
      .catch(() => {
        // The row reads as available until the shortcut loads.
      });
    return () => {
      active = false;
    };
  }, []);

  const keyPlatform = voiceKeyPlatform();
  const blocked =
    shortcut !== null && flowBlockedByDictation(shortcut, keyPlatform);
  const flowKeys = flowShortcutLabel(keyPlatform);
  const description =
    keyPlatform === "windows"
      ? blocked
        ? t(
            "Off while dictation uses {keys}. Change the dictation shortcut to use {keys} for Flow.",
            { keys: flowKeys }
          )
        : t(
            "Press {keys} and say what you need. Flow does it and answers out loud.",
            { keys: flowKeys }
          )
      : blocked
        ? t(
            "Off while dictation uses ⌘. Switch dictation back to ⌃ ⌃ to use a ⌘ double-tap for the agent."
          )
        : t(
            "Double-tap ⌘ and say what you need. Flow does it and answers out loud."
          );

  return (
    <SettingsRow
      title={t("Talk to Flow")}
      description={description}
      control={
        blocked && onOpenTab ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => onOpenTab("dictation")}
          >
            {t("Change dictation")}
          </Button>
        ) : (
          <div dir="ltr" className="flex gap-1.5" aria-hidden="true">
            {flowShortcutKeys(keyPlatform).map((key, index) => (
              <kbd
                key={`agent-${index}`}
                className="grid h-9 min-w-9 place-items-center rounded-[10px] border border-border bg-foreground/[0.04] px-2 font-mono text-small text-foreground"
              >
                {key}
              </kbd>
            ))}
          </div>
        )
      }
    />
  );
}
