/**
 * The languages Collabute can show its interface in. English is the source
 * language: every string in the app is written in English and looked up in
 * a per-language dictionary, falling back to English when a phrase has no
 * translation yet.
 */
export const APP_LANGUAGES = ["en", "fa", "ar"] as const;

export type AppLanguage = (typeof APP_LANGUAGES)[number];

export type TextDirection = "ltr" | "rtl";

export interface AppLanguageInfo {
  id: AppLanguage;
  /** The language's name in English: "Persian". Used in agent instructions. */
  englishName: string;
  /** The language's name in itself: "فارسی". Used in the picker. */
  nativeName: string;
  dir: TextDirection;
  /** BCP 47 tag for Intl date, time, and number formatting. */
  intlLocale: string;
}

export const DEFAULT_APP_LANGUAGE: AppLanguage = "en";

export const APP_LANGUAGE_INFO: Record<AppLanguage, AppLanguageInfo> = {
  en: {
    id: "en",
    englishName: "English",
    nativeName: "English",
    dir: "ltr",
    intlLocale: "en-US",
  },
  fa: {
    id: "fa",
    englishName: "Persian (Farsi)",
    nativeName: "فارسی",
    dir: "rtl",
    intlLocale: "fa-IR",
  },
  ar: {
    id: "ar",
    englishName: "Arabic",
    nativeName: "العربية",
    dir: "rtl",
    intlLocale: "ar",
  },
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return (
    typeof value === "string" &&
    (APP_LANGUAGES as readonly string[]).includes(value)
  );
}

export function normalizeAppLanguage(value: unknown): AppLanguage {
  return isAppLanguage(value) ? value : DEFAULT_APP_LANGUAGE;
}

export function isRtlLanguage(language: AppLanguage): boolean {
  return APP_LANGUAGE_INFO[language].dir === "rtl";
}

/**
 * Instruction appended to every chat turn so agents answer in the user's
 * language. Returns null for English, the agents' default.
 */
export function buildAgentLanguageHint(language: AppLanguage): string | null {
  if (language === DEFAULT_APP_LANGUAGE) return null;
  const { englishName, nativeName } = APP_LANGUAGE_INFO[language];
  return [
    `The user's app language is ${englishName} (${nativeName}).`,
    `Always write your replies, follow-up suggestions, questions, and summaries in ${englishName}, even when the user, the meeting transcript, or tool results are in another language.`,
    `Keep code, commands, URLs, file names, product names, and people's names as they are, and quote text the user asked to keep verbatim in its original language.`,
    `If the user explicitly asks for another language, use that one instead.`,
  ].join(" ");
}
