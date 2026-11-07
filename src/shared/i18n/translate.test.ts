import { describe, expect, it } from "bun:test";
import {
  buildAgentLanguageHint,
  isRtlLanguage,
  normalizeAppLanguage,
} from "./languages";
import {
  buildDictionary,
  createNumberFormat,
  createTranslator,
  defineTranslations,
  numberingSystemFor,
} from "./translate";

const table = defineTranslations({
  "Delete {name}?": { fa: "{name} حذف شود؟", ar: "هل تريد حذف {name}؟" },
  "{count} meetings": { fa: "{count} جلسه", ar: "{count} اجتماعات" },
});

describe("createTranslator", () => {
  it("translates and fills placeholders", () => {
    const t = createTranslator(buildDictionary("fa", [table]), "fa-IR");
    expect(t("Delete {name}?", { name: "Roadmap" })).toBe("Roadmap حذف شود؟");
  });

  it("formats numbers with the locale's digits", () => {
    const fa = createTranslator(buildDictionary("fa", [table]), "fa-IR");
    const ar = createTranslator(buildDictionary("ar", [table]), "ar");
    expect(fa("{count} meetings", { count: 12 })).toBe("۱۲ جلسه");
    // CLDR's "ar" defaults to Western digits, as most Arabic apps show.
    expect(ar("{count} meetings", { count: 3 })).toBe("3 اجتماعات");
  });

  it("uses Western digits for Arabic sub-locales too", () => {
    const arEG = createTranslator(buildDictionary("ar", [table]), "ar-EG");
    expect(arEG("{count} meetings", { count: 3 })).toBe("3 اجتماعات");
  });

  it("keeps a numbering system the locale names", () => {
    expect(numberingSystemFor("ar")).toBe("latn");
    expect(numberingSystemFor("ar-EG")).toBe("latn");
    expect(numberingSystemFor("ar-EG-u-nu-arab")).toBeUndefined();
    expect(createNumberFormat("ar-u-nu-arab").format(3)).toBe("٣");
    expect(numberingSystemFor("fa-IR")).toBeUndefined();
    expect(numberingSystemFor("en-US")).toBeUndefined();
  });

  it("falls back to English for missing phrases", () => {
    const t = createTranslator(buildDictionary("ar", [table]), "ar");
    expect(t("Not translated yet")).toBe("Not translated yet");
  });

  it("leaves English untouched", () => {
    const t = createTranslator(buildDictionary("en", [table]), "en-US");
    expect(t("Delete {name}?", { name: "Q3" })).toBe("Delete Q3?");
    expect(t("{count} meetings", { count: 2026 })).toBe("2026 meetings");
  });

  it("keeps unknown placeholders and blanks empty values", () => {
    const t = createTranslator({}, "en-US");
    expect(t("Hi {name}, {other}", { name: null })).toBe("Hi , {other}");
  });
});

describe("languages", () => {
  it("normalizes unknown values to English", () => {
    expect(normalizeAppLanguage("fa")).toBe("fa");
    expect(normalizeAppLanguage("de")).toBe("en");
    expect(normalizeAppLanguage(undefined)).toBe("en");
  });

  it("marks Persian and Arabic as right to left", () => {
    expect(isRtlLanguage("fa")).toBe(true);
    expect(isRtlLanguage("ar")).toBe(true);
    expect(isRtlLanguage("en")).toBe(false);
  });

  it("asks agents to reply in the app language", () => {
    expect(buildAgentLanguageHint("en")).toBeNull();
    expect(buildAgentLanguageHint("fa")).toContain("Persian");
    expect(buildAgentLanguageHint("ar")).toContain("Arabic");
  });
});
