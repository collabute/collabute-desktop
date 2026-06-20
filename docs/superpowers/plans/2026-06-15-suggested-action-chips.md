# Suggested-Action Chips Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render the AI assistant's trailing free-form "next actions" list as clickable, send-on-tap chips instead of plain numbered text, reusing the disambiguation card's visual language.

**Architecture:** A pure, fail-safe parser (`parseSuggestedActions`) detects a trailing markdown list preceded by an offer lead-in and returns `{ preText, leadIn, actions }` — or `null` (render unchanged). `MessageResponse` runs it on completed (non-streaming) assistant text; on a match it renders the pre-list prose via Streamdown plus a `SuggestedActions` chip group. Tapping a chip calls the existing `onSuggestionClick(text)` send path, posting the action as a new user message. All changes are frontend-only.

**Tech Stack:** React + TypeScript, Streamdown (markdown render), `mdast-util-from-markdown` (AST parse), Tailwind, `bun:test` (unit tests), framer-motion.

---

## File Structure

- **Create** `src/renderer/components/chat/parse-suggested-actions.ts` — pure detection logic. One responsibility: markdown string → `SuggestedActions | null`.
- **Create** `src/renderer/components/chat/parse-suggested-actions.test.ts` — table-driven tests for the parser (the brain).
- **Create** `src/renderer/components/chat/suggested-actions.tsx` — presentational chip group. One responsibility: render lead-in label + clickable action chips.
- **Create** `src/renderer/components/chat/suggested-actions.test.tsx` — static-render assertions for the component.
- **Modify** `src/renderer/components/chat/message.tsx` — `MessageResponse` gains an optional `onSuggestionSelect` prop and the parse/branch logic.
- **Modify** `src/renderer/components/layout/home-view-minimal.tsx` — thread `onSuggestionClick` into `ChatBubble` → both `MessageResponse` usages; extend `ChatBubble` props + memo comparator.
- **Modify** `package.json` — add `mdast-util-from-markdown` as a direct dependency.

---

## Task 1: Suggestion parser (the brain)

**Files:**
- Modify: `package.json` (add dependency)
- Create: `src/renderer/components/chat/parse-suggested-actions.ts`
- Test: `src/renderer/components/chat/parse-suggested-actions.test.ts`

- [ ] **Step 1: Add the parser dependency as a direct dep**

Run:
```bash
cd /Users/behroozshahabedin/Documents/builds/collabute-desktop
bun add mdast-util-from-markdown@^2.0.3
```
Expected: `package.json` dependencies now list `mdast-util-from-markdown`. (It already resolves in `node_modules` transitively at 2.0.3; this makes the dependency explicit.)

- [ ] **Step 2: Write the failing test**

Create `src/renderer/components/chat/parse-suggested-actions.test.ts`:

```ts
import { describe, expect, it } from "bun:test";
import { parseSuggestedActions } from "./parse-suggested-actions";

// The exact shape from the Teams screenshot: prose, an offer lead-in, then an
// ordered list of three short actions.
const TEAMS_EXAMPLE = `Your Teams integration looks connected, but it's very quiet right now.

So the clear signal is: the integration is working enough to read the channel.

If you want, I can next:

1. check whether the Teams app is installed / what the channel setup looks like,
2. search Teams for a specific topic or person,
3. summarize the recent conversation thread if you want more detail.`;

describe("parseSuggestedActions", () => {
  it("detects a trailing offer list and returns ordered actions", () => {
    const result = parseSuggestedActions(TEAMS_EXAMPLE);
    expect(result).not.toBeNull();
    expect(result!.actions).toEqual([
      "check whether the Teams app is installed / what the channel setup looks like,",
      "search Teams for a specific topic or person,",
      "summarize the recent conversation thread if you want more detail.",
    ]);
    expect(result!.leadIn).toBe("If you want, I can next:");
    // preText keeps the prose before the lead-in, and excludes the lead-in.
    expect(result!.preText).toContain("very quiet right now");
    expect(result!.preText).not.toContain("If you want, I can next:");
  });

  it("does NOT fire on a factual trailing list with no offer lead-in", () => {
    const md = `Here is what I found:

1. The build passed.
2. Two tests were skipped.
3. Coverage held at 82%.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire when the list is not the last block", () => {
    const md = `If you want, I can next:

1. do the first thing,
2. do the second thing.

Let me know which one.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire on a plain bulleted info list", () => {
    const md = `What I found in the channel:

- Team: Collabute
- Channel: General
- Recent activity: 3 messages`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire when there is only one item", () => {
    const md = `Would you like me to:

