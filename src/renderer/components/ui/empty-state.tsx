import type { CSSProperties, ElementType } from "react";
import dawn from "@renderer/assets/home/home-dawn.webp";
import night from "@renderer/assets/home/home-night.webp";
import type { IconSvgElement } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";

/** Which part of the Home landscape the tile crops to. */
export type EmptyStateScene = "orb" | "horizon" | "rock" | "field";

/** Focus point (centred in the tile) and zoom, per crop. */
const SCENE_CROPS: Record<
  EmptyStateScene,
  { x: string; y: string; zoom: number }
> = {
  orb: { x: "73.3%", y: "72%", zoom: 3.6 },
  horizon: { x: "64%", y: "66%", zoom: 2 },
  rock: { x: "36%", y: "70%", zoom: 2.6 },
  field: { x: "51%", y: "80%", zoom: 2.8 },
};

const SCENES = Object.keys(SCENE_CROPS) as EmptyStateScene[];

/** Same copy, same crop: picks a scene from the title so pages vary. */
export function pickEmptyStateScene(seed: string): EmptyStateScene {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  return SCENES[Math.abs(hash) % SCENES.length];
}

interface EmptyStateProps {
  /**
   * Kept for compatibility. The landscape tile replaced the icon circle, so
   * icons are no longer drawn.
   */
  icon?: ElementType | IconSvgElement;
  title?: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  variant?: "default" | "compact" | "minimal";
  /** Crop of the landscape; picked from the title when left out. */
  scene?: EmptyStateScene;
}

function EmptyStateTile({
  scene,
  className,
}: {
  scene: EmptyStateScene;
  className?: string;
}) {
  const crop = SCENE_CROPS[scene];
  return (
    <span
      aria-hidden="true"
      className={cn("empty-tile block", className)}
      style={
        {
          "--empty-tile-x": crop.x,
          "--empty-tile-y": crop.y,
          "--empty-tile-zoom": crop.zoom,
        } as CSSProperties
      }
    >
      <img
        src={night}
        alt=""
        draggable={false}
        decoding="async"
        className="empty-tile-night"
      />
      <img
        src={dawn}
        alt=""
        draggable={false}
        decoding="async"
        className="empty-tile-paper"
      />
    </span>
  );
}

/**
 * An empty list, said plainly: a small crop of the Home landscape and a serif
 * one-liner (after collabute.ai's FAQ tile). `minimal` stays text only.
 */
export function EmptyState({
  title,
  description,
  action,
  variant = "default",
  scene,
}: EmptyStateProps) {
  if (variant === "minimal") {
    return (
      <div className="py-8 text-center">
        {description && (
          <p className="text-muted-foreground text-sm">{description}</p>
        )}
      </div>
    );
  }

  const tileScene =
    scene ?? pickEmptyStateScene(title ?? description ?? "empty");

  if (variant === "compact") {
    return (
      <div className="flex flex-col items-center px-2 py-4 text-center">
        <EmptyStateTile
          scene={tileScene}
          className="mb-3 h-8 w-12 rounded-[10px]"
        />
        {title && (
          <h3
            className={cn(
              "text-[13px] leading-snug",
              // A lone line reads as a hint; with a description it's a heading.
              description
                ? "mb-1 font-medium text-foreground"
                : "mb-3 text-muted-foreground"
            )}
          >
            {title}
          </h3>
        )}
        {description && (
          <p className="mb-3 text-[12.5px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
        {action && <EmptyStateAction action={action} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center sm:py-16">
      <EmptyStateTile
        scene={tileScene}
        className="mb-5 h-14 w-[84px] rounded-[16px]"
      />
      {title && (
        <h3 className="font-display max-w-[22ch] text-balance text-[21px] leading-[1.15] tracking-[-0.02em] text-foreground">
          {title}
        </h3>
      )}
      {description && (
        <p className="mt-2 max-w-sm text-balance text-[13px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-5">
          <EmptyStateAction action={action} />
        </div>
      )}
    </div>
  );
}

function EmptyStateAction({
  action,
}: {
  action: NonNullable<EmptyStateProps["action"]>;
}) {
  return (
    <button
      type="button"
      onClick={action.onClick}
      className="inline-flex h-8 items-center rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground outline-none transition-colors duration-[var(--motion-fast)] hover:border-foreground/25 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      {action.label}
    </button>
  );
}
