import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  DragDropVerticalIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { DICTATION_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  DICTATION_AUDIO,
  listMics,
} from "@renderer/features/dictation/lib/mic-input";
import {
  AUTO_MIC_ID,
  DEFAULT_DICTATION_MICS,
  findMic,
  isVirtualMic,
  micInputs,
  micName,
  moveMic,
  normalizeDictationMics,
  pickMic,
  type DictationMic,
  type MicDevice,
} from "@shared/dictation-mic";
import { SettingsRow, SettingsSection } from "./settings-ui";

interface MicRow extends DictationMic {
  ranked: boolean;
  connected: boolean;
}

/** The ranking first, then connected mics not in it yet (virtual ones on request). */
export function micRows(
  ranking: readonly DictationMic[],
  devices: readonly MicDevice[],
  showOther: boolean
): MicRow[] {
  const rows: MicRow[] = ranking.map((mic) => ({
    ...mic,
    ranked: true,
    connected: mic.deviceId === AUTO_MIC_ID || Boolean(findMic(mic, devices)),
  }));
  for (const device of micInputs(devices)) {
    if (
      !device.label ||
      rows.some((row) => row.ranked && findMic(row, [device]))
    )
      continue;
    if (isVirtualMic(device.label) && !showOther) continue;
    rows.push({
      deviceId: device.deviceId,
      label: device.label,
      ranked: false,
      connected: true,
    });
  }
  return rows;
}

/** Settings › Dictation › Microphone: which mic Flow uses, in order. */
export function DictationMicSettings() {
  const [ranking, setRanking] = useState<DictationMic[]>(
    DEFAULT_DICTATION_MICS
  );
  const [devices, setDevices] = useState<MicDevice[]>([]);
  const [showOther, setShowOther] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragFrom = useRef<number | null>(null);

  const refresh = useCallback(async () => setDevices(await listMics()), []);

  useEffect(() => {
    let active = true;
    void window.collabute.ui
      .getPreferences()
      .then((preferences) => {
        if (active)
          setRanking(normalizeDictationMics(preferences.dictationMics));
      })
      .catch(() => {});
    void refresh();
    const media = navigator.mediaDevices;
    const onChange = () => void refresh();
    media?.addEventListener?.("devicechange", onChange);
    return () => {
      active = false;
      media?.removeEventListener?.("devicechange", onChange);
    };
  }, [refresh]);

  const save = useCallback(
    async (next: DictationMic[]) => {
      const previous = ranking;
      setRanking(next);
      setError(null);
      try {
        await window.collabute.ui.setPreferences({ dictationMics: next });
        trackEvent(DICTATION_EVENTS.MIC_RANKING_CHANGED, {
          rankedCount: next.length - 1,
          autoFirst: next[0]?.deviceId === AUTO_MIC_ID,
        });
      } catch {
        setRanking(previous);
        setError(t("Couldn’t save that. Try again."));
      }
    },
    [ranking]
  );

  /** Labels stay empty until this window may use the mic: ask once, then list again. */
  const showNames = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: DICTATION_AUDIO,
      });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setError(t("Microphone permission is required for voice input."));
    }
    await refresh();
  }, [refresh]);

  const rows = micRows(ranking, devices, showOther);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length || from === to) return;
    const moved = rows[from];
    // Unranked rows above the moved one join the ranking in place; virtual ones only when moved.
    const next = moveMic(rows, from, to).filter(
      (row) => row.ranked || row === moved || !isVirtualMic(row.label)
    );
    void save(next.map(({ deviceId, label }) => ({ deviceId, label })));
  };
  const remove = (row: MicRow) =>
    void save(ranking.filter((mic) => mic.deviceId !== row.deviceId));
  const inUse = pickMic(ranking, devices);
  const usedId = inUse?.deviceId ?? AUTO_MIC_ID;
  const hasHidden = micInputs(devices).some(
    (device) => device.label && isVirtualMic(device.label)
  );
  const unlabeled =
    devices.length > 0 && devices.every((device) => !device.label);

  return (
    <SettingsSection
      label={t("Microphone")}
      description={t(
        "Flow uses the highest one that's connected. Drag or use the arrows to reorder."
      )}
    >
      {rows.map((row, index) => {
        const auto = row.deviceId === AUTO_MIC_ID;
        const name = auto
          ? t("Automatic (system default)")
          : micName(row.label) || row.label;
        const used =
          row.connected &&
          (auto
            ? usedId === AUTO_MIC_ID
            : usedId === findMic(row, devices)?.deviceId);
        return (
          <SettingsRow
            key={row.deviceId}
            className={cn(!row.connected && "opacity-60")}
            title={
              <span
                draggable
                onDragStart={() => {
                  dragFrom.current = index;
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragFrom.current !== null) move(dragFrom.current, index);
                  dragFrom.current = null;
                }}
                className="flex cursor-grab items-center gap-2"
              >
                <HugeiconsIcon
                  icon={DragDropVerticalIcon}
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span dir="auto" className="truncate">
                  {name}
                </span>
              </span>
            }
            description={
              !row.connected
                ? t("Not connected")
                : used
                  ? t("In use")
                  : auto && inUse?.label
                    ? micName(inUse.label)
                    : undefined
            }
            control={
              <div className="flex items-center gap-1">
                <IconButton
                  label={t("Move up")}
                  icon={ArrowUp01Icon}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                />
                <IconButton
                  label={t("Move down")}
                  icon={ArrowDown01Icon}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, index + 1)}
                />
                {row.ranked && !auto && !row.connected ? (
                  <IconButton
                    label={t("Remove")}
                    icon={Cancel01Icon}
                    onClick={() => remove(row)}
                  />
                ) : null}
              </div>
            }
          />
        );
      })}
      {unlabeled ? (
        <SettingsRow
          title={t("Mic names are hidden")}
          description={t("Allow the mic once to see which is which.")}
          control={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => void showNames()}
            >
              {t("Show names")}
            </Button>
          }
        />
      ) : null}
      {hasHidden ? (
        <SettingsRow
          title={t("Other devices")}
          description={t(
            "BlackHole, Loopback, Zoom and Teams devices carry app audio, not your voice. Flow only uses them if you rank them."
          )}
          control={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setShowOther((value) => !value)}
            >
              {showOther ? t("Hide other devices") : t("Show other devices")}
            </Button>
          }
        />
      ) : null}
      {error ? (
        <p className="px-5 py-3 text-small text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </SettingsSection>
  );
}

function IconButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: typeof ArrowUp01Icon;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30"
    >
      <HugeiconsIcon icon={icon} className="size-3.5" />
    </button>
  );
}
