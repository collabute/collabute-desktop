import {
  APP_LANGUAGE_INFO,
  DEFAULT_APP_LANGUAGE,
  type AppLanguage,
} from "../../shared/i18n/languages";
import {
  buildDictionary,
  createTranslator,
  type TranslationValues,
  type Translator,
} from "../../shared/i18n/translate";
import { registerSharedTranslator } from "../../shared/i18n/runtime";
import { MAIN_TRANSLATION_TABLES } from "./locales";

/**
 * Translations for strings the main process shows itself (tray, menus,
 * notifications, dialogs). The language comes from UiPreferences, which the
 * renderer updates when the user picks one in Settings.
 */
let currentLanguage: AppLanguage = DEFAULT_APP_LANGUAGE;
let translate: Translator = createTranslator({}, "en-US");

export function setMainLanguage(language: AppLanguage): boolean {
  if (language === currentLanguage) return false;
  currentLanguage = language;
  translate = createTranslator(
    buildDictionary(language, MAIN_TRANSLATION_TABLES),
    APP_LANGUAGE_INFO[language].intlLocale
  );
  return true;
}

// Shared helpers (src/shared) translate through whichever language is current.
registerSharedTranslator((source, values) => translate(source, values));

export function getMainLanguage(): AppLanguage {
  return currentLanguage;
}

export function getMainIntlLocale(): string {
  return APP_LANGUAGE_INFO[currentLanguage].intlLocale;
}

/** Translate an English phrase for main-process UI. Same rules as renderer `t()`. */
export function tMain(source: string, values?: TranslationValues): string {
  return translate(source, values);
}
