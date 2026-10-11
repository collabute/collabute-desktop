import { useEffect, useState, type CSSProperties } from "react";
import dawn from "@renderer/assets/home/home-dawn.webp";
import morning from "@renderer/assets/home/home-morning.webp";
import afternoon from "@renderer/assets/home/home-afternoon.webp";
import evening from "@renderer/assets/home/home-evening.webp";
import night from "@renderer/assets/home/home-night.webp";
import { cn } from "@renderer/lib/utils";
import type { DayPhase } from "../lib/day-phase";

interface LandscapeArt {
  src: string;
  /** Ink for text sitting on the sky, picked from the photo. */
  ink: string;
  inkMuted: string;
  position: string;
}

/** One scene, re-lit for each part of the day. */
export const HOME_LANDSCAPES: Record<DayPhase, LandscapeArt> = {
  dawn: {
    src: dawn,
    ink: "#3d3446",
    inkMuted: "rgb(61 52 70 / 0.74)",
    position: "50% 74%",
  },
  morning: {
    src: morning,
    ink: "#1d2b3f",
    inkMuted: "rgb(29 43 63 / 0.72)",
    position: "50% 68%",
  },
  afternoon: {
    src: afternoon,
    ink: "#3d3446",
    inkMuted: "rgb(61 52 70 / 0.74)",
    position: "50% 68%",
  },
  evening: {
    src: evening,
    ink: "#3d3446",
    inkMuted: "rgb(61 52 70 / 0.76)",
    position: "50% 66%",
  },
  night: {
    src: night,
    ink: "#efe8f2",
    inkMuted: "rgb(239 232 242 / 0.74)",
    position: "50% 70%",
  },
};

export function landscapeInkStyle(phase: DayPhase): CSSProperties {
  const art = HOME_LANDSCAPES[phase];
  return {
    "--hero-ink": art.ink,
    "--hero-ink-muted": art.inkMuted,
    /** Text on a button filled with the ink colour. */
    "--hero-on-ink": phase === "night" ? "#0d0d0d" : "#f6efe6",
  } as CSSProperties;
}

const FADE_MS = 1800;
/** Scenes already decoded this session show instantly when Home remounts. */
const decodedScenes = new Set<DayPhase>();

/**
 * Full-bleed photo behind the Home greeting. When the phase changes the new
 * scene fades in over the old one, so leaving the app open shows the day pass.
 */
export function HomeLandscape({
  phase,
  className,
  fade = true,
}: {
  phase: DayPhase;
  className?: string;
  /** Melt the bottom of the scene into the page. */
  fade?: boolean;
}) {
  const [layers, setLayers] = useState<DayPhase[]>([phase]);
  const [loaded, setLoaded] = useState<Partial<Record<DayPhase, boolean>>>(() =>
    decodedScenes.has(phase) ? { [phase]: true } : {}
  );

  useEffect(() => {
    setLayers((current) =>
      current[current.length - 1] === phase
        ? current
        : [...current.slice(-1), phase]
    );
  }, [phase]);

  const top = layers[layers.length - 1];
  useEffect(() => {
    if (layers.length < 2 || !loaded[top]) return;
    const timer = setTimeout(() => setLayers([top]), FADE_MS);
    return () => clearTimeout(timer);
  }, [layers.length, loaded, top]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none select-none",
        fade && "home-landscape",
        className
      )}
    >
      {layers.map((layer, index) => {
        const art = HOME_LANDSCAPES[layer];
        const isTop = index === layers.length - 1;
        return (
          <img
            key={layer}
            src={art.src}
            alt=""
            draggable={false}
            decoding="async"
            onLoad={() => {
              decodedScenes.add(layer);
              setLoaded((current) =>
                current[layer] ? current : { ...current, [layer]: true }
              );
            }}
            className="home-landscape-image absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: art.position,
              opacity: !isTop || loaded[layer] ? 1 : 0,
            }}
          />
        );
      })}
    </div>
  );
}
