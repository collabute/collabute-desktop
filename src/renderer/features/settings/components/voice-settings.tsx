import { useEffect, useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { isMacPlatform } from "@renderer/lib/platform";
import { t } from "@renderer/lib/i18n";
import type { SettingsTabId } from "@shared/types";
import type { DictationShortcut } from "@shared/dictation-shortcut";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { VoiceRepliesSetting } from "./voice-replies-setting";
import { VoiceLanguageSetting } from "./voice-language-setting";

/**
 * Settings → Voice: how you talk to Flow and how it answers. Dictation has
 * its own tab; the ⌘ double-tap only works while dictation isn't on ⌘.
 */
export function VoiceSettings({
  onOpenTab,
}: {
  onOpenTab?: (tab: SettingsTabId) => void;
}) {
  const isMac = isMacPlatform();

  return (
    <div className="space-y-10">
      <SettingsSection
        label={t("Flow")}
        description={t("Say what you need. Flow does it and tells you.")}
      >
        {isMac ? <FlowShortcutRow onOpenTab={onOpenTab} /> : null}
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

  const blocked =
    shortcut?.kind === "modifier" && shortcut.modifier === "command";

  return (
    <SettingsRow
      title={t("Talk to Flow")}
      description={
        blocked
          ? t(
              "Off while dictation uses ⌘. Switch dictation back to ⌃ ⌃ to use a ⌘ double-tap for the agent."
            )
          : t(
              "Double-tap ⌘ and say what you need. Flow does it and answers out loud."
            )
      }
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
            {["⌘", "⌘"].map((key, index) => (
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
