/**
 * The recap text a person edits in the share drawer, and how it is shaped
 * for each destination. People edit one neutral draft (light markdown);
 * Slack gets mrkdwn and email gets plain text.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/** Lowercased, trimmed, de-duplicated, valid addresses only. */
export function normalizeEmailList(values: string[]): string[] {
  const seen = new Set<string>();
  for (const value of values) {
    const email = value.trim().toLowerCase();
    if (email && isValidEmail(email)) seen.add(email);
  }
  return Array.from(seen);
}

/**
 * The first draft: the recap meeting-service drafts when a meeting ends
 * (markdown, `## Title` first), otherwise the title and the meeting brief.
 */
export function buildDefaultRecapDraft(input: {
  title: string;
  brief: string | null;
  prefilledMessage?: string | null;
}): string {
  const prefilled = input.prefilledMessage?.trim();
  if (prefilled) return prefilled;

  const brief = input.brief?.trim() ?? "";
  return brief ? `**${input.title}**\n\n${brief}` : `**${input.title}**`;
}

/**
 * The email template already shows the meeting title as its heading, so a
 * draft that opens with that title (`**Title**` or `*Title*`) drops it.
 */
export function stripLeadingTitle(draft: string, title: string): string {
  const lines = draft.replace(/^\s+/, "").split("\n");
  const first = (lines[0] ?? "")
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^\*{1,2}(.*?)\*{1,2}$/, "$1")
    .trim();
  if (first.toLowerCase() !== title.trim().toLowerCase()) return draft;
  return lines.slice(1).join("\n").replace(/^\s+/, "");
}

/** Light markdown → Slack mrkdwn: `## H` and `**b**` become `*H*` / `*b*`. */
export function toSlackMessage(draft: string, link?: string | null): string {
  const body = draft
    .split("\n")
    .map((line) => {
      const heading = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
      if (heading) return `*${heading[1].replace(/\*\*/g, "")}*`;
      return line
        .replace(/^(\s*)[-*]\s+\[ \]\s+/, "$1☐ ")
        .replace(/^(\s*)[-*]\s+\[[xX]\]\s+/, "$1☑ ")
        .replace(/\*\*(.+?)\*\*/g, "*$1*");
    })
    .join("\n")
    .trim();
  return link ? `${body}\n\n<${link}|Open the full meeting notes>` : body;
}

/** Light markdown or Slack mrkdwn → plain text for an email body. */
export function toPlainTextMessage(
  draft: string,
  link?: string | null
): string {
  const body = draft
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s+/, "")
        .replace(/^\s{0,3}>\s?/, "")
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,:;!?]|$)/g, "$1$2")
        .replace(/^(\s*)[*•]\s+/, "$1- ")
    )
    .join("\n")
    .trim();
  return link ? `${body}\n\nFull meeting notes: ${link}` : body;
}

/** A Gmail compose URL for several recipients at once. */
export function buildGmailComposeUrl(input: {
  to: string[];
  subject: string;
  body: string;
}): string {
  const params = [
    "view=cm",
    `to=${encodeURIComponent(input.to.join(","))}`,
    `su=${encodeURIComponent(input.subject)}`,
    `body=${encodeURIComponent(input.body)}`,
  ];
  return `https://mail.google.com/mail/?${params.join("&")}`;
}

/**
 * One block of the recap email. Mirrors the gateway's `parseRecapMessage`
 * (collabute-gateway `src/core/email/templates/meeting-recap.tsx`) so the
 * drawer previews exactly what the email shows:
 * - `#`–`######` headings (4+ render as level 3)
 * - `- `, `* `, task boxes `- [ ]`/`- [x]` (box dropped), `1.`/`1)` (number kept)
 * - `> ` quotes, blank-line paragraphs
 * - inline: `**bold**` kept; `*italic*`, `_italic_`, backtick code and
 *   `[text](url)` lose their markup; bare URLs become `[link removed]`.
 */
export type RecapBlock =
  | { type: "heading"; level: 1 | 2 | 3; content: string }
  | { type: "paragraph"; lines: string[] }
  | { type: "list-item"; content: string }
  | { type: "quote"; lines: string[] };

const BARE_URL = /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi;

/** Inline cleanup shared by every block; `**bold**` survives. */
export function cleanRecapInline(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, "$1$2")
    .replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, "$1$2")
    .replace(BARE_URL, "[link removed]");
}

export function parseRecapMessage(markdown: string): RecapBlock[] {
  const blocks: RecapBlock[] = [];
  let paragraph: string[] = [];
  let quote: string[] = [];
  const flush = () => {
    if (paragraph.length > 0)
      blocks.push({ type: "paragraph", lines: paragraph });
    if (quote.length > 0) blocks.push({ type: "quote", lines: quote });
    paragraph = [];
    quote = [];
  };

  for (const sourceLine of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = sourceLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const quoteLine = /^>\s?(.*)$/.exec(line);
    if (quoteLine) {
      if (paragraph.length > 0) flush();
      const content = quoteLine[1].trim();
      if (content) quote.push(cleanRecapInline(content));
      continue;
    }
    if (quote.length > 0) flush();

    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: "heading",
        level: Math.min(heading[1].length, 3) as 1 | 2 | 3,
        content: cleanRecapInline(heading[2].trim()),
      });
      continue;
    }
    const task = /^[-*]\s+\[[ xX]\]\s+(.+)$/.exec(line);
    const bullet = task ?? /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      flush();
      blocks.push({
        type: "list-item",
        content: cleanRecapInline(bullet[1].trim()),
      });
      continue;
    }
    const numbered = /^(\d+)[.)]\s+(.+)$/.exec(line);
    if (numbered) {
      flush();
      blocks.push({
        type: "list-item",
        content: `${numbered[1]}. ${cleanRecapInline(numbered[2].trim())}`,
      });
      continue;
    }
    paragraph.push(cleanRecapInline(line));
  }
  flush();
  return blocks;
}
