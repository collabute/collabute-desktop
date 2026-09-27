import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import type { MeetingPrepReport } from "@shared/types";

const MIN_SELECTION_LENGTH = 8;

interface SelectionState {
  text: string;
  top: number;
  left: number;
}

export function companyLogoUrl(domain: string): string | null {
  if (!/^[a-z0-9.-]+$/i.test(domain)) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

export function MeetingPrepNote({
  report,
  onAsk,
}: {
  report: MeetingPrepReport;
  onAsk: (selection: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isQuestion = report.mode === "question";
  const sentence = report.imessage.trim();
  const note = report.note.trim();
  if (isQuestion && !sentence) return null;
  if (!isQuestion && !note) return null;

  return (
    <div className="mb-5">
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-md bg-background px-3 py-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--border)_28%,transparent)]"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--accent)_6%,transparent),transparent)]"
        />
        {isQuestion ? (
          <p className="relative text-[15px] leading-7 text-foreground">
            {sentence}
          </p>
        ) : (
          <div className="relative">
            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span>Before this meeting</span>
              <CompanyLogos subjects={report.subjects} />
            </div>
            <article className="prose prose-invert prose-neutral prose-sm max-w-none prose-headings:font-medium prose-p:leading-relaxed prose-li:leading-relaxed">
              <Streamdown
                mode="static"
                plugins={{ code }}
                linkSafety={STREAMDOWN_LINK_SAFETY}
              >
                {note}
              </Streamdown>
            </article>
          </div>
        )}
      </div>
      <PrepAskMenu containerRef={containerRef} onAsk={onAsk} />
    </div>
  );
}

function CompanyLogos({
  subjects,
}: {
  subjects: MeetingPrepReport["subjects"];
}) {
  const logos = subjects.flatMap((subject) => {
    if (!subject.domain) return [];
    const src = companyLogoUrl(subject.domain);
    if (!src) return [];
    return [{ src, label: subject.label, domain: subject.domain }];
  });
  if (logos.length === 0) return null;

  return (
    <span className="inline-flex items-center gap-1">
      {logos.map((logo) => (
        <CompanyLogo key={logo.domain} src={logo.src} label={logo.label} />
      ))}
    </span>
  );
}

function CompanyLogo({
  src,
  label,
}: {
  src: string;
  label: string;
}) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      src={src}
      alt={label}
      width={16}
      height={16}
      className="size-4 rounded-full"
      onError={() => setHidden(true)}
    />
  );
}

function PrepAskMenu({
  containerRef,
  onAsk,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  onAsk: (selection: string) => void;
}) {
  const [selection, setSelection] = useState<SelectionState | null>(null);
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

  useEffect(() => {
    const onMouseUp = () => {
      const container = containerRef.current;
      const sel = window.getSelection();
      if (!container || !sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelection(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < MIN_SELECTION_LENGTH) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      setSelection({
        text,
        top: rect.bottom + 8,
        left: Math.max(12, rect.left),
      });
    };
    document.addEventListener("mouseup", onMouseUp);
    return () => document.removeEventListener("mouseup", onMouseUp);
  }, [containerRef]);

  useEffect(() => {
    if (!selection) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") clear();
    };
    const onScroll = () => clear();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [selection, clear]);

  if (!selection) return null;

  return (
    <button
      type="button"
      onClick={ask}
      onMouseDown={(event) => event.preventDefault()}
      style={{ top: selection.top, left: selection.left }}
      className="fixed z-50 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs font-semibold text-popover-foreground shadow-xl"
    >
      Ask agent
    </button>
  );
}
