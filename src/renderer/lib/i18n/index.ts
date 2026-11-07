import {
  APP_LANGUAGE_INFO,
  buildAgentLanguageHint,
  normalizeAppLanguage,
  type AppLanguage,
  type TextDirection,
} from "@shared/i18n/languages";
import {
  buildDictionary,
  createNumberFormat as createLocaleNumberFormat,
  createTranslator,
  type TranslationValues,
} from "@shared/i18n/translate";
import { registerSharedTranslator } from "@shared/i18n/runtime";
import { TRANSLATION_TABLES } from "./locales";

export type { AppLanguage } from "@shared/i18n/languages";

/**
 * The renderer reads the language once at startup and reloads when the user
 * changes it, so `t()` is a plain function: safe in components, hooks,
 * module-level constants, and helpers alike.
 */
export const LANGUAGE_STORAGE_KEY = "collabute.language";

function readStoredLanguage(): AppLanguage {
  try {
    return normalizeAppLanguage(
      globalThis.localStorage?.getItem(LANGUAGE_STORAGE_KEY)
    );
  } catch {
    return normalizeAppLanguage(null);
  }
}

const currentLanguage = readStoredLanguage();
const currentInfo = APP_LANGUAGE_INFO[currentLanguage];
const translate = createTranslator(
  buildDictionary(currentLanguage, TRANSLATION_TABLES),
  currentInfo.intlLocale
);
registerSharedTranslator(translate);

/**
 * Translate an English phrase into the app language. Write the full English
 * sentence with `{name}` placeholders; never build sentences from pieces.
 *
 *   t("Delete {name}?", { name: folder.name })
 */
export function t(source: string, values?: TranslationValues): string {
  return translate(source, values);
}

export function getAppLanguage(): AppLanguage {
  return currentLanguage;
}

export function getTextDirection(): TextDirection {
  return currentInfo.dir;
}

export function isRtl(): boolean {
  return currentInfo.dir === "rtl";
}

/**
 * Locale for `Intl` and `toLocale*String` calls. Use this instead of
 * hard-coding "en-US" or passing `undefined` (which follows the OS, not the
 * app language).
 */
export function getIntlLocale(): string {
  return currentInfo.intlLocale;
}

/**
 * `Intl.NumberFormat` for the app language. Use it instead of
 * `new Intl.NumberFormat(getIntlLocale())` so Arabic gets Western digits in
 * every runtime.
 */
export function createNumberFormat(
  options?: Intl.NumberFormatOptions
): Intl.NumberFormat {
  return createLocaleNumberFormat(currentInfo.intlLocale, options);
}

const numberFormat = createNumberFormat();

/** A count or amount in the app language's digits: "۱۲" in Persian, "3" in Arabic. */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/**
 * Labels the server sends in English from a fixed set (card buttons, statuses).
 * Translated when the phrase is in a table, shown as sent otherwise.
 */
export function translateServerLabel(label: string): string {
  return translate(label);
}

/** Instruction asking chat agents to reply in the app language, or null for English. */
export function getAgentLanguageHint(): string | null {
  return buildAgentLanguageHint(currentLanguage);
}

/** Set `lang` and `dir` on <html> so CSS, fonts, and logical layout follow the language. */
export function applyInitialLanguage(): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = currentLanguage;
  document.documentElement.dir = currentInfo.dir;
}

/**
 * Persist a new language and reload so every window, string, and layout
 * picks it up. The main process keeps a copy for the tray and notifications.
 */
export async function changeAppLanguage(language: AppLanguage): Promise<void> {
  if (language === currentLanguage) return;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage disabled: the reload below falls back to English.
  }
  await window.collabute?.ui
    ?.setPreferences?.({ language })
    .catch(() => undefined);
  window.location.reload();
}

/**
 * The renderer's stored language wins. Push it to the main process at boot
 * in case the two drifted (storage cleared, older build wrote prefs).
 */
export async function syncLanguageWithMain(): Promise<void> {
  try {
    const preferences = await window.collabute?.ui?.getPreferences?.();
    if (preferences && preferences.language !== currentLanguage) {
      await window.collabute.ui.setPreferences({ language: currentLanguage });
    }
  } catch {
    // Main process not ready; the next change will sync it.
  }
}
