import { useCallback, useEffect, useRef, useState } from "react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { Card, CardContent } from "@renderer/components/ui/card";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import {
  parseDictationHistory,
  type DictationHistoryEntry,
} from "@shared/dictation-history";
import type { DictationAllowance } from "@shared/dictation-allowance";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
  isModifierKey,
  modifierFromKey,
  shortcutFromCapture,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import { isMacPlatform } from "@renderer/lib/platform";

function formatDictationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DictationSettings() {
  const isMac = isMacPlatform();
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<DictationHistoryEntry[]>([]);
  const [allowance, setAllowance] = useState<DictationAllowance | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!isMac) return;
    let active = true;
    void window.collabute.dictation.getShortcut().then((stored) => {
      if (active) setShortcut(stored);
    });
    void window.collabute.dictation.getHistory().then((entries) => {
      if (active) setHistory(parseDictationHistory(entries));
    });
    const unsubscribe = window.collabute.dictation.onHistory((entries) => {
      if (active) setHistory(entries);
    });
    void window.collabute.dictation.getAllowance().then((stored) => {
      if (active) setAllowance(stored);
    });
    const unsubscribeAllowance = window.collabute.dictation.onAllowance((next) => {
      if (active) setAllowance(next);
    });
    return () => {
      active = false;
      unsubscribe();
      unsubscribeAllowance();
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, [isMac]);

  const copyEntry = useCallback(async (entry: DictationHistoryEntry) => {
    await window.collabute.clipboard.writeText(entry.text);
    setCopiedId(entry.id);
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopiedId(null), 1500);
  }, []);

  const save = useCallback(async (next: DictationShortcut) => {
    setSaving(true);
    setError(null);
    const result = await window.collabute.dictation.setShortcut(next);
    setShortcut(result.shortcut);
    setSaving(false);
    if (!result.success) {
      setError(result.error ?? "That shortcut could not be used.");
      return;
    }
    setCapturing(false);
  }, []);

  useEffect(() => {
    if (!capturing) return;

    void window.collabute.dictation.beginCapture();
    let committed = false;

    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (event.key === "Escape") {
        setCapturing(false);
        setError(null);
        return;
      }
      if (isModifierKey(event.key)) return;

      const result = shortcutFromCapture({
        key: event.key,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      committed = true;
      void save(result.shortcut);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (committed || !isModifierKey(event.key)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      void save({ kind: "modifier", modifier: modifierFromKey(event.key) });
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      void window.collabute.dictation.endCapture();
    };
  }, [capturing, save]);

  if (!isMac) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-foreground">Dictation</h2>
        <p className="text-sm text-muted-foreground">
          System-wide dictation is available on Mac.
        </p>
      </div>
    );
  }

  const keys = dictationShortcutParts(shortcut);
  const detail = capturing
    ? "Press a shortcut. Escape cancels."
    : shortcut.kind === "modifier"
      ? "Double-tap to start. Tap once to finish."
      : "Press to start. Press again to finish.";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Dictation</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Speak into the field where your cursor is.
        </p>
        {allowance?.limited && allowance.limit != null ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {allowance.used.toLocaleString()} / {allowance.limit.toLocaleString()} words this month
          </p>
        ) : null}
      </div>

      <Card className="border-border py-0">
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">Shortcut</div>
              <p className="mt-0.5 text-xs text-muted-foreground" role="status">
                {detail}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div
                className="flex gap-1"
                aria-label={`Current shortcut ${keys.join(" ")}`}
              >
                {keys.map((key) => (
                  <kbd
                    key={key}
                    className="min-w-7 rounded-[6px] border border-border bg-muted/50 px-1.5 py-1 text-center text-xs"
                  >
                    {key}
                  </kbd>
                ))}
              </div>
              <Button
                type="button"
                variant={capturing ? "secondary" : "outline"}
                size="sm"
                disabled={saving}
                onClick={() => {
                  setError(null);
                  setCapturing((current) => !current);
                }}
              >
                {capturing ? "Cancel" : "Change shortcut"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving || capturing}
                onClick={() => {
                  void save(DEFAULT_DICTATION_SHORTCUT);
                }}
              >
                Reset
              </Button>
            </div>
          </div>
          {error ? (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-border py-0">
        <CardContent className="p-4">
          <div className="text-sm font-medium text-foreground">Recent</div>
          {history.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">Nothing dictated yet.</p>
          ) : (
            <ul className="mt-3 flex flex-col">
              {history.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-4 border-t border-border py-3 first:border-t-0 first:pt-0"
                >
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm text-foreground">{entry.text}</p>
                    {formatDictationTime(entry.createdAt) ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDictationTime(entry.createdAt)}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label={copiedId === entry.id ? "Copied" : "Copy"}
                    title={copiedId === entry.id ? "Copied" : "Copy"}
                    className="group/copy flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-[color,background-color,transform] duration-200 ease-out hover:-translate-y-px hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:translate-y-0 active:scale-95"
                    onClick={() => {
                      void copyEntry(entry);
                    }}
                  >
                    <span className="relative grid h-3.5 w-3.5 place-items-center">
                      <HugeiconsIcon
                        icon={Copy01Icon}
                        className={cn(
                          "col-start-1 row-start-1 h-3.5 w-3.5 transition-all duration-200 ease-out",
                          copiedId === entry.id
                            ? "scale-75 opacity-0"
                            : "scale-100 opacity-100 group-hover/copy:scale-110"
                        )}
                      />
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        className={cn(
                          "col-start-1 row-start-1 h-3.5 w-3.5 transition-all duration-200 ease-out",
                          copiedId === entry.id
                            ? "scale-100 opacity-100"
                            : "scale-75 opacity-0"
                        )}
                      />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
