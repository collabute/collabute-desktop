import type { ComponentProps, ReactNode } from "react";
import { Streamdown, defaultRehypePlugins } from "streamdown";
import { cn } from "@renderer/lib/utils";
import criticalIcon from "openmoji/black/svg/1F534.svg?url";
import highIcon from "openmoji/black/svg/1F7E0.svg?url";
import attentionIcon from "openmoji/black/svg/1F7E1.svg?url";
import healthyIcon from "openmoji/black/svg/1F7E2.svg?url";
import completeIcon from "openmoji/black/svg/2705.svg?url";
import warningIcon from "openmoji/black/svg/26A0.svg?url";
import ideaIcon from "openmoji/black/svg/1F4A1.svg?url";
import highlightIcon from "openmoji/black/svg/2728.svg?url";
import blockedIcon from "openmoji/black/svg/1F6A7.svg?url";
import priorityIcon from "openmoji/black/svg/1F4CC.svg?url";
import goalIcon from "openmoji/black/svg/1F3AF.svg?url";
import tasksIcon from "openmoji/black/svg/1F4CB.svg?url";
import reviewIcon from "openmoji/black/svg/1F50D.svg?url";
import { t } from "@renderer/lib/i18n";

interface OpenMojiDefinition {
  code: string;
  label: string;
  src: string;
  tone: string;
}

const OPENMOJI_DEFINITIONS: Record<string, OpenMojiDefinition> = {
  "🔴": {
    code: "1F534",
    label: t("Critical"),
    src: criticalIcon,
    tone: "text-[var(--tone-rose)]",
  },
  "🟠": {
    code: "1F7E0",
    label: t("High priority"),
    src: highIcon,
    tone: "text-[var(--tone-peach)]",
  },
  "🟡": {
    code: "1F7E1",
    label: t("Needs attention"),
    src: attentionIcon,
    tone: "text-[var(--tone-sand)]",
  },
  "🟢": {
    code: "1F7E2",
    label: t("On track"),
    src: healthyIcon,
    tone: "text-[var(--tone-mint)]",
  },
  "✅": {
    code: "2705",
    label: t("Complete"),
    src: completeIcon,
    tone: "text-[var(--tone-mint)]",
  },
  "⚠️": {
    code: "26A0",
    label: t("Warning"),
    src: warningIcon,
    tone: "text-[var(--tone-sand)]",
  },
  "⚠": {
    code: "26A0",
    label: t("Warning"),
    src: warningIcon,
    tone: "text-[var(--tone-sand)]",
  },
  "💡": {
    code: "1F4A1",
    label: t("Idea"),
    src: ideaIcon,
    tone: "text-[var(--tone-sand)]",
  },
  "✨": {
    code: "2728",
    label: t("Highlight"),
    src: highlightIcon,
    tone: "text-accent",
  },
  "🚧": {
    code: "1F6A7",
    label: t("Blocked"),
    src: blockedIcon,
    tone: "text-[var(--tone-peach)]",
  },
  "📌": {
    code: "1F4CC",
    label: t("Priority"),
    src: priorityIcon,
    tone: "text-accent",
  },
  "🎯": {
    code: "1F3AF",
    label: t("Goal"),
    src: goalIcon,
    tone: "text-accent",
  },
  "📋": {
    code: "1F4CB",
    label: t("Tasks"),
    src: tasksIcon,
    tone: "text-muted-foreground",
  },
  "🔍": {
    code: "1F50D",
    label: t("Review"),
    src: reviewIcon,
    tone: "text-muted-foreground",
  },
};

const OPENMOJI_BY_CODE = new Map(
  Object.values(OPENMOJI_DEFINITIONS).map((definition) => [
    definition.code,
    definition,
  ])
);

const OPENMOJI_PATTERN = new RegExp(
  Object.keys(OPENMOJI_DEFINITIONS)
    .sort((left, right) => right.length - left.length)
    .map((symbol) => symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "gu"
);

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function toOpenMojiNodes(value: string): HastNode[] {
  const nodes: HastNode[] = [];
  let cursor = 0;

  for (const match of value.matchAll(OPENMOJI_PATTERN)) {
    const index = match.index ?? 0;
    const symbol = match[0];
    const definition = OPENMOJI_DEFINITIONS[symbol];
    if (!definition) continue;

    if (index > cursor) {
      nodes.push({ type: "text", value: value.slice(cursor, index) });
    }
    nodes.push({
      type: "element",
      tagName: "openmoji",
      properties: {
        code: definition.code,
        label: definition.label,
      },
      children: [],
    });
    cursor = index + symbol.length;
  }

  if (cursor < value.length) {
    nodes.push({ type: "text", value: value.slice(cursor) });
  }

  return nodes.length > 0 ? nodes : [{ type: "text", value }];
}

export function transformOpenMojiTree(node: HastNode): void {
  if (!node.children || node.tagName === "code" || node.tagName === "pre") {
    return;
  }

  node.children = node.children.flatMap((child) => {
    if (child.type === "text" && child.value) {
      return toOpenMojiNodes(child.value);
    }
    transformOpenMojiTree(child);
    return child;
  });
}

function rehypeOpenMoji() {
  return transformOpenMojiTree;
}

function OpenMojiGlyph({
  code,
  label,
}: {
  code?: string;
  label?: string;
  children?: ReactNode;
}) {
  const definition = code ? OPENMOJI_BY_CODE.get(code) : undefined;
  if (!definition) return null;

  const mask = `url("${definition.src}")`;

  return (
    <span
      data-openmoji={definition.code}
      role="img"
      aria-label={label ?? definition.label}
      className={cn("openmoji-inline", definition.tone)}
      style={{
        WebkitMaskImage: mask,
        maskImage: mask,
      }}
    />
  );
}

type StreamdownComponents = NonNullable<
  ComponentProps<typeof Streamdown>["components"]
>;

export const OPENMOJI_STREAMDOWN_COMPONENTS = {
  openmoji: OpenMojiGlyph,
} as unknown as StreamdownComponents;

export const OPENMOJI_REHYPE_PLUGINS = [
  ...Object.values(defaultRehypePlugins),
  rehypeOpenMoji,
];

export const OPENMOJI_RESPONSE_STYLE_HINT = `When delivering a structured response (such as a report, summary, plan, or comparison) in Collabute's desktop UI, use clean, restrained Markdown (keep casual conversational replies as plain sentences with no headings, lists, or markers):
- Keep headings short. Prefer ## and ###; do not use # headings.
- Use visual markers sparingly: at most one marker on a section heading and no more than four in a response.
- Use only these approved markers when they add meaning: 🔴 critical, 🟠 high priority, 🟡 needs attention, 🟢 on track, ✅ complete, ⚠️ warning, 💡 idea, ✨ highlight, 🚧 blocked, 📌 priority, 🎯 goal, 📋 tasks, 🔍 review.
- Do not use any other emoji or decorative emoji strings.
- Use tables only when they make a comparison or mapping materially clearer. Keep tables concise and preferably to four columns or fewer.
- Prefer short paragraphs and focused lists over dense blocks of text.`;
