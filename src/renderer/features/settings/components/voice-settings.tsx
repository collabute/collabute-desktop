import { useCallback, useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { isMacPlatform, isVoicePlatform } from "@renderer/lib/platform";
import { t } from "@renderer/lib/i18n";
import type { SettingsTabId } from "@shared/types";
import {
  DEFAULT_AGENT_SHORTCUT,
  dictationShortcutsMatch,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import {
  flowBlockedByDictation,
  flowShortcutKeys,
  flowShortcutLabel,
} from "@shared/flow-shortcut";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { ShortcutSettingRow, shownShortcutKeys } from "./shortcut-setting-row";
import { VoiceRepliesSetting } from "./voice-replies-setting";
import { VoiceLanguageSetting } from "./voice-language-setting";

/**
 * Settings → Voice → Obvee: how you talk to Obvee, the voice agent, and how
 * it answers. Dictation has its own tab. On the Mac the two can't share a
 * shortcut. On Windows, Obvee is Ctrl+Alt+Space and stays off while dictation
 * uses that chord.
 */
export function VoiceSettings({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const isMac = isMacPlatform();
  const voiceOn = isVoicePlatform();

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("Obvee")}
        description={t("Say what you need. Obvee does it and tells you.")}
      >
        {isMac ? (
          <ObveeShortcutRow onOpenTab={onOpenTab} />
        ) : voiceOn ? (
          <WindowsObveeRow onOpenTab={onOpenTab} />
        ) : null}
        <VoiceRepliesSetting />
        <VoiceLanguageSetting />
      </SettingsSection>
    </div>
  );
}

function ObveeShortcutRow({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_AGENT_SHORTCUT
  );
  const [dictation, setDictation] = useState<DictationShortcut | null>(null);

  useEffect(() => {
    let active = true;
    void window.collabute.dictation
      .getAgentShortcut()
      .then((stored) => {
        if (active) setShortcut(stored);
      })
      .catch(() => {
        // Shows the default until it loads.
      });
    void window.collabute.dictation
      .getShortcut()
      .then((stored) => {
        if (active) setDictation(stored);
      })
      .catch(() => {
        // The row reads as available until dictation's shortcut loads.
      });
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback(
    (next: DictationShortcut) =>
      window.collabute.dictation.setAgentShortcut(next),
    []
  );

  const keys = shownShortcutKeys(shortcut).join(" ");
  const blocked = dictation
    ? dictationShortcutsMatch(dictation, shortcut)
    : false;
  const description = blocked
    ? t(
        "Off while dictation uses {keys} too. Change Obvee’s shortcut or dictation’s to use both.",
        { keys }
      )
    : shortcut.kind === "modifier"
      ? t(
          "Double-tap {key} and say what you need. Obvee does it and answers out loud.",
          { key: shownShortcutKeys(shortcut)[0] }
        )
      : t(
          "Press {keys} and say what you need. Obvee does it and answers out loud.",
          { keys }
        );

  return (
    <ShortcutSettingRow
      title={t("Talk to Obvee")}
      description={description}
      shortcut={shortcut}
      defaultShortcut={DEFAULT_AGENT_SHORTCUT}
      save={save}
      onSaved={setShortcut}
    >
      {blocked && onOpenTab ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3 rounded-full"
          onClick={() => onOpenTab("dictation")}
        >
          {t("Change dictation")}
        </Button>
      ) : null}
    </ShortcutSettingRow>
  );
}

function WindowsObveeRow({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const [dictation, setDictation] = useState<DictationShortcut | null>(null);
  const health = useVoiceShortcutHealth();

  useEffect(() => {
    let active = true;
    void window.collabute.dictation
      .getShortcut()
      .then((stored) => {
        if (active) setDictation(stored);
      })
      .catch(() => {
        // The row reads as available until dictation's shortcut loads.
      });
    return () => {
      active = false;
    };
  }, []);

  const keys = flowShortcutLabel("windows");
  const blocked =
    dictation !== null && flowBlockedByDictation(dictation, "windows");
  const broken = !blocked && shortcutFailed(health, "flow");
  const description = broken
    ? t(
        "Another app is using {keys}, so pressing it won’t reach Obvee. Use the Talk to Obvee button on the home screen. To get the shortcut back, close the other app, then quit Collabute from the tray icon and open it again.",
        { keys }
      )
    : blocked
      ? t(
          "Obvee uses {keys} too. Change the dictation shortcut to get it back.",
          { keys }
        )
      : t(
          "Press {keys} and say what you need. Obvee does it and answers out loud.",
          { keys }
        );

  return (
    <SettingsRow
      title={t("Talk to Obvee")}
      description={broken ? <span role="alert">{description}</span> : description}
      control={
        broken ? null : blocked && onOpenTab ? (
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
            {flowShortcutKeys("windows").map((key, index) => (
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
