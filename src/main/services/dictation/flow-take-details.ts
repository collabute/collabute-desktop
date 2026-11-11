import type { FlowCategory } from "../../../shared/flow-insights";
import { styleForApp, type FrontmostApp } from "./dictation-style";

const CATEGORY_BUNDLES: Record<Exclude<FlowCategory, "code" | "other">, string[]> = {
  email: [
    "com.apple.mail",
    "com.microsoft.outlook",
    "com.superhuman.electron",
    "com.readdle.smartemail-mac",
    "com.readdle.spark",
    "it.bloop.airmail2",
    "com.mimestream.mimestream",
    "com.hey.app.desktop",
  ],
  work_message: ["com.tinyspeck.slackmacgap", "com.microsoft.teams", "com.microsoft.teams2"],
  personal_message: [
    "com.apple.mobilesms",
    "net.whatsapp.whatsapp",
    "desktop.whatsapp",
    "ru.keepcoder.telegram",
    "org.telegram.desktop",
    "com.hnc.discord",
    "org.whispersystems.signal-desktop",
    "com.facebook.archon",
  ],
  ai_prompt: [
    "com.openai.chat",
    "com.anthropic.claudefordesktop",
    "ai.perplexity.mac",
    "com.google.gemini",
  ],
  document: [
    "com.apple.iwork.pages",
    "com.microsoft.word",
    "notion.id",
    "md.obsidian",
    "com.apple.notes",
    "com.apple.textedit",
  ],
};

const CATEGORY_NAMES: Record<Exclude<FlowCategory, "code" | "other">, string[]> = {
  email: ["mail", "outlook", "microsoft outlook", "superhuman", "spark", "airmail", "mimestream", "hey"],
  work_message: ["slack", "microsoft teams", "teams"],
  personal_message: ["messages", "whatsapp", "telegram", "discord", "signal", "messenger"],
  ai_prompt: ["chatgpt", "claude", "perplexity", "gemini"],
  document: ["pages", "word", "microsoft word", "notion", "obsidian", "notes", "textedit", "google docs", "docs"],
};

const ENTRIES = Object.entries(CATEGORY_BUNDLES) as [FlowCategory, string[]][];
const NAME_ENTRIES = Object.entries(CATEGORY_NAMES) as [FlowCategory, string[]][];

/** What kind of writing a take was, from the app it went into. */
export function flowCategoryForApp(app: FrontmostApp): FlowCategory {
  const bundle = app.bundleId?.trim().toLowerCase() ?? "";
  const byBundle = bundle && ENTRIES.find(([, bundles]) => bundles.includes(bundle));
  if (byBundle) return byBundle[0];
  if (styleForApp(app) === "code") return "code";
  const name = app.app?.trim().toLowerCase() ?? "";
  const byName = name && NAME_ENTRIES.find(([, names]) => names.includes(name));
  return byName ? byName[0] : "other";
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
}

/** Above this many cells the word grid isn't worth it; the length change is the estimate. */
const MAX_DIFF_CELLS = 250_000;

/**
 * How many places clean-up changed: each run of removed, replaced or added
 * words between what was heard and what was pasted counts once (a filler, a
 * dictionary fix, a snippet). Case and punctuation don't count.
 */
export function countFlowFixes(before: string, after: string): number {
  const a = words(before);
  const b = words(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const n = endA - start;
  const m = endB - start;
  if (n === 0 && m === 0) return 0;
  if (n === 0 || m === 0) return 1;
  if ((n + 1) * (m + 1) > MAX_DIFF_CELLS) return Math.max(1, Math.abs(n - m));
  // Longest common subsequence of the differing middle, then count the gaps.
  const width = m + 1;
  const lcs = new Int32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i * width + j] =
        a[start + i] === b[start + j]
          ? lcs[(i + 1) * width + j + 1] + 1
          : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  let fixes = 0;
  let inGap = false;
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[start + i] === b[start + j]) {
      inGap = false;
      i += 1;
      j += 1;
      continue;
    }
    if (!inGap) fixes += 1;
    inGap = true;
    if (j >= m || (i < n && lcs[(i + 1) * width + j] >= lcs[i * width + j + 1])) i += 1;
    else j += 1;
  }
  return fixes;
}
