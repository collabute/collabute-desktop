import type { ReactNode } from "react";
import type {
  PosterSpec,
  PosterStat,
  YearInReviewPersona,
} from "@shared/year-in-review";
import { formatNumber, t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { CHAPTER_BACKGROUNDS, COLLABUTE_LOGO } from "../lib/assets";
import {
  formatCompact,
  formatDuration,
  formatPercent,
  monthName,
} from "../lib/format";
import { rich } from "../lib/rich";

export function personaName(persona: YearInReviewPersona): string {
  switch (persona) {
    case "listener":
      return t("The Listener");
    case "collaborator":
      return t("The Collaborator");
    case "driver":
      return t("The Driver");
  }
}

/** The poster's first-person headline. */
function posterTitle(spec: PosterSpec): ReactNode {
  const h = spec.headline;
  switch (spec.chapter) {
    case "opening":
      return rich(t("My year, *played back.*"));
    case "hours":
      return rich(t("{hours} hours *in the room.*", { hours: h.hours ?? 0 }));
    case "peak":
      return rich(
        t("My year peaked in *{month}.*", { month: monthName(h.month ?? 0) })
      );
    case "longest":
      return rich(
        t("My longest meeting: *{duration}.*", {
          duration: formatDuration(h.minutes ?? 0, "narrow"),
        })
      );
    case "people":
      return rich(t("The people who *shaped* my year."));
    case "newfaces":
      return rich(
        t("{people} people. *{count}* of them new.", {
          people: h.people ?? 0,
          count: h.newPeople ?? 0,
        })
      );
    case "listen":
      return rich(
        t("I'm *{persona}.*", {
          persona: personaName(h.persona ?? "collaborator"),
        })
      );
    case "actions":
      return rich(
        t("{count} things *followed through.*", { count: h.actions ?? 0 })
      );
    case "flow":
      return rich(
        t("{count} words. *No typing.*", { count: formatNumber(h.words ?? 0) })
      );
    case "streak":
      return rich(t("{count} days *in a row.*", { count: h.days ?? 0 }));
    case "apps":
      return rich(t("Most of my words went to *{app}.*", { app: h.app ?? "" }));
    case "finale":
      return rich(t("That was my *{year}.*", { year: "2026" }));
  }
}

function statParts(stat: PosterStat): { value: string; label: string } {
  switch (stat.kind) {
    case "hours":
      return { value: formatNumber(stat.value), label: t("hours in meetings") };
    case "meetings":
      return { value: formatNumber(stat.value), label: t("meetings") };
    case "people":
      return { value: formatNumber(stat.value), label: t("people") };
    case "newPeople":
      return { value: formatNumber(stat.value), label: t("new this year") };
    case "flowWords":
      return { value: formatCompact(stat.value), label: t("words with Flow") };
    case "hoursSaved":
      return { value: formatNumber(stat.value), label: t("hours not typing") };
    case "wpm":
      return { value: formatNumber(stat.value), label: t("words a minute") };
    case "actions":
      return { value: formatNumber(stat.value), label: t("action items") };
    case "actionsPerMeeting":
      return { value: formatNumber(stat.value), label: t("per meeting") };
    case "streak":
      return { value: formatNumber(stat.value), label: t("days in a row") };
    case "bestDayWords":
      return {
        value: formatNumber(stat.value),
        label: t("words on my best day"),
      };
    case "busiestMonth":
      return {
        value: monthName(stat.value, "short"),
        label: t("busiest month"),
      };
    case "peakMeetings":
      return {
        value: formatNumber(stat.value),
        label: t("meetings that month"),
      };
    case "longestMinutes":
      return {
        value: formatDuration(stat.value, "narrow"),
        label: t("longest meeting"),
      };
    case "busiestDayMeetings":
      return {
        value: formatNumber(stat.value),
        label: t("meetings on my busiest day"),
      };
    case "topPerson":
      return {
        value: stat.initials,
        label:
          stat.hours > 0
            ? t("my #1, {hours} hours together", { hours: stat.hours })
            : t("my #1"),
      };
    case "persona":
      return {
        value: personaName(stat.value),
        label: t("{percent} of the talking", {
          percent: formatPercent(stat.share * 100),
        }),
      };
    case "appShare":
      return {
        value: formatPercent(stat.value),
        label: t("of my words went to {app}", { app: stat.app }),
      };
  }
}

/**
 * The 9:16 share poster. The same component draws the finale's frame, the share sheet's preview and the
 * 1080×1920 image in the offscreen window, so what people see is what they share. It only ever gets a
 * PosterSpec: numbers and initials, never names, titles or action items.
 */
export function Poster({
  spec,
  capture = false,
  className,
  onImageLoad,
}: {
  spec: PosterSpec;
  capture?: boolean;
  className?: string;
  onImageLoad?: () => void;
}) {
  const background = CHAPTER_BACKGROUNDS[spec.chapter];
  return (
    <div
      className={cn("yir-poster", capture && "capture", className)}
      aria-hidden={!capture}
    >
      {background ? (
        <img
          className="pbg"
          src={background}
          alt=""
          onLoad={onImageLoad}
          onError={onImageLoad}
        />
      ) : (
        <div className="pglow" />
      )}
      <div className="pscrim" />
      <div className="pc">
        <div className="plogo">
          <img src={COLLABUTE_LOGO} alt="" />
          Collabute
        </div>
        <div className="pt">{posterTitle(spec)}</div>
        {spec.stats.length > 0 ? (
          <div className={cn("pstats", spec.columns === 1 && "one")}>
            {spec.stats.map((stat, i) => {
              const { value, label } = statParts(stat);
              return (
                <div key={i}>
                  {/* "M.R." and "34%" keep their own direction in RTL. */}
                  <b>
                    <bdi>{value}</bdi>
                  </b>
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        ) : null}
        <div className={cn("pfoot", spec.stats.length === 0 && "alone")}>
          {t("MY 2026 · COLLABUTE.AI")}
        </div>
      </div>
    </div>
  );
}
