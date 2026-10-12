import type { TranslationValues, Translator } from "./translate";

/**
 * Translation for code in `src/shared`, which both the renderer and the main
 * process load. Each process registers its own translator at startup; until
 * then (and in tests) phrases come back in English with placeholders filled.
 *
 * Call `tShared()` when the text is built, never at module load, so the
 * registered translator is the one used.
 */
const fallback: Translator = (source, values) =>
  values
    ? source.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in values ? String(values[name] ?? "") : match
      )
    : source;

let active: Translator = fallback;

export function registerSharedTranslator(translator: Translator): void {
  active = translator;
}

export function tShared(source: string, values?: TranslationValues): string {
  return active(source, values);
}
