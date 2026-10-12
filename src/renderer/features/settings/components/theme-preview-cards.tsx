import type { ThemeMode } from "@renderer/lib/theme/theme-provider";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";

/**
 * Night, Paper and Match system as small pictures of the app, so the choice
 * reads at a glance. Colors are fixed: each card shows its own theme whatever
 * the app is in now.
 */

const PALETTES = {
  night: {
    page: "#0d0c10",
    card: "#16151a",
    ink: "#f6efe6",
    bar: "#2b2930",
    accent: "#b4a5f5",
  },
  paper: {
    page: "#ebe5ee",
    card: "#fbf9fc",
    ink: "#2b2333",
    bar: "#e2dbe6",
    accent: "#6b3fa0",
  },
} as const;

function Greeting({
  palette,
}: {
  palette: (typeof PALETTES)[keyof typeof PALETTES];
}) {
  return (
    <div className="flex h-full" style={{ background: palette.page }}>
      <div className="w-[28%]" style={{ background: palette.page }} />
      <div
        className="flex-1 px-4 pt-3.5"
        style={{ background: palette.card, color: palette.ink }}
      >
        <p className="font-display text-[17px] leading-[1.05] tracking-[-0.02em]">
          {t("Good morning.")}
        </p>
        <p className="font-display text-[15px] italic leading-[1.1]">
          {t("Here’s what moved.")}
        </p>
        <span
          className="mt-3 block h-[5px] w-[78%] rounded-full"
          style={{ background: palette.bar }}
        />
        <span
          className="mt-2 block h-[5px] w-[42%] rounded-full"
          style={{ background: palette.accent, opacity: 0.8 }}
        />
      </div>
    </div>
  );
}

function SystemArt() {
  return (
    <div className="grid h-full grid-cols-2">
      {[PALETTES.paper, PALETTES.night].map((palette) => (
        <div
          key={palette.card}
          className="grid place-items-center font-display text-[30px] tracking-[-0.02em]"
          style={{ background: palette.card, color: palette.ink }}
        >
          Aa
        </div>
      ))}
    </div>
  );
}

export interface ThemeChoice {
  id: ThemeMode;
  label: string;
}

export function ThemePreviewCards({
  choices,
  value,
  onChange,
}: {
  choices: ThemeChoice[];
  value: ThemeMode;
  onChange: (mode: ThemeMode) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={t("Theme")}
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {choices.map((choice) => {
        const selected = value === choice.id;
        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(choice.id)}
            className={cn(
              "group overflow-hidden rounded-[16px] border text-start transition-[border-color,box-shadow]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
              selected
                ? "border-lavender/70 shadow-[0_0_0_3px_color-mix(in_srgb,var(--lavender)_18%,transparent)]"
                : "border-border hover:border-foreground/25"
            )}
          >
            <div
              aria-hidden="true"
              className="h-[104px] border-b border-border"
            >
              {choice.id === "system" ? (
                <SystemArt />
              ) : (
                <Greeting
                  palette={
                    choice.id === "dark" ? PALETTES.night : PALETTES.paper
                  }
                />
              )}
            </div>
            <div className="flex h-11 items-center justify-between px-3.5">
              <span className="text-[14px] text-foreground">
                {choice.label}
              </span>
              {selected ? (
                <span className="rounded-full bg-lavender/15 px-2 py-0.5 text-micro font-semibold uppercase tracking-[0.12em] text-lavender">
                  {t("On")}
                </span>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}
