import { getIntlLocale, t } from "@renderer/lib/i18n";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { MEETING_DETAIL_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { useTheme } from "@renderer/lib/theme/theme-provider";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Textarea } from "@renderer/components/ui/textarea";
import type { MeetingPrepReport } from "@shared/types";

export const PREP_CARD_CLASS =
  "rounded-md bg-background px-3 py-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--border)_28%,transparent)]";

const MIN_SELECTION_LENGTH = 8;
/** Matches the meeting-service answer limit. */
const MAX_ANSWER_LENGTH = 2_000;

interface SelectionState {
  text: string;
  top: number;
  left: number;
}

export interface PrepRegenerateAction {
  run: () => void;
  isPending: boolean;
  error: string | null;
}

const preparedTimeFormat = new Intl.DateTimeFormat(getIntlLocale(), {
  hour: "numeric",
  minute: "2-digit",
});

export function MeetingPrepNote({
  report,
  onAsk,
  onAnswer,
  onOpenSource,
  regenerate,
  defaultCollapsed = false,
}: {
  report: MeetingPrepReport;
  onAsk: (selection: string) => void;
  onAnswer: (answer: string) => Promise<void>;
  onOpenSource?: (meetingId: string) => void;
  /** Null once the meeting is over. */
  regenerate: PrepRegenerateAction | null;
  /** Used when this device has no saved collapse choice for the report. */
  defaultCollapsed?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(() =>
    readCollapsed(report.id, defaultCollapsed)
  );
  const [noted, setNoted] = useState(false);
  const isQuestion = report.mode === "question";
  const sentence = report.imessage.trim();
  const note = report.note.trim();
  const sources = report.sources ?? [];
  if (isQuestion && !sentence) return null;
  if (!isQuestion && !note) return null;

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(collapsedKey(report.id), next ? "1" : "0");
      } catch {
        // Preference stays in memory when storage is blocked.
      }
      return next;
    });
  };

  return (
    <div className="mb-5">
      <div
        ref={containerRef}
        className={cn("relative overflow-hidden", PREP_CARD_CLASS)}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--accent)_6%,transparent),transparent)]"
        />
        <div className="relative">
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <span>
              Before this meeting · Prepared{" "}
              {preparedTimeFormat.format(new Date(report.createdAt))} ·{" "}
              {deliveryLabel(report)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="ms-auto"
              onClick={toggleCollapsed}
              aria-expanded={!collapsed}
            >
              {collapsed ? "Show" : "Hide"}
            </Button>
            {regenerate ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={regenerate.run}
                disabled={regenerate.isPending}
              >
                {regenerate.isPending ? "Regenerating…" : "Regenerate"}
              </Button>
            ) : null}
          </div>
          {collapsed ? null : (
            <>
              <PrepSubjects subjects={report.subjects} />
              <p className="mb-2 text-xs text-muted-foreground">
                {t("Select text to ask")}
              </p>
              {regenerate?.error ? (
                <InlineNotice tone="error" className="mb-2">
                  {regenerate.error}
                </InlineNotice>
              ) : null}
              {isQuestion ? (
                <>
                  <p className="text-[15px] leading-7 text-foreground">
                    {sentence}
                  </p>
                  <PrepAnswer report={report} onSave={onAnswer} />
                </>
              ) : (
                <article
                  className={cn(
                    "prose prose-neutral prose-sm max-w-none prose-headings:font-medium prose-p:leading-relaxed prose-li:leading-relaxed",
                    resolvedTheme === "dark" && "prose-invert"
                  )}
                >
                  <Streamdown
                    mode="static"
                    plugins={{ code }}
                    linkSafety={STREAMDOWN_LINK_SAFETY}
                  >
                    {note}
                  </Streamdown>
                </article>
              )}
              {sources.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {sources.map((source) => (
                    <li key={source.meetingId}>
                      <button
                        type="button"
                        className="text-muted-foreground underline-offset-2 hover:underline"
                        onClick={() => onOpenSource?.(source.meetingId)}
                      >
                        {source.title}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-3 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={noted}
                  onClick={() => {
                    trackEvent(MEETING_DETAIL_EVENTS.PREP_NOT_USEFUL, {
                      reportId: report.id,
                    });
                    setNoted(true);
                  }}
                >
                  {noted ? "Noted" : t("Not useful")}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      <PrepAskMenu containerRef={containerRef} onAsk={onAsk} />
    </div>
  );
}

function PrepAnswer({
  report,
  onSave,
}: {
  report: MeetingPrepReport;
  onSave: (answer: string) => Promise<void>;
}) {
  const savedAnswer = report.answer?.trim() || null;
  const [draft, setDraft] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (savedAnswer && draft === null) {
    return (
      <div className="mt-3 space-y-1">
        <p className="text-xs text-muted-foreground">
          You said{report.answerSource === "imessage" ? " (from iMessage)" : ""}
        </p>
        <div className="flex items-start gap-2">
          <p className="flex-1 whitespace-pre-wrap text-sm leading-6 text-foreground">
            {savedAnswer}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setDraft(savedAnswer)}
          >
            {t("Edit")}
          </Button>
        </div>
      </div>
    );
  }

  const value = draft ?? "";
  const canSave = value.trim().length > 0 && !isSaving;

  const save = async () => {
    if (!canSave) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSave(value.trim());
      setDraft(null);
    } catch (saveError) {
      setError(cleanIpcErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Textarea
        aria-label={t("Your answer")}
        placeholder={t("Your answer")}
        value={value}
        maxLength={MAX_ANSWER_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void save();
          }
        }}
        className="min-h-16 text-sm"
      />
      {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}
      <div className="flex items-center justify-end gap-2">
        {savedAnswer ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setDraft(null)}
            disabled={isSaving}
          >
            {t("Cancel")}
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={!canSave}>
          {isSaving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

function PrepSubjects({
  subjects,
}: {
  subjects: MeetingPrepReport["subjects"];
}) {
  if (subjects.length === 0) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {subjects.map((subject) =>
        subject.kind === "company" ? (
          <span
            key={`${subject.kind}:${subject.domain ?? subject.label}`}
            title={subject.domain ?? undefined}
            className="inline-flex items-center gap-1"
          >
            <span
              aria-hidden
              className="inline-flex size-4 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-foreground"
            >
              {monogram(subject.label)}
            </span>
            {subject.label}
          </span>
        ) : (
          <span key={`${subject.kind}:${subject.label}`}>{subject.label}</span>
        )
      )}
    </div>
  );
}

function monogram(label: string): string {
  const letter = label.trim().charAt(0).toUpperCase();
  return letter || "?";
}

function deliveryLabel(report: MeetingPrepReport): string {
  if (!report.deliveredAt) return t("Not sent");
  if (report.deliveredVia === "imessage")
    return t("Sent via {app}", { app: "iMessage" });
  if (report.deliveredVia === "slack")
    return t("Sent via {app}", { app: "Slack" });
  if (report.deliveredVia === "teams")
    return t("Sent via {app}", { app: "Teams" });
  return t("Sent");
}

function collapsedKey(reportId: string): string {
  return `prep-note-collapsed:${reportId}`;
}

function readCollapsed(reportId: string, fallback: boolean): boolean {
  try {
    const stored = localStorage.getItem(collapsedKey(reportId));
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    // Static render has no storage.
  }
  return fallback;
}

const ASK_BUTTON_WIDTH = 108;
const ASK_BUTTON_HEIGHT = 32;

function placeAskButton(rect: DOMRect): { top: number; left: number } {
  const margin = 12;
  const left = Math.min(
    Math.max(margin, rect.left),
    Math.max(margin, window.innerWidth - ASK_BUTTON_WIDTH - margin)
  );
  const below = rect.bottom + 8;
  const top =
    below + ASK_BUTTON_HEIGHT > window.innerHeight - margin
      ? Math.max(margin, rect.top - ASK_BUTTON_HEIGHT - 8)
      : below;
  return { top, left };
}

function selectionInside(
  container: HTMLElement
): { text: string; rect: DOMRect } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const text = sel.toString().trim();
  if (text.length < MIN_SELECTION_LENGTH) return null;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  return { text, rect: range.getBoundingClientRect() };
}

function PrepAskMenu({
  containerRef,
  onAsk,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  onAsk: (selection: string) => void;
}) {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectionRef = useRef<SelectionState | null>(null);
  selectionRef.current = selection;
  const clear = useCallback(() => setSelection(null), []);

  const ask = useCallback(() => {
    const current = selectionRef.current;
    if (!current) return;
    onAsk(current.text);
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  }, [onAsk]);

  const captureSelection = useCallback(
    (focusButton: boolean) => {
      const container = containerRef.current;
      const found = container ? selectionInside(container) : null;
      if (!found) {
        setSelection(null);
        return;
      }
      const place = placeAskButton(found.rect);
      setSelection({ text: found.text, ...place });
      if (focusButton) {
        requestAnimationFrame(() => buttonRef.current?.focus());
      }
    },
    [containerRef]
  );

  useEffect(() => {
    const onMouseUp = (event: MouseEvent) => {
      const isInField =
        event.target instanceof Element &&
        event.target.closest("textarea, input, button") !== null;
      if (isInField) return;
      captureSelection(false);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Shift" && !event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("textarea, input") !== null
      ) {
        return;
      }
      captureSelection(true);
    };
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [captureSelection]);

  useEffect(() => {
    if (!selection) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") clear();
    };
    const onScroll = (event: Event) => {
      const container = containerRef.current;
      if (
        container &&
        event.target instanceof Node &&
        container.contains(event.target)
      ) {
        return;
      }
      clear();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [selection, clear, containerRef]);

  if (!selection) return null;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={ask}
      onMouseDown={(event) => event.preventDefault()}
      style={{ top: selection.top, left: selection.left }}
      aria-label={t("Ask agent about this selection")}
      className="fixed z-50 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs font-semibold text-popover-foreground shadow-xl"
    >
      {t("Ask agent")}
    </button>
  );
}
