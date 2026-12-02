import type { CSSProperties, ReactNode } from "react";
import {
  YEAR_IN_REVIEW_THRESHOLDS,
  YEAR_IN_REVIEW_YEAR,
  type YearInReviewChapterId,
  type YearInReviewData,
} from "@shared/year-in-review";
import { formatNumber, t } from "@renderer/lib/i18n";
import { categoryPhrase } from "../lib/assets";
import {
  formatDuration,
  formatList,
  formatPercent,
  hourLabel,
  longDate,
  monthName,
  weekdayName,
  workdaysSoFar,
} from "../lib/format";
import { rich } from "../lib/rich";
import { CountUp } from "./count-up";
import {
  AppsPanel,
  DotsPanel,
  FactsPanel,
  FlowPanel,
  HeatPanel,
  PeoplePanel,
  Ridge,
  TalkPanel,
  TasksPanel,
} from "./panels";
import { personaName } from "./poster";

export interface ChapterLook {
  tone: "light" | "dark";
  /** Scrim strength at the top and bottom, so glass and controls always sit on dark ground. */
  top: number;
  bottom: number;
  /** Per-chapter zoom and origin, to move the subject away from the text. */
  zoom?: CSSProperties;
}

/** From the mockup's chapters array. */
export const CHAPTER_LOOKS: Record<YearInReviewChapterId, ChapterLook> = {
  opening: {
    tone: "light",
    top: 0,
    bottom: 0.55,
    zoom: { "--z0": 1.3, "--z1": 1.38, "--o": "0% 78%" } as CSSProperties,
  },
  hours: { tone: "light", top: 0, bottom: 0.6 },
  peak: { tone: "light", top: 0, bottom: 0.5 },
  longest: { tone: "light", top: 0, bottom: 0.55 },
  people: { tone: "light", top: 0, bottom: 0.7 },
  newfaces: { tone: "light", top: 0, bottom: 0.65 },
  listen: { tone: "dark", top: 0.25, bottom: 0.5 },
  actions: { tone: "light", top: 0, bottom: 0.7 },
  flow: { tone: "light", top: 0, bottom: 0.6 },
  streak: { tone: "light", top: 0, bottom: 0.65 },
  apps: { tone: "dark", top: 0, bottom: 0.2 },
  finale: { tone: "light", top: 0, bottom: 0.5 },
};

export interface ChapterContent {
  title: ReactNode;
  lede: ReactNode;
  /** Under the lede (buttons, the title chip). */
  after?: ReactNode;
  /** The data panel in the lower half. */
  panel?: ReactNode;
  /** Full-bleed art behind the copy (October's ridge line). */
  extra?: ReactNode;
}

export interface ChapterContext {
  data: YearInReviewData;
  firstName: string | null;
  now: Date;
  /** The finale's actions and the opening's buttons. */
  begin: () => void;
  skipToEnd: () => void;
  watchAgain: () => void;
  share: () => void;
  /** Chapter 4's title chip; revealing it pauses the story. */
  titleShown: boolean;
  showTitle: () => void;
  finalePoster: ReactNode;
}

const sentences = (...parts: (string | null | false | undefined)[]) =>
  parts.filter(Boolean).join(" ");

function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function openingLede(ctx: ChapterContext): string {
  const s = ctx.data.server;
  const T = YEAR_IN_REVIEW_THRESHOLDS;
  const meetings =
    s && s.meetings.count >= T.meetings ? s.meetings.count : null;
  const people = s && s.people.distinct >= T.people ? s.people.distinct : null;
  const words =
    ctx.data.flow && ctx.data.flow.words >= T.flowWords
      ? formatNumber(ctx.data.flow.words)
      : null;
  let facts: string | null = null;
  if (meetings !== null && people !== null && words) {
    facts = t(
      "{meetings} meetings, {people} people and {words} words spoken to your Mac.",
      { meetings, people, words }
    );
  } else if (meetings !== null && people !== null) {
    facts = t("{meetings} meetings and {people} people.", { meetings, people });
  } else if (meetings !== null && words) {
    facts = t("{meetings} meetings and {words} words spoken to your Mac.", {
      meetings,
      words,
    });
  } else if (meetings !== null) {
    facts = t("{meetings} meetings.", { meetings });
  } else if (words) {
    facts = t("{words} words spoken to your Mac.", { words });
  }
  const close = ctx.firstName
    ? t("This is 2026, {name}.", { name: ctx.firstName })
    : t("This is your 2026.");
  return sentences(facts, close);
}

