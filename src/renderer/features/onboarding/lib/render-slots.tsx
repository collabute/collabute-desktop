import { Fragment, type ReactNode } from "react";

/**
 * Render a translated sentence whose `{slot}` placeholders are React nodes
 * (links, buttons), so word order can follow the language:
 *
 *   renderSlots(t("I agree to the {terms}."), { terms: <a>…</a> })
 */
export function renderSlots(
  template: string,
  slots: Record<string, ReactNode>
): ReactNode {
  return template.split(/(\{\w+\})/).map((part, index) => {
    const match = /^\{(\w+)\}$/.exec(part);
    const node = match && match[1] in slots ? slots[match[1]] : part;
    return <Fragment key={index}>{node}</Fragment>;
  });
}
