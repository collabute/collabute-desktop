import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type {
  PosterSpec,
  YearInReviewShareAction,
} from "@shared/year-in-review";
import { t } from "@renderer/lib/i18n";
import { rich } from "../lib/rich";
import { Poster } from "./poster";

function Tick() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

/**
 * The glass sheet over the chapter: the 9:16 poster, the three rules the app enforces, and Copy image /
 * Save… / Cancel. The image itself is drawn by the main process at 1080×1920; nothing is uploaded.
 */
export function ShareSheet({
  spec,
  onAction,
  onClose,
}: {
  spec: PosterSpec;
  onAction: (action: YearInReviewShareAction) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState<YearInReviewShareAction | null>(null);
  const copyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    copyRef.current?.focus();
  }, []);

  const run = async (action: YearInReviewShareAction) => {
    setBusy(action);
    try {
      await onAction(action);
    } finally {
      setBusy(null);
    }
  };

  return (
    <motion.div
      className="yir-sheet"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="panel glass"
        role="dialog"
        aria-modal="true"
        aria-labelledby="yir-sheet-title"
      >
        <Poster spec={spec} />
        <div className="side">
          <h2 id="yir-sheet-title">{rich(t("Share this *moment*"))}</h2>
          <div className="fmt">
            <span className="on">{t("Story 9:16")}</span>
          </div>
          <ul>
            <li>
              <Tick />
              {t("Other people's names become initials.")}
            </li>
            <li>
              <Tick />
              {t("Meeting titles are never included.")}
            </li>
            <li>
              <Tick />
              {t("The image is made on your Mac. Nothing is uploaded.")}
            </li>
          </ul>
          <div className="btns">
            <button
              ref={copyRef}
              type="button"
              className="cta"
              disabled={!!busy}
              onClick={() => void run("copy")}
            >
              {busy === "copy" ? t("Making the image…") : t("Copy image")}
            </button>
            <button
              type="button"
              className="cta-text"
              disabled={!!busy}
              onClick={() => void run("save")}
            >
              {t("Save…")}
            </button>
            <button
              type="button"
              className="cta-text"
              disabled={!!busy}
              onClick={onClose}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