/** Copy and panel for one chapter. Only called for chapters `yearInReviewChapters` let through. */
export function chapterContent(
  id: YearInReviewChapterId,
  ctx: ChapterContext
): ChapterContent {
  const s = ctx.data.server;
  const flow = ctx.data.flow;
  switch (id) {
    case "opening":
      return {
        title: rich(t("Your year, *played back.*")),
        lede: openingLede(ctx),
        after: (
          <div className="actions arrive d3">
            <button type="button" className="cta" onClick={ctx.begin}>
              {t("Begin")}
            </button>
            <button type="button" className="cta-text" onClick={ctx.skipToEnd}>
              {t("Skip to the end")}
            </button>
          </div>
        ),
      };

    case "hours": {
      const m = s!.meetings;
      const hours = Math.round(m.totalMinutes / 60);
      const workdays = Math.round(hours / 8);
      const facts = [
        { value: formatNumber(m.count), label: t("meetings") },
        {
          value: t("{minutes} min", { minutes: m.averageMinutes }),
          label: t("average length"),
        },
        ...(workdays >= 1
          ? [{ value: formatNumber(workdays), label: t("workdays") }]
          : []),
      ];
      return {
        title: rich(t("{hours} hours *in the room.*"), {
          hours: <CountUp value={hours} />,
        }),
        lede:
          workdays >= 2
            ? t(
                "That's {workdays} full workdays across {meetings} meetings. The average one ran {minutes} minutes.",
                {
                  workdays,
                  meetings: m.count,
                  minutes: m.averageMinutes,
                }
              )
            : t("{meetings} meetings. The average one ran {minutes} minutes.", {
                meetings: m.count,
                minutes: m.averageMinutes,
              }),
        panel: <FactsPanel facts={facts} />,
      };
    }

    case "peak": {
      const m = s!.meetings;
      const peak = m.perMonth.indexOf(Math.max(...m.perMonth));
      return {
        title: rich(t("Your year had *a peak.*")),
        lede: sentences(
          t("{month}, with {count} meetings.", {
            month: monthName(peak),
            count: m.perMonth[peak] ?? 0,
          }),
          m.busiestWeekday !== null &&
            m.busiestHour !== null &&
            t("Your busiest hour of the week was {weekday} at {time}.", {
              weekday: weekdayName(m.busiestWeekday),
              time: hourLabel(m.busiestHour),
            })
        ),
        extra: <Ridge perMonth={m.perMonth} />,
      };
    }

    case "longest": {
      const m = s!.meetings;
      const longest = m.longest!;
      return {
        title: rich(
          t("{duration}. Your *longest* meeting.", {
            duration: formatDuration(longest.minutes),
          })
        ),
        lede: m.busiestDay
          ? t("Your busiest day was {date}, with {count} meetings.", {
              date: longDate(m.busiestDay.date),
              count: m.busiestDay.count,
            })
          : null,
        after: longest.title ? (
          <button
            type="button"
            className={`reveal arrive d3${ctx.titleShown ? " shown" : ""}`}
            onClick={ctx.showTitle}
            aria-label={ctx.titleShown ? undefined : t("Show the title")}
          >
            <EyeIcon />
            <span dir="auto">
              {ctx.titleShown ? longest.title : t("Show the title")}
            </span>
          </button>
        ) : undefined,
      };
    }

    case "people": {
      const top = s!.people.top[0]!;
      const name = top.name.trim().split(/\s+/)[0] ?? top.name;
      const hours = Math.round(top.minutes / 60);
      return {
        title: rich(t("The people who *shaped* your year.")),
        lede:
          hours >= 2
            ? t("You spent {hours} hours with {name}, more than anyone else.", {
                hours,
                name,
              })
            : t(
                "You spent {minutes} minutes with {name}, more than anyone else.",
                { minutes: top.minutes, name }
              ),
        panel: <PeoplePanel people={s!.people.top} />,
      };
    }

    case "newfaces": {
      const p = s!.people;
      const workdays = workdaysSoFar(YEAR_IN_REVIEW_YEAR, ctx.now);
      const every =
        p.newThisYear > 0 ? Math.round(workdays / p.newThisYear) : 0;
      return {
        title: rich(
          t("{people} people. *{count}* of them new.", {
            count: p.newThisYear,
          }),
          {
            people: <CountUp value={p.distinct} />,
          }
        ),
        lede:
          every >= 2
            ? t("You met someone new about every {count} workdays.", {
                count: every,
              })
            : t("You met someone new almost every workday."),
        panel: <DotsPanel distinct={p.distinct} newThisYear={p.newThisYear} />,
      };
    }

    case "listen": {
      const talk = s!.talk!;
      const percent = Math.round(talk.share * 100);
      return {
        title: rich(
          talk.share < 0.5
            ? t("You *listened* more than you spoke.")
            : t("You *led* the conversation.")
        ),
        lede: t(
          "You spoke {percent} of the time, about {minutes} minutes a meeting. That makes you {persona}.",
          {
            percent: formatPercent(percent),
            minutes: talk.minutesPerMeeting,
            persona: personaName(talk.persona),
          }
        ),
        panel: (
          <TalkPanel talk={talk} totalMinutes={s!.meetings.totalMinutes} />
        ),
      };
    }

    case "actions": {
      const a = s!.actions;
      const rate =
        s!.meetings.count > 0
          ? Math.round((a.count / s!.meetings.count) * 10) / 10
          : 0;
      return {
        title: rich(t("{count} things *followed through.*"), {
          count: <CountUp value={a.count} />,
        }),
        lede:
          rate > 0
            ? t(
                "About {rate} action items from every meeting, written down so you didn't have to.",
                { rate }
              )
            : t("Written down so you didn't have to."),
        panel: a.examples.length > 0 ? <TasksPanel actions={a} /> : undefined,
      };
    }

    case "flow": {
      const f = flow!;
      const hours = Math.round(f.minutesSaved / 60);
      return {
        title: rich(t("{count} words. *No typing.*"), {
          count: <CountUp value={f.words} />,
        }),
        lede:
          hours >= 2
            ? t("About {hours} hours you didn't spend at the keyboard.", {
                hours,
              })
            : t("About {minutes} minutes you didn't spend at the keyboard.", {
                minutes: Math.round(f.minutesSaved),
              }),
        panel: (
          <FlowPanel
            weekly={f.weekly}
            wpm={ctx.data.speed?.wpm ?? null}
            percentile={ctx.data.speed?.percentile ?? null}
          />
        ),
      };
    }

    case "streak": {
      const f = flow!;
      const streak = f.streak!;
      return {
        title: rich(t("{count} days *in a row.*"), {
          count: <CountUp value={streak.length} />,
        }),
        lede: sentences(
          t("Your longest Flow streak ran from {start} to {end}.", {
            start: longDate(streak.start),
            end: longDate(streak.end),
          }),
          f.bestDay &&
            t("Your best day was {date}, with {count} words.", {
              date: longDate(f.bestDay.date),
              count: formatNumber(f.bestDay.words),
            })
        ),
        panel: <HeatPanel flow={f} year={YEAR_IN_REVIEW_YEAR} />,
      };
    }

    case "apps": {
      const apps = s!.flowApps!;
      const categories = apps.categories
        .slice()
        .sort((a, b) => b.share - a.share)
        .map((item) => categoryPhrase(item.category))
        .filter((phrase): phrase is string => !!phrase)
        .slice(0, 3);
      const since = longDate(apps.since);
      return {
        title: rich(
          t("Most of it went to *{app}.*", { app: apps.apps[0]!.app })
        ),
        lede:
          categories.length > 0
            ? t(
                "Since {date}, when Collabute started counting apps: mostly {categories}.",
                {
                  date: since,
                  categories: formatList(categories),
                }
              )
            : t("Since {date}, when Collabute started counting apps.", {
                date: since,
              }),
        panel: <AppsPanel flowApps={apps} />,
      };
    }

    case "finale":
      return {
        title: rich(
          t("That was *{year}.*", { year: String(YEAR_IN_REVIEW_YEAR) })
        ),
        lede: ctx.firstName
          ? t("Thanks for spending it with us, {name}.", {
              name: ctx.firstName,
            })
          : t("Thanks for spending it with us."),
        panel: (
          <div className="finale">
            <div className="poster-frame glass arrive d2">
              {ctx.finalePoster}
            </div>
            <div className="actions arrive d3">
              <button type="button" className="cta" onClick={ctx.share}>
                {t("Share your year")}
              </button>
              <button
                type="button"
                className="cta-text"
                onClick={ctx.watchAgain}
              >
                {t("Watch again")}
              </button>
            </div>
          </div>
        ),
      };
  }
}
