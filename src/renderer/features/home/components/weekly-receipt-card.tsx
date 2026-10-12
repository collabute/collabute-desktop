import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Copy01Icon,
  Download01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { useWeeklyReceipt } from "../hooks/use-weekly-receipt";
import {
  shouldShowWeeklyReceipt,
  WEEKLY_RECEIPT_DISMISSED_KEY,
  WEEKLY_RECEIPT_PREVIEW_KEY,
  weekKey,
  type WeeklyReceipt,
} from "../lib/weekly-receipt";
import {
  renderWeeklyReceiptImage,
  splitDuration,
} from "../lib/weekly-receipt-image";

const readStorage = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

type ExportState = "idle" | "saved" | "copied" | "error";

const canCopyImage = () =>
  typeof ClipboardItem !== "undefined" && Boolean(navigator.clipboard?.write);

/**
 * "Your week, given back." A Friday receipt on Home, counted from this week's
 * meetings, their trails and routine runs. Hidden for the rest of the week
 * once dismissed; exportable as a PNG.
 */
export function WeeklyReceiptCard({
  now,
  name,
  className,
  style,
}: {
  now: Date;
  /** First name for the receipt's header. */
  name?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const [dismissedWeek, setDismissedWeek] = useState(() =>
    readStorage(WEEKLY_RECEIPT_DISMISSED_KEY)
  );
  const visible = shouldShowWeeklyReceipt({
    now,
    dismissedWeek,
    preview: readStorage(WEEKLY_RECEIPT_PREVIEW_KEY) === "1",
  });
  const { receipt } = useWeeklyReceipt({ now, enabled: visible });
  const [exportState, setExportState] = useState<ExportState>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  if (!visible || !receipt?.hasActivity) return null;

  const flash = (state: ExportState) => {
    setExportState(state);
    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setExportState("idle"), 2400);
  };

  const dismiss = () => {
    const key = weekKey(now);
    try {
      window.localStorage.setItem(WEEKLY_RECEIPT_DISMISSED_KEY, key);
    } catch {
      // Still hide for this session.
    }
    setDismissedWeek(key);
  };

  const save = async () => {
    try {
      const blob = await renderWeeklyReceiptImage(receipt, { name });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `collabute-week-${receipt.weekKey}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      flash("saved");
    } catch {
      flash("error");
    }
  };

  const copy = async () => {
    try {
      const blob = await renderWeeklyReceiptImage(receipt, { name });
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      flash("copied");
    } catch {
      flash("error");
    }
  };

  return (
    <section
      aria-labelledby="weekly-receipt-title"
      className={cn("rounded-[22px] border border-border bg-card", className)}
      style={style}
    >
      <div className="grid grid-cols-1 gap-8 p-6 @[720px]/home:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] @[720px]/home:gap-10 @[720px]/home:p-8">
        <div className="flex min-w-0 flex-col @[720px]/home:justify-center">
          <p className="text-eyebrow">
            {now.toLocaleDateString(getIntlLocale(), { weekday: "long" })} ·{" "}
            {receipt.range}
          </p>
          <h2
            id="weekly-receipt-title"
            className="font-display mt-3 text-[34px] leading-[1.02] tracking-[-0.03em] text-foreground"
          >
            {t("Your week,")}
            <em className="block font-light italic">{t("given back.")}</em>
          </h2>
          <p className="mt-3 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
            {t(
              "What Collabute picked up for you since Monday. Counted from your meetings and routines, not estimated."
            )}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-2">
            <ReceiptButton
              onClick={() => void save()}
              icon={Download01Icon}
              done={exportState === "saved"}
              label={t("Save image")}
              doneLabel={t("Saved")}
            />
            {canCopyImage() ? (
              <ReceiptButton
                onClick={() => void copy()}
                icon={Copy01Icon}
                done={exportState === "copied"}
                label={t("Copy image")}
                doneLabel={t("Copied")}
              />
            ) : null}
            <button
              type="button"
              onClick={dismiss}
              className="h-8 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground outline-none transition-colors duration-[var(--motion-fast)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {t("Hide until next week")}
            </button>
          </div>
          <p
            role="status"
            className="mt-2 min-h-5 text-meta text-muted-foreground"
          >
            {exportState === "error"
              ? t("Couldn’t make the image. Try again.")
              : exportState === "saved"
                ? t("Saved as an image.")
                : exportState === "copied"
                  ? t("Copied. Paste it anywhere.")
                  : ""}
          </p>
        </div>

        <ReceiptPaper receipt={receipt} name={name} />
      </div>
    </section>
  );
}

function ReceiptButton({
  onClick,
  icon,
  done,
  label,
  doneLabel,
}: {
  onClick: () => void;
  icon: typeof Download01Icon;
  done: boolean;
  label: string;
  doneLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3.5 text-[12.5px] font-medium text-foreground outline-none transition-colors duration-[var(--motion-fast)] hover:border-foreground/25 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      {done ? (
        <HugeiconsIcon
          key="done"
          icon={Tick02Icon}
          size={14}
          className="animate-landed text-[var(--tone-mint)]"
        />
      ) : (
        <HugeiconsIcon key="idle" icon={icon} size={14} />
      )}
      {done ? doneLabel : label}
    </button>
  );
}

/** Pearl paper in both themes, after collabute.ai's receipt. */
function ReceiptPaper({
  receipt,
  name,
}: {
  receipt: WeeklyReceipt;
  name?: string;
}) {
  const duration = splitDuration(receipt.recordedMinutes);
  return (
    <div className="mx-auto w-full max-w-[20rem] pb-3">
      <article
        aria-label={t("Receipt for {range}", { range: receipt.range })}
        className="weekly-receipt relative bg-[#efe8f2] px-6 pb-7 pt-8 font-mono text-[12.5px] tracking-[-0.01em] text-[#2b2333] shadow-elevated"
      >
        <header className="text-center">
          <p className="ps-[0.32em] text-small font-bold tracking-[0.32em]">
            COLLABUTE
          </p>
          <p className="mt-1.5 text-caption text-[#7a6f85]">
            {[name, receipt.range].filter(Boolean).join(" · ")}
          </p>
        </header>

        <hr className="my-4 border-0 border-t-[1.5px] border-dashed border-t-[rgb(43_35_51/0.32)]" />

        <ol>
          {receipt.lines.map((line, index) => (
            <li
              key={line.id}
              className="home-rise flex items-baseline gap-2 py-[5px]"
              style={
                {
                  "--home-rise-delay": `${240 + index * 90}ms`,
                } as CSSProperties
              }
            >
              <span>{line.label}</span>
              <span
                aria-hidden="true"
                className="min-w-3 flex-1 -translate-y-[3px] border-b-[1.5px] border-dotted border-b-[rgb(43_35_51/0.35)]"
              />
              <span className="tabular-nums">
                {line.count.toLocaleString(getIntlLocale())}
              </span>
            </li>
          ))}
        </ol>

        <hr className="my-4 border-0 border-t-[1.5px] border-dashed border-t-[rgb(43_35_51/0.32)]" />

        <p className="flex items-baseline justify-between gap-3">
          <span className="font-bold tracking-[0.16em] rtl:tracking-normal">
            {t("RECORDED")}
          </span>
          <span className="font-display text-[36px] font-medium leading-none tracking-[-0.04em]">
            {duration.map((part, index) => (
              <span key={part.unit} className={index > 0 ? "ms-2" : undefined}>
                {part.value}
                <small className="ms-[0.08em] text-[0.44em] font-normal italic tracking-[-0.01em]">
                  {part.unit}
                </small>
              </span>
            ))}
          </span>
        </p>

        <p className="mt-5 text-center text-caption text-[#7a6f85]">
          {t("Counted, not estimated.")}
        </p>
        <div
          aria-hidden="true"
          className="mt-3 h-8 bg-[repeating-linear-gradient(to_right,#2b2333_0_2px,transparent_2px_5px,#2b2333_5px_6px,transparent_6px_10px,#2b2333_10px_13px,transparent_13px_16px)]"
        />
      </article>
    </div>
  );
}
