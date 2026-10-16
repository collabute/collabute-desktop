import { t } from "@renderer/lib/i18n";
import type { CaldavPreset } from "@shared/types";

export interface CaldavPresetCopy {
  id: CaldavPreset;
  /** Brand name used inside sentences ("Apple", "Fastmail"). */
  provider: string;
  /** Card / picker label. */
  label: string;
  logoSrc: string;
  /** Why an app password: one or two calm sentences. */
  why: string;
  /** Numbered mini-steps for creating the app password. Empty skips the guide. */
  steps: string[];
  helpUrl: string | null;
  helpLabel: string | null;
  usernameLabel: string;
  usernamePlaceholder: string;
  usernameType: "email" | "text";
  passwordLabel: string;
  passwordPlaceholder: string;
  passwordHint: string | null;
  /** Nextcloud always needs an address; "generic" shows it on demand. */
  serverUrl: "required" | "on_demand" | "never";
  invalidCredentials: string;
}

const APP_PASSWORD_WHY = (provider: string) =>
  t(
    "{provider} asks calendar apps to use an app password. It only opens your calendars, and you can revoke it anytime.",
    { provider }
  );

const INVALID_APP_PASSWORD = (provider: string) =>
  t(
    "{provider} didn't accept that password. Make sure it's an app password, not your account password.",
    { provider }
  );

export const CALDAV_PRESET_COPY: Record<CaldavPreset, CaldavPresetCopy> = {
  icloud: {
    id: "icloud",
    provider: "Apple",
    label: "iCloud",
    logoSrc: "/icloud-logo.svg",
    why: t(
      "Apple requires an app-specific password for calendar apps. It only opens your calendars, you can revoke it anytime, and Collabute never sees your Apple ID password."
    ),
    steps: [
      t("Sign in at account.apple.com"),
      t("Open Sign-In and Security, then App-Specific Passwords"),
      t("Create one named “Collabute”"),
      t("Copy the password it shows you"),
    ],
    helpUrl: "https://account.apple.com/account/manage",
    helpLabel: t("Open Apple Account"),
    usernameLabel: t("Apple ID email"),
    usernamePlaceholder: "you@icloud.com",
    usernameType: "email",
    passwordLabel: t("App-specific password"),
    passwordPlaceholder: "xxxx-xxxx-xxxx-xxxx",
    passwordHint: t("Paste it as shown. Spaces or dashes are fine."),
    serverUrl: "never",
    invalidCredentials: t(
      "Apple didn't accept that password. Make sure it's an app-specific password, not your Apple ID password."
    ),
  },
  fastmail: {
    id: "fastmail",
    provider: "Fastmail",
    label: "Fastmail",
    logoSrc: "/fastmail-logo.svg",
    why: APP_PASSWORD_WHY("Fastmail"),
    steps: [
      t("Open Settings, then Privacy & Security"),
      t("Under Integrations, choose App passwords"),
      t("Create one with “Calendars (CalDAV)” access"),
      t("Copy the password it shows you"),
    ],
    helpUrl:
      "https://www.fastmail.help/hc/en-us/articles/360058752854-App-passwords",
    helpLabel: t("Show me how"),
    usernameLabel: t("Fastmail email"),
    usernamePlaceholder: "you@fastmail.com",
    usernameType: "email",
    passwordLabel: t("App password"),
    passwordPlaceholder: t("Paste your app password"),
    passwordHint: null,
    serverUrl: "never",
    invalidCredentials: INVALID_APP_PASSWORD("Fastmail"),
  },
  yahoo: {
    id: "yahoo",
    provider: "Yahoo",
    label: "Yahoo",
    logoSrc: "/yahoo-logo.svg",
    why: APP_PASSWORD_WHY("Yahoo"),
    steps: [
      t("Open Account security in your Yahoo account"),
      t("Choose Generate app password"),
      t("Name it “Collabute”"),
      t("Copy the password it shows you"),
    ],
    helpUrl: "https://login.yahoo.com/account/security",
    helpLabel: t("Open Yahoo account security"),
    usernameLabel: t("Yahoo email"),
    usernamePlaceholder: "you@yahoo.com",
    usernameType: "email",
    passwordLabel: t("App password"),
    passwordPlaceholder: "xxxx xxxx xxxx xxxx",
    passwordHint: t("Paste it as shown. Spaces are fine."),
    serverUrl: "never",
    invalidCredentials: INVALID_APP_PASSWORD("Yahoo"),
  },
  zoho: {
    id: "zoho",
    provider: "Zoho",
    label: "Zoho",
    logoSrc: "/zoho-logo.svg",
    why: APP_PASSWORD_WHY("Zoho"),
    steps: [
      t("Open Zoho Accounts, then Security"),
      t("Choose App passwords, then Generate new password"),
      t("Name it “Collabute”"),
      t("Copy the password it shows you"),
    ],
    helpUrl: "https://accounts.zoho.com/home#security/app_password",
    helpLabel: t("Open Zoho Accounts"),
    usernameLabel: t("Zoho email"),
    usernamePlaceholder: "you@zoho.com",
    usernameType: "email",
    passwordLabel: t("App password"),
    passwordPlaceholder: "xxxx xxxx xxxx",
    passwordHint: t("Paste it as shown. Spaces are fine."),
    serverUrl: "never",
    invalidCredentials: INVALID_APP_PASSWORD("Zoho"),
  },
  nextcloud: {
    id: "nextcloud",
    provider: "Nextcloud",
    label: "Nextcloud",
    logoSrc: "/nextcloud-logo.svg",
    why: APP_PASSWORD_WHY("Nextcloud"),
    steps: [
      t("Open Settings, then Security"),
      t("Under Devices & sessions, type “Collabute”"),
      t("Choose Create new app password"),
      t("Copy the password it shows you"),
    ],
    helpUrl: null,
    helpLabel: null,
    usernameLabel: t("Nextcloud username"),
    usernamePlaceholder: "you",
    usernameType: "text",
    passwordLabel: t("App password"),
    passwordPlaceholder: "xxxxx-xxxxx-xxxxx-xxxxx-xxxxx",
    passwordHint: null,
    serverUrl: "required",
    invalidCredentials: INVALID_APP_PASSWORD("Nextcloud"),
  },
  generic: {
    id: "generic",
    provider: "CalDAV",
    label: t("Other CalDAV"),
    logoSrc: "/caldav-logo.svg",
    why: "",
    steps: [],
    helpUrl: null,
    helpLabel: null,
    usernameLabel: t("Email or username"),
    usernamePlaceholder: "you@example.com",
    usernameType: "text",
    passwordLabel: t("Password"),
    passwordPlaceholder: "",
    passwordHint: t("If your account uses two-step sign-in, use an app password."),
    serverUrl: "on_demand",
    invalidCredentials: t(
      "The server didn't accept that username and password. If your account uses two-step sign-in, use an app password."
    ),
  },
};

/** Order of the "Other calendar" provider picker. */
export const OTHER_CALDAV_PRESETS: CaldavPreset[] = [
  "fastmail",
  "yahoo",
  "zoho",
  "nextcloud",
  "generic",
];

export function caldavPresetCopy(preset: CaldavPreset): CaldavPresetCopy {
  return CALDAV_PRESET_COPY[preset] ?? CALDAV_PRESET_COPY.generic;
}
