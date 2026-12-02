import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  buildPosterSpec,
  yearInReviewChapters,
  type YearInReviewChapterId,
  type YearInReviewData,
  type YearInReviewShareAction,
} from "@shared/year-in-review";
import { isRtl, t } from "@renderer/lib/i18n";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { YEAR_IN_REVIEW_EVENTS } from "@renderer/lib/analytics/events";
import { cn } from "@renderer/lib/utils";
import {
  CHAPTER_BACKGROUNDS,
  COLLABUTE_LOGO,
  preloadBackgrounds,
} from "../lib/assets";
import { chapterContent, CHAPTER_LOOKS } from "./chapters";
import { Poster } from "./poster";
import { ShareSheet } from "./share-sheet";
import "../year-in-review.css";

/** Seconds per chapter while it plays by itself. */
const CHAPTER_SECONDS = 9;

const pad2 = (n: number) => String(n).padStart(2, "0");

function Icon({ d, fill = false }: { d: string; fill?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={fill ? "currentColor" : "none"}
      stroke={fill ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

const PAUSE = "M6 5h4v14H6zM14 5h4v14h-4z";
const PLAY = "M7 5v14l12-7z";
const LEFT = "M15 18l-6-6 6-6";
const RIGHT = "M9 18l6-6-6-6";

/**
 * "Your 2026 in Collabute": the full-window story. Plays by itself at 9 s a chapter; the right 70% of the
 * window (or →) goes forward, the left 30% (or ←) back, segments jump, Space pauses. Mirrored for
 * right-to-left languages.
 */
export function YearInReviewView({
  data,
  firstName,
  onClose,
}: {
  data: YearInReviewData;
  firstName: string | null;
  onClose: () => void;
}) {
  const chapters = useMemo(() => yearInReviewChapters(data), [data]);
  const count = chapters.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sheet, setSheet] = useState<YearInReviewChapterId | null>(null);
  /** A poster is being made; the sheet stays open until it's done. */
  const [busy, setBusy] = useState<YearInReviewShareAction | null>(null);
  const [titleShown, setTitleShown] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const pausedBeforeSheet = useRef(false);
  const completed = useRef(false);
  const rtl = isRtl();
  const now = useMemo(() => new Date(), []);

  const id = chapters[index]!;
  const look = CHAPTER_LOOKS[id];
  const background = CHAPTER_BACKGROUNDS[id];

  useEffect(() => {
    preloadBackgrounds();
  }, []);

  const go = useCallback(
    (next: number) => {
      setIndex((current) => {
        const clamped = Math.max(0, Math.min(count - 1, next));
        return clamped === current ? current : clamped;
      });
    },
    [count]
  );

  useEffect(() => {
    if (index === count - 1 && !completed.current) {
      completed.current = true;
      trackEvent(YEAR_IN_REVIEW_EVENTS.COMPLETED, {
        chapters: count,
        sample: data.sample === true,
      });
    }
  }, [index, count, data.sample]);

  const say = useCallback((message: string) => setToast(message), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const openSheet = useCallback(
    (chapter: YearInReviewChapterId) => {
      pausedBeforeSheet.current = paused;
      setPaused(true);
      setSheet(chapter);
    },
    [paused]
  );
  const closeSheet = useCallback(() => {
    setSheet(null);
    setPaused(pausedBeforeSheet.current);
  }, []);

  const shareAction = async (action: YearInReviewShareAction) => {
    if (!sheet || busy) return;
    setBusy(action);
    const result = await window.collabute.yearInReview
      .share(sheet, action)
      .catch(() => ({ ok: false, error: "failed" }) as const)
      .finally(() => setBusy(null));
    if (result.ok) {
      trackEvent(YEAR_IN_REVIEW_EVENTS.SHARED, { chapter: sheet, action });
      closeSheet();
      say(action === "copy" ? t("Copied. Paste it anywhere.") : t("Saved."));
    } else if (result.error !== "canceled") {
      say(t("Couldn't make the image. Try again."));
    }
  };

  // Keys: ← → move (mirrored in RTL), Space pauses, Escape closes the sheet, then the story.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (sheet) {
        if (event.key === "Escape" && !busy) closeSheet();
        return;
      }
      const forward = rtl ? "ArrowLeft" : "ArrowRight";
      const back = rtl ? "ArrowRight" : "ArrowLeft";
      if (event.key === forward) go(index + 1);
      else if (event.key === back) go(index - 1);
      else if (event.key === "Escape") onClose();
      else if (event.key === " ") {
        // On a focused control, Space presses it; pausing is for everywhere else.
        const target = event.target as HTMLElement | null;
        if (
          target?.closest("button, a, input, textarea, select, [role='button']")
        ) {
          return;
        }
        event.preventDefault();
        setPaused((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet, busy, closeSheet, go, index, onClose, rtl]);

  const onStageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, .glass, .yir-sheet, .listen")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const fromStart = rtl
      ? rect.right - event.clientX
      : event.clientX - rect.left;
    go(fromStart < rect.width * 0.3 ? index - 1 : index + 1);
  };

  const finaleSpec = useMemo(() => buildPosterSpec("finale", data)!, [data]);
  const sheetSpec = sheet ? (buildPosterSpec(sheet, data) ?? finaleSpec) : null;

  const content = chapterContent(id, {
    data,
    firstName,
    now,
    begin: () => go(1),
    skipToEnd: () => go(count - 1),
    watchAgain: () => {
      setPaused(false);
      go(0);
    },
    share: () => openSheet("finale"),
    titleShown,
    showTitle: () => {
      setTitleShown(true);
      setPaused(true);
    },
    finalePoster: <Poster spec={finaleSpec} />,
  });

  return (
    <div
      className={cn("yir", paused && "paused")}
      role="dialog"
      aria-modal="true"
      aria-label={t("Your 2026 in Collabute")}
    >
      <div
        className="yir-stage"
        onClick={onStageClick}
        aria-label={t("Chapter {current} of {total}", {
          current: index + 1,
          total: count,
        })}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={id}
            className={cn("yir-bg", !background && "glow")}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          >
            {background ? (
              <img src={background} alt="" style={look.zoom} />
            ) : null}
          </motion.div>
        </AnimatePresence>
        <div
          className="yir-scrim"
          style={
            { "--top": look.top, "--bottom": look.bottom } as CSSProperties
          }
        />
        <div key={`extra-${id}`}>{content.extra}</div>
        <div className="yir-drag" aria-hidden="true" />

        <div className="yir-layer" data-tone={look.tone}>
          <div className="yir-topbar">
            <div className="yir-pill">
              <img src={COLLABUTE_LOGO} alt="" />
              <span className="brand">Collabute</span>
              <span className="sep" />
              <span className="chap">
                {t("Your 2026 · {current}/{total}", {
                  current: pad2(index + 1),
                  total: pad2(count),
                })}
              </span>
            </div>
            <button
              type="button"
              className="yir-pill round"
              onClick={onClose}
              aria-label={t("Close")}
            >
              <Icon d="M6 6l12 12M18 6L6 18" />
            </button>
          </div>

          <div className="yir-copy" key={`copy-${id}`}>
            <h2 className="yir-title arrive">{content.title}</h2>
            {content.lede ? (
              <p className="yir-lede arrive d1">{content.lede}</p>
            ) : null}
            {content.after}
          </div>

          <div className="yir-data" key={`data-${id}`}>
            {content.panel}
          </div>

          <div className="yir-controls">
            <button
              type="button"
              className="cbtn prevnext"
              aria-label={t("Previous")}
              disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              <Icon d={rtl ? RIGHT : LEFT} />
            </button>
            <div className="yir-segs">
              {chapters.map((chapter, i) => (
                <button
                  type="button"
                  key={i === index ? `${chapter}-on-${index}` : chapter}
                  className={cn(
                    "seg",
                    i < index && "done",
                    i === index && "on"
                  )}
                  style={{ "--dur": `${CHAPTER_SECONDS}s` } as CSSProperties}
                  aria-label={t("Chapter {current}", { current: i + 1 })}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => go(i)}
                >
                  <i
                    onAnimationEnd={
                      i === index
                        ? () => {
                            if (index < count - 1) go(index + 1);
                          }
                        : undefined
                    }
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              className="cbtn prevnext"
              aria-label={t("Next")}
              disabled={index === count - 1}
              onClick={() => go(index + 1)}
            >
              <Icon d={rtl ? LEFT : RIGHT} />
            </button>
            <button
              type="button"
              className="cbtn"
              aria-label={paused ? t("Play") : t("Pause")}
              onClick={() => setPaused((value) => !value)}
            >
              <Icon d={paused ? PLAY : PAUSE} fill />
            </button>
            <span className="vsep" />
            <button
              type="button"
              className="share"
              onClick={() => openSheet(id)}
            >
              <Icon d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
              <span>{t("Share")}</span>
            </button>
          </div>
        </div>

        <AnimatePresence>
          {sheet && sheetSpec ? (
            <ShareSheet
              key="sheet"
              spec={sheetSpec}
              busy={busy}
              onAction={shareAction}
              onClose={closeSheet}
            />
          ) : null}
        </AnimatePresence>
        {toast ? (
          <div className="yir-toast" role="status">
            {toast}
          </div>
        ) : null}
      </div>
    </div>
  );
}
