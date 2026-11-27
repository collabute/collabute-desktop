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
 * The first draft: the server-made Slack recap when the meeting just ended,
 * otherwise the title and the meeting brief.
 */
export function buildDefaultRecapDraft(input: {
  title: string;
  brief: string | null;
  prefilledMessage?: string | null;
}): string {
  const prefilled = input.prefilledMessage?.trim();
  if (prefilled) return fromSlackMessage(prefilled);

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

/** Slack mrkdwn `*bold*` → light markdown `**bold**`, so the preview renders it. */
export function fromSlackMessage(message: string): string {
  return message.replace(
    /(^|[\s(])\*([^*\n]+)\*(?=[\s).,:;!?]|$)/gm,
    "$1**$2**"
  );
}

/** Light markdown → Slack mrkdwn: `## H` and `**b**` become `*H*` / `*b*`. */
export function toSlackMessage(draft: string, link?: string | null): string {
  const body = draft
    .split("\n")
    .map((line) => {
      const heading = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
      if (heading) return `*${heading[1].replace(/\*\*/g, "")}*`;
      return line.replace(/\*\*(.+?)\*\*/g, "*$1*");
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
