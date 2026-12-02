import { useEffect, useRef, useState } from "react";
import { isPosterSpec, type PosterSpec } from "@shared/year-in-review";
import { Poster } from "./poster";
import "../year-in-review.css";

/**
 * The offscreen poster window (`?overlay=year-in-review-poster`): draws one poster at the window's full
 * 1080×1920, waits for fonts and images, then tells the main process to capture it.
 */
export function PosterCapture() {
  const [spec, setSpec] = useState<PosterSpec | null>(null);
  const [imageDone, setImageDone] = useState(false);
  const told = useRef(false);

  useEffect(() => {
    document.documentElement.style.background = "#0d0d0d";
    document.body.style.background = "#0d0d0d";
    document.body.style.margin = "0";
    document.body.style.overflow = "hidden";
    void window.collabute.yearInReview.posterSpec().then((value) => {
      if (isPosterSpec(value)) setSpec(value);
    });
  }, []);

  const needsImage = spec?.chapter !== "apps";
  useEffect(() => {
    if (!spec || (needsImage && !imageDone) || told.current) return;
    told.current = true;
    void (async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images).map((image) =>
          image.complete ? undefined : image.decode().catch(() => undefined)
        )
      );
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );
      await window.collabute.yearInReview.posterReady();
    })();
  }, [spec, imageDone, needsImage]);

  if (!spec) return null;
  return <Poster spec={spec} capture onImageLoad={() => setImageDone(true)} />;
}
