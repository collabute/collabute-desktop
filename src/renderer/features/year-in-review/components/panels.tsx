import type { CSSProperties } from "react";
import {
  avatarInitials,
  type LocalFlowYear,
  type YearInReview2026,
} from "@shared/year-in-review";
import { formatNumber, t } from "@renderer/lib/i18n";
import { appIcon, sourceIcon, sourceName } from "../lib/assets";
import { clockOf, formatPercent, monthName, shortDate } from "../lib/format";

/** The mockup's seeded random numbers, so layouts are stable between renders. */
function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const SPEAKERS = [
  "var(--s1)",
  "var(--s2)",
  "var(--s3)",
  "var(--s4)",
  "var(--s5)",
  "var(--s6)",
];

const delay = (seconds: number): CSSProperties => ({
  animationDelay: `${seconds}s`,
});

function Check() {
  return (
    <svg
      className="ok"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

function AppImage({ name, size }: { name: string; size: "task" | "app" }) {
  const icon = size === "task" ? sourceIcon(name) : appIcon(name);
  if (!icon)
    return (
      <span className="appicon-letter">
        {Array.from(name.trim())[0]?.toUpperCase() ?? "?"}
      </span>
    );
  return (
    <img
      src={icon.src}
      alt=""
      className={icon.tile ? "appicon-tile" : undefined}
    />
  );
}

/** Chapter 2: meetings, average length, workdays. */
export function FactsPanel({
  facts,
}: {
  facts: { value: string; label: string }[];
}) {
  return (
    <div className="facts glass arrive d3">
      {facts.map((fact) => (
        <div key={fact.label}>
          <b>{fact.value}</b>
          <span className="label">{fact.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Chapter 3: meetings per month as a glowing line across the lake's reflection. */
export function Ridge({ perMonth }: { perMonth: number[] }) {
  const n = perMonth.length;
  const max = Math.max(1, ...perMonth);
  const W = 1000;
  const H = 300;
  const pts = perMonth.map(
    (value, i) =>
      [((i + 0.5) / n) * W, H - (value / max) * H * 0.78 - 10] as const
  );
  let d = `M0 ${pts[0]![1]} L${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  d += ` L${W} ${pts[n - 1]![1]}`;
  const peak = perMonth.indexOf(Math.max(...perMonth));
  const px = (pts[peak]![0] / W) * 100;
  const py = (pts[peak]![1] / H) * 100;
  return (
    <div dir="ltr">
      <div className="ridge">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="yir-ridge" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f6efe6" stopOpacity=".22" />
              <stop offset="1" stopColor="#f6efe6" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            className="area"
            d={`${d} L${W} ${H} L0 ${H} Z`}
            fill="url(#yir-ridge)"
          />
          <path className="line" d={d} pathLength={1} />
        </svg>
        <span className="peakdot" style={{ left: `${px}%`, top: `${py}%` }} />
        <span className="peak glass" style={{ left: `${px}%`, top: `${py}%` }}>
          {t("{month} · {count} meetings", {
            month: monthName(peak, "short"),
            count: perMonth[peak] ?? 0,
          })}
        </span>
      </div>
      <div className="mlabels" aria-hidden="true">
        {perMonth.map((_, i) => (
          <span key={i}>{monthName(i, "narrow")}</span>
        ))}
      </div>
    </div>
  );
}

/** Chapter 5: top people, initials in speaker colours. */
export function PeoplePanel({
  people,
}: {
  people: YearInReview2026["people"]["top"];
}) {
  const max = Math.max(1, ...people.map((person) => person.meetings));
  return (
    <div className="list glass arrive d2">
      <div className="list-head">
        <b>{t("Top people")}</b>
        <span className="label">{t("meetings · hours together")}</span>
      </div>
      <div className="stagger">
        {people.map((person, i) => {
          const color = SPEAKERS[i % SPEAKERS.length]!;
          return (
            <div
              className="row"
              key={`${person.name}-${i}`}
              style={delay(0.45 + i * 0.09)}
            >
              <span className="ava" style={{ background: color }}>
                {avatarInitials(person.name)}
              </span>
              <span style={{ minWidth: 0 }}>
                <div className="n">{person.name}</div>
                <div
                  className="bar"
                  style={{
                    color,
                    width: `${(person.meetings / max) * 100}%`,
                    ...delay(0.6 + i * 0.09),
                  }}
                />
              </span>
              <span className="m">
                {t("{meetings} · {hours} h", {
                  meetings: person.meetings,
                  hours: Math.round(person.minutes / 60),
                })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const MAX_DOTS = 360;

/** Chapter 6: one dot per person (scaled past 360), people first met this year lit. */
export function DotsPanel({
  distinct,
  newThisYear,
}: {
  distinct: number;
  newThisYear: number;
}) {
  const count = Math.min(MAX_DOTS, Math.max(1, distinct));
  const litShare = distinct > 0 ? newThisYear / distinct : 0;
  const random = rng(11);
  const dots = Array.from({ length: count }, (_, i) =>
    random() < litShare ? SPEAKERS[i % SPEAKERS.length]! : null
  );
  return (
    <div className="dots glass arrive d2">
      <div className="dotgrid" aria-hidden="true">
        {dots.map((color, i) => (
          <i
            key={i}
            style={{
              ...(color ? { background: color } : {}),
              ...delay(0.4 + i * 0.006),
            }}
          />
        ))}
      </div>
      <div className="legend label">
        <span>
          <i style={{ background: "var(--s1)" }} />
          {t("New in 2026")}
        </span>
        <span>
          <i style={{ background: "rgb(255 255 255 / .16)" }} />
          {t("Met before")}
        </span>
      </div>
    </div>
  );
}

const PERSONAS = ["listener", "collaborator", "driver"] as const;

/** Chapter 7: a recording-style waveform, the user's share in lilac. */
export function TalkPanel({
  talk,
  totalMinutes,
}: {
  talk: NonNullable<YearInReview2026["talk"]>;
  totalMinutes: number;
}) {
  const random = rng(5);
  const bars = Array.from({ length: 96 }, (_, i) => ({
    score: Math.sin(i / 5.3) + random() * 0.9,
    v: 0.18 + random() * 0.82,
  }));
  const mine = new Set(
    bars
      .map((bar, i) => ({ i, score: bar.score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.round(talk.share * bars.length))
      .map((bar) => bar.i)
  );
  const you = Math.round(talk.share * 100);
  return (
    <div className="wave glass arrive d2">
      <div className="top">
        <span className="rec">
          <i />
          {t("Your year in meetings")}
        </span>
        <span className="label" dir="ltr">
          {clockOf(totalMinutes)}
        </span>
      </div>
      <div className="bars" aria-hidden="true">
        {bars.map((bar, i) => (
          <i
            key={i}
            className={mine.has(i) ? "me" : undefined}
            style={
              {
                "--v": bar.v.toFixed(2),
                ...delay(0.4 + i * 0.008),
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="top">
        <div className="legend label">
          <span>
            <i style={{ background: "var(--yir-lilac)" }} />
            {t("You {percent}", { percent: formatPercent(you) })}
          </span>
          <span>
            <i style={{ background: "rgb(246 239 230 / .4)" }} />
            {t("Everyone else {percent}", {
              percent: formatPercent(100 - you),
            })}
          </span>
        </div>
        <div className="persona">
          {PERSONAS.map((persona) => (
            <span
              key={persona}
              className={persona === talk.persona ? "on" : undefined}
            >
              {persona === "listener"
                ? t("Listener")
                : persona === "collaborator"
                  ? t("Collaborator")
                  : t("Driver")}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Chapter 8: a few real action items. In the app only; never on a poster. */
export function TasksPanel({
  actions,
}: {
  actions: YearInReview2026["actions"];
}) {
  return (
    <div className="tasks glass arrive d2">
      <div className="list-head">
        <b>{t("A few from this year")}</b>
        <span className="label">
          {t("{count} in total", { count: actions.count })}
        </span>
      </div>
      <div className="stagger">
        {actions.examples.map((item, i) => (
          <div
            className="row"
            key={`${item.title}-${i}`}
            style={delay(0.45 + i * 0.12)}
          >
            <AppImage name={item.source} size="task" />
            <span className="src">{sourceName(item.source)}</span>
            <span className="what">{item.title}</span>
            <span className="m">{item.date ? shortDate(item.date) : ""}</span>
            <Check />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Chapter 9: the site's "Listening" pill with weekly Flow words, and speed chips. */
export function FlowPanel({
  weekly,
  wpm,
  percentile,
}: {
  weekly: number[];
  wpm: number | null;
  percentile: number | null;
}) {
  const max = Math.max(1, ...weekly);
  const chips = [
    wpm
      ? { value: formatNumber(Math.round(wpm)), label: t("words a minute") }
      : null,
    percentile !== null
      ? {
          value: formatPercent(percentile),
          label: t("faster than other users"),
        }
      : null,
  ].filter((chip): chip is { value: string; label: string } => chip !== null);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: "100%",
      }}
    >
      {weekly.length > 1 ? (
        <div className="listen arrive d2">
          <span className="lbl">{t("Listening")}</span>
          <div className="bars" aria-hidden="true" dir="ltr">
            {weekly.map((words, i) => (
              <i
                key={i}
                style={
                  {
                    "--v": Math.max(0.05, words / max).toFixed(3),
                    ...delay(0.4 + i * 0.02),
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <span className="hint">{t("Every week of your year with Flow")}</span>
        </div>
      ) : null}
      {chips.length > 0 ? (
        <div className="trio arrive d3">
          {chips.map((chip) => (
            <div className="glass" key={chip.label}>
              <b>{chip.value}</b>
              <span className="label">{chip.label}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Chapter 10: the year as 12 rows × 31 days, the streak outlined. */
export function HeatPanel({
  flow,
  year,
}: {
  flow: LocalFlowYear;
  year: number;
}) {
  const active = Object.values(flow.days)
    .filter((words) => words > 0)
    .sort((a, b) => a - b);
  const q = (p: number) => active[Math.floor(p * (active.length - 1))] ?? 0;
  const level = (words: number) =>
    words <= q(0.25) ? 1 : words <= q(0.5) ? 2 : words <= q(0.75) ? 3 : 4;
  const streak = flow.streak;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="heat glass arrive d2">
      <div className="hgrid" dir="ltr">
        {Array.from({ length: 12 }, (_, month) => {
          const length = new Date(year, month + 1, 0).getDate();
          return [
            <span className="ml" key={`m${month}`}>
              {monthName(month, "narrow")}
            </span>,
            <div className="hrow" key={`r${month}`}>
              {Array.from({ length: 31 }, (_, d) => {
                if (d >= length) return <i key={d} className="x" />;
                const key = `${year}-${pad(month + 1)}-${pad(d + 1)}`;
                if (
                  !flow.coverage ||
                  key < flow.coverage.start ||
                  key > flow.coverage.end
                ) {
                  return <i key={d} className="na" />;
                }
                const words = flow.days[key] ?? 0;
                const inStreak =
                  !!streak && key >= streak.start && key <= streak.end;
                const className = [
                  words ? `l${level(words)}` : "",
                  inStreak ? "st" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return <i key={d} className={className || undefined} />;
              })}
            </div>,
          ];
        })}
      </div>
      <div className="legend label">
        <span>
          <i style={{ background: "var(--yir-lilac)" }} />
          {t("More words")}
        </span>
        <span>
          <i
            style={{
              background: "transparent",
              boxShadow: "0 0 0 1.5px var(--yir-cream)",
            }}
          />
          {t("Your streak")}
        </span>
      </div>
    </div>
  );
}

/** Chapter 11: where Flow words went, since the gateway started counting apps. */
export function AppsPanel({
  flowApps,
}: {
  flowApps: NonNullable<YearInReview2026["flowApps"]>;
}) {
  const max = Math.max(0.0001, ...flowApps.apps.map((app) => app.share));
  return (
    <div className="apps glass arrive d2">
      <div className="list-head">
        <b>{t("Where you Flow")}</b>
        <span className="label">
          {t("since {date}", { date: shortDate(flowApps.since) })}
        </span>
      </div>
      <div className="stagger">
        {flowApps.apps.map((app, i) => (
          <div className="row" key={app.app} style={delay(0.45 + i * 0.1)}>
            <AppImage name={app.app} size="app" />
            <span className="n">{app.app}</span>
            <span className="track">
              <i
                style={
                  {
                    "--v": (app.share / max).toFixed(3),
                    ...delay(0.6 + i * 0.1),
                  } as CSSProperties
                }
              />
            </span>
            <span className="m">
              {formatPercent(Math.round(app.share * 100))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
