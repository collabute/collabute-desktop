import type { TranslationTable } from "@shared/i18n/translate";
import common from "./common";
import shared from "@shared/i18n/shared-translations";
import chatComponents from "./chat-components";
import chatArtifacts from "./chat-artifacts";
import chatLogic from "./chat-logic";
import meetingsDetail from "./meetings-detail";
import meetings from "./meetings";
import tasks from "./tasks";
import settings from "./settings";
import layoutUi from "./layout-ui";
import appLib from "./app-lib";
import integrationsSchedules from "./integrations-schedules";
import homeWorkspace from "./home-workspace";
import onboardingBrowserDocs from "./onboarding-browser-docs";
import recordingMisc from "./recording-misc";
import calendarProviders from "./calendar-providers";
import voiceShell from "./voice-shell";
import dictationPage from "./dictation-page";
import settingsVoice from "./settings-voice";
import onboardingVoice from "./onboarding-voice";
import onboardingTour from "./onboarding-tour";
import flowMilestones from "./flow-milestones";
import firstRunTour from "./first-run-tour";
import tour from "./tour";
import yearInReview from "./year-in-review";

/** Every area table. `common` comes first so area files can override it. */
export const TRANSLATION_TABLES: readonly TranslationTable[] = [
  common,
  shared,
  chatComponents,
  chatArtifacts,
  chatLogic,
  meetingsDetail,
  meetings,
  tasks,
  settings,
  layoutUi,
  appLib,
  integrationsSchedules,
  homeWorkspace,
  onboardingBrowserDocs,
  recordingMisc,
  calendarProviders,
  voiceShell,
  dictationPage,
  settingsVoice,
  onboardingVoice,
  onboardingTour,
  flowMilestones,
  firstRunTour,
  tour,
  yearInReview,
];
