import {
  APP_LANGUAGE_INFO,
  buildAgentLanguageHint,
  isAppLanguage,
  normalizeAppLanguage,
  type AppLanguage,
  type TextDirection,
} from "@shared/i18n/languages";
import {
  buildDictionary,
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

const numberFormat = new Intl.NumberFormat(currentInfo.intlLocale);

/** A count or amount in the app language's digits: "۱۲" in Persian. */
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

/** Longest a language change waits for the server to save it before reloading. */
const SERVER_LANGUAGE_SAVE_WAIT_MS = 1500;

/**
 * Save the language on the server, which writes meeting overviews and titles
 * in it. Never throws and waits at most a moment; the main process finishes
 * the request even after this window reloads.
 */
async function saveLanguageOnServer(language: AppLanguage): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const save = window.collabute?.ui?.syncLanguage?.(language);
    if (!save) return;
    await Promise.race([
      save.catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SERVER_LANGUAGE_SAVE_WAIT_MS);
      }),
    ]);
  } catch {
    // Offline or signed out: the next launch saves it.
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Persist a new language and reload so every window, string, and layout
 * picks it up. The main process keeps a copy for the tray and notifications,
 * and the server one for meeting overviews.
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
  await saveLanguageOnServer(language);
  window.location.reload();
}

/**
 * The renderer's stored language wins. Push it to the main process at boot
 * in case the two drifted (storage cleared, older build wrote prefs), and to
 * the server so choices made before it stored them count too. Users who never
 * picked a language are left unsaved, so their organization's default applies.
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
  if (hasChosenLanguage()) {
    void saveLanguageOnServer(currentLanguage);
  }
}

function hasChosenLanguage(): boolean {
  try {
    return isAppLanguage(
      globalThis.localStorage?.getItem(LANGUAGE_STORAGE_KEY)
    );
  } catch {
    return false;
  }
}
