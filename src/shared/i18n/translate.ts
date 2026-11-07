import type { AppLanguage } from "./languages";

/**
 * English phrase → translated phrase. Keys are the exact English strings
 * passed to `t()`, placeholders included: `"{count} meetings"`.
 */
export type TranslationDictionary = Readonly<Record<string, string>>;

export type TranslationValues = Readonly<
  Record<string, string | number | null | undefined>
>;

const PLACEHOLDER = /\{(\w+)\}/g;

export interface Translator {
  (source: string, values?: TranslationValues): string;
}

const ARABIC_LOCALE = /^ar(?:-|$)/i;
const NUMBERING_EXTENSION = /-u(?:-[a-z0-9]{2,8})*-nu-/i;

/**
 * Numbering system to force for a locale, or undefined to keep its own.
 * Arabic shows Western digits ("3", not "٣"), as most Arabic apps do. ICU
 * builds disagree on the `ar` default (Electron's picks "latn", Bun's picks
 * "arab"), so the choice is made here instead. A locale that names its
 * numbering system (`ar-EG-u-nu-arab`) keeps it. Persian keeps its digits.
 */
export function numberingSystemFor(intlLocale: string): string | undefined {
  if (!ARABIC_LOCALE.test(intlLocale)) return undefined;
  if (NUMBERING_EXTENSION.test(intlLocale)) return undefined;
  return "latn";
}

/**
 * `new Intl.NumberFormat` with the app's digit choice applied. Use this for
 * every number users see instead of calling `Intl.NumberFormat` directly.
 */
export function createNumberFormat(
  intlLocale: string,
  options: Intl.NumberFormatOptions = {}
): Intl.NumberFormat {
  const numberingSystem = numberingSystemFor(intlLocale);
  return new Intl.NumberFormat(
    intlLocale,
    numberingSystem && !options.numberingSystem
      ? { ...options, numberingSystem }
      : options
  );
}

/**
 * Build a `t()` for one language. Missing phrases fall back to the English
 * source so an untranslated string still reads, never shows a key.
 * Numbers in `values` are formatted for the locale (Persian digits for
 * Persian, Western digits for Arabic), strings are inserted as-is.
 */
export function createTranslator(
  dictionary: TranslationDictionary,
  intlLocale: string
): Translator {
  // "min2" only groups numbers of 5+ digits, so years and small counts stay plain.
  const numberFormat = createNumberFormat(intlLocale, {
    useGrouping: "min2" as unknown as boolean,
  });

  return (source, values) => {
    const template = dictionary[source] ?? source;
    if (!values) return template;
    return template.replace(PLACEHOLDER, (match, name: string) => {
      if (!(name in values)) return match;
      const value = values[name];
      if (value === null || value === undefined) return "";
      return typeof value === "number" ? numberFormat.format(value) : value;
    });
  };
}

/** One English phrase with its translation in every non-English language. */
export type PhraseTranslations = Readonly<
  Record<Exclude<AppLanguage, "en">, string>
>;

/**
 * Translations for one area of the app, kept side by side so a phrase can't
 * gain a Persian translation and miss its Arabic one:
 *
 *   export default defineTranslations({
 *     "Settings": { fa: "تنظیمات", ar: "الإعدادات" },
 *   });
 */
export type TranslationTable = Readonly<Record<string, PhraseTranslations>>;

export function defineTranslations(table: TranslationTable): TranslationTable {
  return table;
}

/** Flatten area tables into one dictionary for a language. Later areas win. */
export function buildDictionary(
  language: AppLanguage,
  tables: readonly TranslationTable[]
): TranslationDictionary {
  if (language === "en") return {};
  const dictionary: Record<string, string> = {};
  for (const table of tables) {
    for (const [source, translations] of Object.entries(table)) {
      const translated = translations[language];
      if (translated) dictionary[source] = translated;
    }
  }
  return dictionary;
}
