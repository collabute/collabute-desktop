import { Fragment, type ReactNode } from "react";

const TOKEN = /(\*[^*]+\*|\{\w+\})/g;

/**
 * Turns a translated headline into nodes: `*words*` becomes the one italic phrase, and `{name}` is
 * replaced with a node (a count-up number, say). Translators move the stars with the phrase.
 *
 *   rich(translatedHeadline, { hours: <CountUp value={312} /> })  // "{hours} hours *in the room.*"
 */
export function rich(
  text: string,
  nodes: Record<string, ReactNode> = {}
): ReactNode {
  const parts = text.split(TOKEN).filter((part) => part !== "");
  return parts.map((part, i) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i}>{rich(part.slice(1, -1), nodes)}</em>;
    }
    const placeholder = /^\{(\w+)\}$/.exec(part);
    if (placeholder && placeholder[1]! in nodes) {
      return <Fragment key={i}>{nodes[placeholder[1]!]}</Fragment>;
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