1. summarize the thread?`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire when an item contains a link or code", () => {
    const md = `I can next:

1. open [the dashboard](https://example.com),
2. restart the service.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire on empty or whitespace input", () => {
    expect(parseSuggestedActions("")).toBeNull();
    expect(parseSuggestedActions("   \n  ")).toBeNull();
  });

  it("fires on an explicit suggested-actions HTML marker before the list", () => {
    const md = `Some summary text.

<!-- suggested-actions -->

1. run the migration,
2. roll back instead.`;
    const result = parseSuggestedActions(md);
    expect(result).not.toBeNull();
    expect(result!.leadIn).toBe("");
    expect(result!.actions).toEqual([
      "run the migration,",
      "roll back instead.",
    ]);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `bun test src/renderer/components/chat/parse-suggested-actions.test.ts`
Expected: FAIL — `Cannot find module './parse-suggested-actions'` (module not created yet).

- [ ] **Step 4: Write the parser implementation**

Create `src/renderer/components/chat/parse-suggested-actions.ts`:

```ts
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
    leadIn = "";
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
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `bun test src/renderer/components/chat/parse-suggested-actions.test.ts`
Expected: PASS — all 8 test cases green.

- [ ] **Step 6: Commit**

```bash
git add package.json bun.lock src/renderer/components/chat/parse-suggested-actions.ts src/renderer/components/chat/parse-suggested-actions.test.ts
git commit -m "feat(chat): add fail-safe parser for trailing suggestion lists

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```
(If the lockfile is named `bun.lockb`, add that instead of `bun.lock`.)

---

## Task 2: SuggestedActions chip component

**Files:**
- Create: `src/renderer/components/chat/suggested-actions.tsx`
- Test: `src/renderer/components/chat/suggested-actions.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/components/chat/suggested-actions.test.tsx`:

```tsx
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SuggestedActions } from "./suggested-actions";

describe("SuggestedActions", () => {
  const actions = [
    "check whether the Teams app is installed,",
    "search Teams for a specific topic,",
  ];

  it("renders the lead-in label and one button per action", () => {
    const html = renderToStaticMarkup(
      <SuggestedActions
        leadIn="If you want, I can next:"
        actions={actions}
        onSelect={() => {}}
      />
    );
    expect(html).toContain("If you want, I can next:");
    expect(html).toContain("check whether the Teams app is installed,");
    expect(html).toContain("search Teams for a specific topic,");
    // One <button> per action.
    expect(html.match(/<button/g)?.length).toBe(2);
  });

  it("omits the label paragraph when leadIn is empty", () => {
    const html = renderToStaticMarkup(
      <SuggestedActions leadIn="" actions={actions} onSelect={() => {}} />
    );
    expect(html.match(/<button/g)?.length).toBe(2);
    // No empty label paragraph rendered.
    expect(html).not.toContain('class="text-[11px]');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `bun test src/renderer/components/chat/suggested-actions.test.tsx`
Expected: FAIL — `Cannot find module './suggested-actions'`.

- [ ] **Step 3: Write the component**

Create `src/renderer/components/chat/suggested-actions.tsx`:

```tsx
import { cn } from "../../lib/utils";

interface SuggestedActionsProps {
  /** Offer sentence shown as a muted label above the chips. */
  leadIn: string;
  /** Ordered action item texts. */
  actions: string[];
  /** Called with the chosen action text; sends it as a new user message. */
  onSelect: (text: string) => void;
  className?: string;
}

/**
 * Clickable, send-on-tap chips for the assistant's suggested next actions.
 * `not-prose` keeps Tailwind typography from styling the buttons. Chips are
 * subordinate to the message body: small muted label, text-sm chip rows.
 */
export function SuggestedActions({
  leadIn,
  actions,
  onSelect,
  className,
}: SuggestedActionsProps) {
  if (actions.length === 0) return null;

  return (
    <div className={cn("not-prose mt-2 space-y-2", className)}>
      {leadIn ? (
        <p className="text-[11px] font-medium text-muted-foreground/80">
          {leadIn}
        </p>
      ) : null}
      <div className="space-y-2">
        {actions.map((action, index) => (
          <button
            key={index}
            type="button"
            onClick={() => onSelect(action)}
            className="flex w-full items-start gap-3 rounded-2xl border border-border/70 bg-muted/15 px-3.5 py-3 text-left transition-colors hover:border-border hover:bg-muted/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/70 text-xs font-semibold text-muted-foreground">
              {index + 1}
            </span>
            <span className="min-w-0 text-sm font-medium text-foreground">
              {action}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `bun test src/renderer/components/chat/suggested-actions.test.tsx`
Expected: PASS — both cases green.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/components/chat/suggested-actions.tsx src/renderer/components/chat/suggested-actions.test.tsx
git commit -m "feat(chat): add SuggestedActions chip component

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 3: Wire MessageResponse to parse + render chips

**Files:**
- Modify: `src/renderer/components/chat/message.tsx:104-145`

- [ ] **Step 1: Add imports**

In `src/renderer/components/chat/message.tsx`, after the existing import of `IntegrationMentionChipGroup` (line 22), add:

```tsx
import { parseSuggestedActions } from "./parse-suggested-actions";
import { SuggestedActions } from "./suggested-actions";
```

- [ ] **Step 2: Extend the props interface**

Replace the `MessageResponseProps` interface (currently lines 105-109):

```tsx
interface MessageResponseProps {
  children: string;
  className?: string;
  isStreaming?: boolean;
}
```

with:

```tsx
interface MessageResponseProps {
  children: string;
  className?: string;
  isStreaming?: boolean;
  /**
   * When provided and the message is not streaming, a trailing suggestion list
   * is rendered as clickable chips that call this with the chosen action text.
   */
  onSuggestionSelect?: (text: string) => void;
}
```

- [ ] **Step 3: Add the parse branch and update the memo comparator**

Replace the whole `MessageResponse` definition (currently lines 111-143, from `export const MessageResponse = memo(` through the closing comparator) with:

```tsx
export const MessageResponse = memo(
  ({
    children,
    className,
    isStreaming,
    onSuggestionSelect,
  }: MessageResponseProps) => {
    const shouldReduceMotion = useReducedMotion();

    // Only convert completed messages — never parse a partial stream.
    const suggestions =
      !isStreaming && onSuggestionSelect
        ? parseSuggestedActions(children)
        : null;
    const markdown = suggestions ? suggestions.preText : children;

    return (
      <div
        className={cn(
          // `dark:` maps to [data-theme="dark"] (tailwind.config), so prose
          // theming is pure CSS — no useTheme() call on the streaming hot path.
          "relative prose prose-sm max-w-none dark:prose-invert",
          className
        )}
      >
        {markdown ? (
          <Streamdown
            animated={
              shouldReduceMotion || isStreaming
                ? undefined
                : STREAMDOWN_ANIMATION
            }
            parseIncompleteMarkdown={isStreaming}
            plugins={STREAMDOWN_PLUGINS}
            caret="block"
            isAnimating={isStreaming}
            linkSafety={STREAMDOWN_LINK_SAFETY}
          >
            {markdown}
          </Streamdown>
        ) : null}
        {suggestions && onSuggestionSelect ? (
          <SuggestedActions
            leadIn={suggestions.leadIn}
            actions={suggestions.actions}
            onSelect={onSuggestionSelect}
          />
        ) : null}
      </div>
    );
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.className === nextProps.className &&
    prevProps.isStreaming === nextProps.isStreaming &&
    prevProps.onSuggestionSelect === nextProps.onSuggestionSelect
);
```

- [ ] **Step 4: Typecheck**

Run: `bun run typecheck`
Expected: PASS (no errors introduced in `message.tsx`). The new prop is optional, so existing `MessageResponse` usages still compile.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/components/chat/message.tsx
git commit -m "feat(chat): render suggestion chips from trailing lists in MessageResponse

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 4: Thread the send callback through ChatBubble

**Files:**
- Modify: `src/renderer/components/layout/home-view-minimal.tsx` (ChatBubble props ~1560-1592, both MessageResponse usages ~1724 and ~1783, memo comparator ~1868-1876, ChatView→ChatBubble render ~1346-1358)

- [ ] **Step 1: Add `onSuggestionSelect` to ChatBubble's prop type**

In the `ChatBubble` destructure (line 1560-1568), add `onSuggestionSelect` to the destructured params:

```tsx
const ChatBubble = memo(function ChatBubble({
  message,
  currentUserName,
  onViewMeeting,
  teamMembers,
  onConnectIntegration,
  onConfirmAction,
  onRetryFailed,
  onDisambiguationSelect,
  onSuggestionSelect,
}: {
```

Then, in the inline props type, after the `onDisambiguationSelect` field (ends line 1591 with `) => Promise<void>;`), add:

```tsx
  onSuggestionSelect?: (text: string) => void;
```

- [ ] **Step 2: Pass it into the chunked-path MessageResponse**

At the `text_chunk` render (currently line 1724-1726):

```tsx
                    <MessageResponse isStreaming={message.isStreaming}>
                      {part.text}
                    </MessageResponse>
```

replace with:

```tsx
                    <MessageResponse
                      isStreaming={message.isStreaming}
                      onSuggestionSelect={onSuggestionSelect}
                    >
                      {part.text}
                    </MessageResponse>
```

- [ ] **Step 3: Pass it into the fallback-path MessageResponse**

At the fallback render (currently line 1783-1785):

```tsx
                  <MessageResponse isStreaming={message.isStreaming}>
                    {message.content}
                  </MessageResponse>
```

replace with:

```tsx
                  <MessageResponse
                    isStreaming={message.isStreaming}
                    onSuggestionSelect={onSuggestionSelect}
                  >
                    {message.content}
                  </MessageResponse>
```

- [ ] **Step 4: Add `onSuggestionSelect` to the ChatBubble memo comparator**

In the comparator (lines 1868-1876), add a line before the closing `);`:

```tsx
(prev, next) =>
  prev.message === next.message &&
  prev.currentUserName === next.currentUserName &&
  prev.teamMembers === next.teamMembers &&
  prev.onViewMeeting === next.onViewMeeting &&
  prev.onConnectIntegration === next.onConnectIntegration &&
  prev.onConfirmAction === next.onConfirmAction &&
  prev.onRetryFailed === next.onRetryFailed &&
  prev.onDisambiguationSelect === next.onDisambiguationSelect &&
  prev.onSuggestionSelect === next.onSuggestionSelect);
```

- [ ] **Step 5: Pass `onSuggestionClick` down where ChatView renders ChatBubble**

In `ChatView`'s `<ChatBubble ... />` (currently lines 1346-1358), add the prop wiring the existing send path:

```tsx
          <ChatBubble
            message={message}
            currentUserName={currentUserName}
            onViewMeeting={onViewMeeting}
            teamMembers={teamMembers}
            onConnectIntegration={
              onConnectIntegration ??
              (onOpenSettings ? fallbackConnectIntegration : undefined)
            }
            onConfirmAction={onConfirmAction}
            onRetryFailed={handleRetryFailed}
            onDisambiguationSelect={onDisambiguationSelect}
            onSuggestionSelect={onSuggestionClick}
          />
```

(`onSuggestionClick: (question: string) => void` is already a `ChatView` prop, wired to `onSendMessage` at the call sites on lines 749, 817, 841 — no further plumbing needed.)

- [ ] **Step 6: Typecheck**

Run: `bun run typecheck`
Expected: PASS. `onSuggestionClick` has signature `(question: string) => void`, matching `onSuggestionSelect?: (text: string) => void`.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/components/layout/home-view-minimal.tsx
git commit -m "feat(chat): thread send callback so suggestion chips post a new message

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 5: Full verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full new test suite**

Run: `bun test src/renderer/components/chat/parse-suggested-actions.test.ts src/renderer/components/chat/suggested-actions.test.tsx`
Expected: PASS — all parser + component tests green.

- [ ] **Step 2: Typecheck and lint the changed files**

Run:
```bash
bun run typecheck
bun run lint
```
Expected: No new errors from the created/modified files.

- [ ] **Step 3: Format**

Run: `bun run format`
Expected: Files formatted; re-stage and amend the last commit if anything changed:
```bash
git add -A && git commit --amend --no-edit
```

- [ ] **Step 4: Manual verification in the running app**

Use the `verify` (or `run`) skill to launch the desktop app. In the Home AI chat, send a prompt that elicits a "next actions" reply (e.g. "check what's up in my microsoft teams integration"). Confirm:
  - The trailing numbered list now renders as chips matching the disambiguation card styling.
  - The lead-in (e.g. "If you want, I can next:") shows as a small muted label above the chips.
  - Tapping a chip immediately sends that text as a new user message and the assistant responds.
  - A reply with a *factual* trailing list (no offer language) still renders as plain text (no chips).

Note: click behavior is verified manually here because the repo's `bun:test` setup uses `renderToStaticMarkup` (no DOM event simulation); the component tests cover render output only.

---

## Notes on the detection contract (fail-safe)

The parser only fires when ALL hold: the last block is a list; the block before it is an explicit `<!-- suggested-actions -->` marker OR a paragraph containing modal offer language (`I can`, `would you like`, `if you want`, `want me to`, etc.); there are ≥2 items; every item is a single short (≤160 char, single-sentence) paragraph with no links/code/images. Anything else → `null` → render unchanged. A missed suggestion is harmless (still readable); a false positive (factual list → send buttons) is prevented by requiring explicit offer language.
