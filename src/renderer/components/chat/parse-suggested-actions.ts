import { fromMarkdown } from "mdast-util-from-markdown";

export interface SuggestedActions {
  /** Markdown before the lead-in/marker — rendered as normal prose. */
  preText: string;
  /** The offer sentence, shown as a muted label. Empty for marker-triggered. */
  leadIn: string;
  /** Ordered action item texts. */
  actions: string[];
}

// Minimal structural view of the mdast nodes we touch — avoids depending on
// @types/mdast for typing.
interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  position?: { start: { offset: number } };
}

// Modal "offer" language. We REQUIRE one of these in the lead-in paragraph —
// a colon alone is not enough (a factual "Here is what I found:" must not fire).
const OFFER_CUES: RegExp[] = [
  /\bI can\b/i,
  /\bI could\b/i,
  /\bI'?ll\b/i,
  /\bwould you like\b/i,
  /\bdo you want\b/i,
  /\bif you want\b/i,
  /\bwant me to\b/i,
  /\bshall I\b/i,
  /\bnext steps?\b/i,
  /\blet me know if you want\b/i,
  /\bhere are (?:some|a few)\b/i,
  /\bI can help\b/i,
];

const MARKER_RE = /suggested[-\s]?actions/i;
const MAX_ITEM_CHARS = 160;
// A sentence boundary followed by more words signals prose, not a crisp action.
const MID_SENTENCE = /[.!?]\s+[A-Za-z]/;
const BARE_URL = /https?:\/\//i;

function toText(node: MdNode): string {
  if (typeof node.value === "string") return node.value;
  if (node.children) return node.children.map(toText).join("");
  return "";
}

function hasDisqualifyingInline(node: MdNode): boolean {
  if (
    node.type === "link" ||
    node.type === "linkReference" ||
    node.type === "inlineCode" ||
    node.type === "code" ||
    node.type === "image"
  ) {
    return true;
  }
  return node.children?.some(hasDisqualifyingInline) ?? false;
}

function isActionShaped(text: string): boolean {
  if (!text) return false;
  if (text.length > MAX_ITEM_CHARS) return false;
  if (MID_SENTENCE.test(text)) return false;
  if (BARE_URL.test(text)) return false;
  return true;
}

/**
 * Detects a trailing "suggested next actions" list in assistant markdown.
 * Fail-safe: returns null whenever confidence is low, so the caller renders
 * the text unchanged. Never produces false-positive chips.
 */
export function parseSuggestedActions(
  markdown: string
): SuggestedActions | null {
  if (!markdown || !markdown.trim()) return null;

  let tree: MdNode;
  try {
    tree = fromMarkdown(markdown) as unknown as MdNode;
  } catch {
    return null;
  }

  const nodes = tree.children ?? [];
  if (nodes.length < 2) return null;

  // 1. The last block must be a list.
  const list = nodes[nodes.length - 1];
  if (!list || list.type !== "list") return null;

  // 2. The node before it must signal an offer: either an explicit marker
  //    (future-proof) or a paragraph containing offer language.
  const before = nodes[nodes.length - 2];
  if (!before || before.position == null) return null;

  let leadIn = "";
  let accepted = false;
  if (before.type === "html" && MARKER_RE.test(before.value ?? "")) {
    accepted = true;
  } else if (before.type === "paragraph") {
    const text = toText(before).trim();
    if (OFFER_CUES.some((re) => re.test(text))) {
      accepted = true;
      leadIn = text;
    }
  }
  if (!accepted) return null;

  // 3. Each list item must be a single, short, action-shaped paragraph with no
  //    links/code/images.
  const items = list.children ?? [];
  if (items.length < 2) return null;

  const actions: string[] = [];
  for (const item of items) {
    if (item.type !== "listItem") return null;
    const children = item.children ?? [];
    if (children.length !== 1) return null;
    const para = children[0];
    if (!para || para.type !== "paragraph") return null;
    if (hasDisqualifyingInline(para)) return null;
    const text = toText(para).trim();
    if (!isActionShaped(text)) return null;
    actions.push(text);
  }

  // 4. preText is everything before the lead-in/marker node.
  const preText = markdown.slice(0, before.position.start.offset).trimEnd();

  return { preText, leadIn, actions };
}
