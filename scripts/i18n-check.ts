/**
 * Lists `t("…")` phrases that have no Persian or Arabic translation.
 *
 *   bun run scripts/i18n-check.ts                 # whole renderer + main
 *   bun run scripts/i18n-check.ts src/renderer/features/tasks
 *
 * Exits 1 when anything is missing, so it can run in CI.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { TRANSLATION_TABLES } from "../src/renderer/lib/i18n/locales";
import { MAIN_TRANSLATION_TABLES } from "../src/main/i18n/locales";
import type { TranslationTable } from "../src/shared/i18n/translate";

const ROOT = path.resolve(import.meta.dir, "..");
const targets = process.argv.slice(2);
const roots = targets.length
  ? targets.map((target) => path.resolve(ROOT, target))
  : [
      path.join(ROOT, "src/renderer"),
      path.join(ROOT, "src/main"),
      path.join(ROOT, "src/shared"),
    ];

// t("…"), tMain("…"), tShared("…"), or a template without ${}: the first argument only.
const CALL =
  /(?<![\w$.])t(?:Main|Shared)?\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.)*)`)/g;

function walk(entry: string, out: string[]): void {
  const stat = statSync(entry);
  if (stat.isFile()) {
    if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry))
      out.push(entry);
    return;
  }
  for (const name of readdirSync(entry)) {
    if (name === "node_modules" || name === "i18n") continue;
    walk(path.join(entry, name), out);
  }
}

function unescape(raw: string): string {
  // Source escapes are JSON-compatible once \' and \` are unescaped and bare " are escaped.
  const normalized = raw.replace(/\\(['`])/g, "$1").replace(/(?<!\\)"/g, '\\"');
  return JSON.parse(`"${normalized}"`) as string;
}

function known(
  tables: readonly TranslationTable[],
  language: "fa" | "ar"
): Set<string> {
  const set = new Set<string>();
  for (const table of tables) {
    for (const [source, translations] of Object.entries(table)) {
      if (translations[language]?.trim()) set.add(source);
    }
  }
  return set;
}

const files: string[] = [];
for (const root of roots) walk(root, files);

const tablesFor = (file: string) =>
  file.includes(`${path.sep}src${path.sep}main${path.sep}`)
    ? MAIN_TRANSLATION_TABLES
    : TRANSLATION_TABLES;

let missingCount = 0;
for (const file of files) {
  const source = readFileSync(file, "utf8");
  const tables = tablesFor(file);
  const fa = known(tables, "fa");
  const ar = known(tables, "ar");
  const missing = new Set<string>();
  for (const match of source.matchAll(CALL)) {
    const raw = match[1] ?? match[2] ?? match[3] ?? "";
    let phrase: string;
    try {
      phrase = unescape(raw);
    } catch {
      phrase = raw;
    }
    if (!fa.has(phrase) || !ar.has(phrase)) missing.add(phrase);
  }
  if (missing.size === 0) continue;
  missingCount += missing.size;
  console.log(`\n${path.relative(ROOT, file)}`);
  for (const phrase of missing) console.log(`  ${JSON.stringify(phrase)}`);
}

if (missingCount > 0) {
  console.log(
    `\n${missingCount} phrase(s) missing a Persian or Arabic translation.`
  );
  process.exit(1);
}
console.log("Every t() phrase has Persian and Arabic translations.");
