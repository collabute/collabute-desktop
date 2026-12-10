import { t } from "@renderer/lib/i18n";
import type { FeatureIntro } from "./schema";

export const FEATURE_INTROS: FeatureIntro[] = [
  {
    id: "2026.34-routines",
    version: "2026.34.0",
    title: t("Introducing Routines"),
    description: t("Recurring briefs from meetings, tasks, and your calendar."),
    railStyle: "numbered-features",
    eyebrow: t("Key features"),
    items: [
      {
        title: t("Ready-made briefs"),
        description: t("Pre-meeting brief, 1:1 prep, weekly digest."),
        image: "2026.34-routines-1.png",
      },
      {
        title: t("Keep running"),
        description: t("Repeats on the cadence next to the routine."),
        image: "2026.34-routines-2.png",
      },
      {
        title: t("Yours"),
        description: t("Saved routines land in Inbox when they run."),
        image: "2026.34-routines-3.png",
      },
    ],
  },
  {
    id: "2026.41-flow",
    version: "2026.41.0",
    macOnly: true,
    title: t("Flow, and a new look"),
    description: t(
      "Dictation anywhere on your Mac, and every meeting followed to what it shipped."
    ),
    railStyle: "numbered-features",
    eyebrow: t("Key features"),
    items: [
      {
        title: t("Flow"),
        description: t(
          "Double-tap ⌃, say it, and it’s typed where your cursor is."
        ),
        image: "2026.41-flow-1.png",
      },
      {
        title: t("Messy in, clean out"),
        description: t("You ramble. It reads like you wrote it."),
        image: "2026.41-flow-2.png",
      },
      {
        title: t("The meeting trail"),
        description: t("Follow a decision to its ticket and the merged PR."),
        image: "2026.41-flow-3.png",
      },
      {
        title: t("Night and Paper"),
        description: t(
          "A new look, matching collabute.ai. Pick one in Settings."
        ),
        image: "2026.41-flow-4.png",
      },
    ],
  },
  {
    id: "2026.42-steer-agent",
    version: "2026.42.0",
    title: t("Steer the agent"),
    description: t(
      "Stop or queue replies, take the browser and hand it back, and send work to Devin."
    ),
    railStyle: "numbered-features",
    eyebrow: t("Key features"),
    items: [
      {
        title: t("Stop and queue"),
        description: t("Stop a reply anytime. New messages wait their turn."),
        image: "2026.42-steer-agent-1.png",
      },
      {
        title: t("Take over, hand back"),
        description: t("Take the browser for a step. The agent carries on."),
        image: "2026.42-steer-agent-2.png",
      },
      {
        title: t("Devin"),
        description: t(
          "Send implementations to Devin, next to Cursor and Tembo."
        ),
        image: "2026.42-steer-agent-3.png",
      },
      {
        title: t("Revoke access"),
        description: t("Disconnect MCP apps and API keys in Settings."),
        image: "2026.42-steer-agent-4.png",
      },
    ],
  },
  {
    id: "2026.43-calendars",
    version: "2026.43.0",
    title: t("iCloud and Calendly"),
    description: t(
      "Connect iCloud and other calendars, and see Calendly bookings on your meetings."
    ),
    railStyle: "numbered-features",
    eyebrow: t("Key features"),
    items: [
      {
        title: t("iCloud Calendar"),
        description: t(
          "Connect with an app-specific password, then pick calendars."
        ),
        image: "2026.43-calendars-1.png",
      },
      {
        title: t("Any CalDAV calendar"),
        description: t("Fastmail, Yahoo, Zoho, Nextcloud, or your own server."),
        image: "2026.43-calendars-2.png",
      },
      {
        title: t("Calendly bookings"),
        description: t(
          "Invitee answers and the event type show on the meeting."
        ),
        image: "2026.43-calendars-3.png",
      },
      {
        title: t("Book from chat"),
        description: t(
          "Ask for a scheduling link, or book and cancel meetings."
        ),
        image: "2026.43-calendars-4.png",
      },
    ],
  },
  {
    id: "2027.18-obvee",
    version: "2027.18.0",
    title: t("Meet Obvee"),
    description: t("Your voice assistant has a name, and a shortcut you pick."),
    railStyle: "numbered-features",
    eyebrow: t("Key features"),
    items: [
      {
        title: t("Ask Obvee"),
        description: t("Double-tap ⌘, ask out loud, and it gets it done."),
        image: "2027.18-obvee-1.png",
      },
      {
        title: t("Your own shortcut"),
        description: t(
          "Pick any double-tap or key combination in Settings › Voice."
        ),
        image: "2027.18-obvee-2.png",
      },
      {
        title: t("A tour for new teammates"),
        description: t(
          "Setup explains meetings, Flow and Obvee, then lets them try Obvee."
        ),
        image: "2027.18-obvee-3.png",
      },
    ],
  },
  {
    id: "2027.19-live-meetings",
    version: "2027.19.0",
    title: t("Live meetings, and lookups"),
    description: t(
      "Words show up as people talk, room voices get names, and meeting chat looks things up."
    ),
    railStyle: "numbered-features",
    eyebrow: t("Key features"),
    items: [
      {
        title: t("Look it up"),
        description: t("Ask meeting chat for an email, a company or a person."),
        image: "2027.19-live-meetings-1.png",
      },
      {
        title: t("Live words"),
        description: t("The transcript fills in while people talk."),
        image: "2027.19-live-meetings-2.png",
      },
      {
        title: t("Names in the room"),
        description: t("Room voices get names as people introduce themselves."),
        image: "2027.19-live-meetings-3.png",
      },
      {
        title: t("Dictionary and Snippets"),
        description: t("Quiet lists, with a small sheet to add and edit."),
        image: "2027.19-live-meetings-4.png",
      },
    ],
  },
  {
    id: "2027.20-tour",
    version: "2027.20.0",
    title: t("Take the tour"),
    description: t(
      "Five stops around Home, and you can replay it from the account menu."
    ),
    railStyle: "title-description",
    image: "2027.20-tour-1.png",
  },
];
