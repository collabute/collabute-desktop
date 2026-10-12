import "../home-redesign/fake-time";
import React, { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Home01Icon } from "@hugeicons/core-free-icons";
import { SidebarMinimal } from "../../src/renderer/components/layout/sidebar-minimal";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import { HomeViewMinimal } from "../../src/renderer/components/layout/home-view-minimal";
import { useChat } from "../../src/renderer/features/chat/hooks/use-chat";
import { HugeiconsIcon } from "../../src/renderer/lib/hugeicons";
import { applyInitialLanguage } from "../../src/renderer/lib/i18n";
import { ThemeProvider } from "../../src/renderer/lib/theme/theme-provider";
import { installIpcMock } from "../home-redesign/mock-ipc";
import type {
  ChatStreamEvent,
  HomeChatMessage,
  HomeChatSessionSummary,
} from "../../src/shared/types";
import type {
  ChatArtifactKind,
  ChatArtifactSummary,
} from "../../src/shared/types/artifacts";
import launchBriefEn from "./fixtures/launch-brief.html?raw";
import launchBriefFa from "./fixtures/launch-brief.fa.html?raw";
import launchBriefV2 from "./fixtures/launch-brief-v2.html?raw";
import boardUpdate from "./fixtures/board-update.html?raw";
import interviewGuide from "./fixtures/interview-guide.md?raw";
import heroUrl from "./fixtures/hero.png";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

applyInitialLanguage();

const params = new URLSearchParams(location.search);
type Scenario = "html" | "pdf" | "docx" | "image" | "revision" | "all";
const SCENARIOS: Scenario[] = ["html", "pdf", "docx", "image", "revision", "all"];
const scenario: Scenario = SCENARIOS.includes(params.get("scenario") as Scenario)
  ? (params.get("scenario") as Scenario)
  : "html";
const fa = params.get("lang") === "fa";
const autoplay = params.get("autoplay") !== "0";
const copy = (en: string, persian: string) => (fa ? persian : en);

// ---------------------------------------------------------------------------
// Preview frame shim (harness only).
//
// The card frames agent HTML at collabute-artifact://<token>/?v=N, a scheme
// the Electron main process serves from the HTML the renderer handed to
// artifacts.setPreviewHtml. A plain browser can't load that scheme, so this
// swaps the frame's src for srcdoc with the same HTML, the spec's preview CSP
// as a <meta>, and the main process's link guard. The sandbox attribute stays
// as the card rendered it.
// ---------------------------------------------------------------------------
const ARTIFACT_SCHEME = "collabute-artifact://";
const PREVIEW_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'";
const LINK_GUARD = `<script>document.addEventListener("click",function(e){var a=e.target instanceof Element&&e.target.closest("a[href]");if(a&&!(a.getAttribute("href")||"").startsWith("#"))e.preventDefault()},true)</script>`;
const previewHtml = new Map<string, string>();

function previewDocument(html: string): string {
  const head = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">${LINK_GUARD}`;
  const anchor = /<head[^>]*>/i.exec(html) ?? /<html[^>]*>/i.exec(html);
  if (anchor) {
    const at = anchor.index + anchor[0].length;
    return html.slice(0, at) + head + html.slice(at);
  }
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const at = doctype ? doctype[0].length : 0;
  return html.slice(0, at) + head + html.slice(at);
}

function isArtifactSrc(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(ARTIFACT_SCHEME);
}

function applyPreview(frame: HTMLIFrameElement, src: string) {
  const token = src.slice(ARTIFACT_SCHEME.length).split(/[/?#]/)[0];
  frame.dataset.artifactSrc = src;
  frame.srcdoc = previewDocument(previewHtml.get(token) ?? "");
  if (frame.hasAttribute("src")) frame.removeAttribute("src");
}

// React sets src with setAttribute on a detached element. Catching it there
// means the browser never tries to navigate to the unknown scheme (Chrome logs
// "Not allowed to launch…" for that).
const nativeSetAttribute = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (name: string, value: string) {
  if (this instanceof HTMLIFrameElement && name.toLowerCase() === "src" && isArtifactSrc(value)) {
    applyPreview(this, value);
    return;
  }
  return nativeSetAttribute.call(this, name, value);
};

// Anything that sets src another way (or a new ?v= on the same frame).
new MutationObserver((records) => {
  for (const record of records) {
    if (record.type === "attributes") {
      const frame = record.target;
      if (frame instanceof HTMLIFrameElement && isArtifactSrc(frame.getAttribute("src")))
        applyPreview(frame, frame.getAttribute("src")!);
      continue;
    }
    record.addedNodes.forEach((node) => {
      if (!(node instanceof Element)) return;
      const frames = node instanceof HTMLIFrameElement ? [node] : Array.from(node.querySelectorAll("iframe"));
      for (const frame of frames) {
        const src = frame.getAttribute("src");
        if (isArtifactSrc(src)) applyPreview(frame, src);
      }
    });
  }
}).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });

// ---------------------------------------------------------------------------
// Fixtures: what the server stores for each artifact.
// ---------------------------------------------------------------------------
const MIME: Record<ChatArtifactKind, string> = {
  html: "text/html",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  image: "image/png",
};
const byteLength = (text: string) => new TextEncoder().encode(text).length;
const heroBytes = fetch(heroUrl).then((response) => response.arrayBuffer());
const HERO_SIZE = 1_514_575;

const launchBrief = fa ? launchBriefFa : launchBriefEn;
const TITLES = {
  html: copy("Pricing launch brief", "خلاصهٔ عرضهٔ قیمت‌گذاری"),
  pdf: copy("Q3 board update", "گزارش فصل سوم برای هیئت‌مدیره"),
  docx: copy("Customer interview guide", "راهنمای مصاحبه با مشتری"),
  image: copy("Launch hero illustration", "تصویر اصلی صفحهٔ عرضه"),
};

function summary(
  artifactId: string,
  kind: ChatArtifactKind,
  title: string,
  version: number,
  sizeBytes: number
): ChatArtifactSummary {
  return { artifactId, kind, title, version, mimeType: MIME[kind], sizeBytes, status: "ready", hasFile: kind !== "html" };
}

const store: Record<string, { summary: ChatArtifactSummary; source: string | null }> = {
  art_demo_html: { summary: summary("art_demo_html", "html", TITLES.html, 1, byteLength(launchBrief)), source: launchBrief },
  art_demo_html_v2: { summary: summary("art_demo_html_v2", "html", TITLES.html, 2, byteLength(launchBriefV2)), source: launchBriefV2 },
  art_demo_pdf: { summary: summary("art_demo_pdf", "pdf", TITLES.pdf, 1, 184_320), source: boardUpdate },
  art_demo_docx: { summary: summary("art_demo_docx", "docx", TITLES.docx, 1, 14_848), source: interviewGuide },
  art_demo_image: { summary: summary("art_demo_image", "image", TITLES.image, 1, HERO_SIZE), source: null },
};
// The revision scenario starts from the English v1 so v1 → v2 is a real diff.
if (scenario === "revision") {
  store.art_demo_html.source = launchBriefEn;
  store.art_demo_html.summary.sizeBytes = byteLength(launchBriefEn);
}
const HTML_FAMILY = ["art_demo_html", "art_demo_html_v2"];

// ---------------------------------------------------------------------------
// Scripted stream: the events meeting-service sends for one turn.
// ---------------------------------------------------------------------------
type ScriptEvent = Omit<ChatStreamEvent, "sessionId">;
type Script = Array<[delayMs: number, event: ScriptEvent]>;

const CONVERSATION_ID = "conv_demo_artifacts";
const step = (id: string, label: string, status: "started" | "complete", source: "system" | "tool" | "model", toolCallId?: string): ScriptEvent => ({
  type: "step",
  step: { id, key: id.split(":")[0], label, status, source, ...(toolCallId ? { toolCallId } : {}) },
});

/** Split a fixture into ~`count` deltas, cut on whitespace so tags stay readable. */
function slice(source: string, count: number): string[] {
  const size = Math.ceil(source.length / count);
  const parts: string[] = [];
  let at = 0;
  while (at < source.length) {
    let end = Math.min(source.length, at + size);
    const space = source.indexOf(" ", end);
    if (end < source.length && space !== -1 && space - end < 24) end = space + 1;
    parts.push(source.slice(at, end));
    at = end;
  }
  return parts;
}

function reasoning(text: string): Script {
  return text.split(/(?<=[,.—]) /).map((piece, index, all) => [index === 0 ? 260 : 140, { type: "reasoning", content: piece + (index < all.length - 1 ? " " : "") }]);
}

function lookup(toolCallId: string, name: string, label: string, args: Record<string, unknown>): Script {
  return [
    [180, step(`tool:${toolCallId}`, label, "started", "tool", toolCallId)],
    [0, { type: "tool_call", toolCall: { id: toolCallId, name, arguments: args } }],
    [650, { type: "tool_result", toolResult: { id: toolCallId, name, result: { type: "meetings", meetings: [], count: 3 } } }],
    [0, step(`tool:${toolCallId}`, label, "complete", "tool", toolCallId)],
  ];
}

function createFile(options: {
  toolCallId: string;
  artifactId: string;
  kind: ChatArtifactKind;
  title: string;
  brief: string;
  source?: string;
  version?: number;
  reviseArtifactId?: string;
  generatingMs?: number;
}): Script {
  const { toolCallId, artifactId, kind, title, version = 1 } = options;
  const base = { toolCallId, kind, title, version };
  const deltas: Script = options.source
    ? slice(options.source, 60).map((delta) => [70, { type: "artifact", artifact: { ...base, status: "generating", delta } }])
    : [[options.generatingMs ?? 3000, { type: "artifact", artifact: { ...base, status: "generating" } }]];
  return [
    [200, step(`tool:${toolCallId}`, "Creating a file", "started", "tool", toolCallId)],
    [0, {
      type: "tool_call",
      toolCall: {
        id: toolCallId,
        name: "createArtifact",
        arguments: { kind, title, brief: options.brief, ...(options.reviseArtifactId ? { reviseArtifactId: options.reviseArtifactId } : {}) },
      },
    }],
    [300, { type: "artifact", artifact: { ...base, status: "generating" } }],
    ...deltas,
    [350, { type: "artifact", artifact: { ...base, artifactId, status: "ready" } }],
    [150, { type: "tool_result", toolResult: { id: toolCallId, name: "createArtifact", result: store[artifactId].summary as never } }],
    [0, step(`tool:${toolCallId}`, "Creating a file", "complete", "tool", toolCallId)],
  ];
}

function reply(text: string): Script {
  return text.split(/(?<= )/).map((word, index) => [index === 0 ? 250 : 35, { type: "chunk", content: word }]);
}

interface Turn {
  user: string;
  script: Script;
}

const BRIEFS = {
  html: "One-page web launch brief for the new pricing. Live Thu Oct 15, 10:00 PT; go/no-go Wed 4 PM. Plans: Free (1 seat), Pro $16/seat ($11 annual), Business $32/seat ($22 annual); annual saves 31%. Owners: Leo (pricing page, ready), Sara (login redirect, PR #212 in review), Priya (billing migration, ready), Maya (launch email, drafted), Dana (sales talk track, ready). Risks: redirect bug (high), EU VAT shown late, existing teams reading it as a price rise. Decisions: Thursday launch, 31% annual, 90-day price lock, no discount codes. Open: Product Hunt, Acme renewal. Editorial, calm, include a small forecast chart of plan mix.",
  pdf: "Two-page A4 board update for Q3 2026. ARR $1.42M (+38% QoQ), NRR 118%, 312 paying workspaces (+71), runway 26 months, burn flat at $210k. Monthly ARR chart Jan–Sep. Revenue table Q2 vs Q3. Page 2: product shipped and next, GTM by channel, team and cash, three asks (SSO design partners, pricing feedback, option pool refresh).",
  docx: "Customer interview guide for the meeting follow-up study: goals, who we're talking to (table by segment), before the call, a timed script (warm-up, last meeting, follow-up today, agent drafts, wrap-up), a note on asking about past behaviour, and an after-the-call checklist.",
  image: "Hero illustration for the pricing launch page. Abstract, calm, no text or logos.",
};

const turns: Record<Exclude<Scenario, "all">, Turn> = {
  html: {
    user: copy("Make a one-page launch brief for the pricing launch as a web page", "یک خلاصهٔ یک‌صفحه‌ای برای عرضهٔ قیمت‌گذاری جدید به‌صورت صفحهٔ وب بساز"),
    script: [
      ...reasoning("They want something shareable, so a web page fits. Launch sync and #launch have the date, owners, risks, and decisions. I'll gather those, then put every fact in the brief for the file."),
      ...lookup("call_search_1", "searchMeetings", "Searching meetings", { query: "pricing launch" }),
      ...createFile({ toolCallId: "call_html_1", artifactId: "art_demo_html", kind: "html", title: TITLES.html, brief: BRIEFS.html, source: launchBrief }),
      ...reply(copy("Here's the launch brief — saved as an HTML page.", "خلاصهٔ عرضه آماده است؛ به‌صورت صفحهٔ HTML ذخیره شد.")),
      [300, { type: "follow_up_suggestions", suggestions: fa ? ["آن را PDF کن", "پیام کانال #launch را بنویس"] : ["Make it a PDF", "Draft the #launch post", "Add an FAQ for existing teams"] }],
    ],
  },
  pdf: {
    user: copy("Turn our Q3 numbers into a two-page board update PDF", "اعداد فصل سوم را به یک گزارش دوصفحه‌ای PDF برای هیئت‌مدیره تبدیل کن"),
    script: [
      ...reasoning("A board update reads best as a fixed two-page PDF. I'll pull the Q3 metrics from the finance review and lay out KPIs, a revenue chart, and the asks."),
      ...lookup("call_search_2", "searchMeetings", "Searching meetings", { query: "Q3 finance review board" }),
      ...createFile({ toolCallId: "call_pdf_1", artifactId: "art_demo_pdf", kind: "pdf", title: TITLES.pdf, brief: BRIEFS.pdf, source: boardUpdate }),
      ...reply(copy("Here's the Q3 board update — two pages, saved as a PDF.", "گزارش فصل سوم آماده است؛ دو صفحه، به‌صورت PDF ذخیره شد.")),
    ],
  },
  docx: {
    user: copy("Write a customer interview guide for the meeting follow-up study as a Word doc", "یک راهنمای مصاحبه با مشتری برای پژوهش پیگیری جلسه‌ها به‌صورت فایل ورد بنویس"),
    script: [
      ...reasoning("They'll want to edit this, so Word is right. I'll structure it as goals, participants, and a timed script."),
      ...createFile({ toolCallId: "call_docx_1", artifactId: "art_demo_docx", kind: "docx", title: TITLES.docx, brief: BRIEFS.docx, source: interviewGuide }),
      ...reply(copy("Here's the interview guide — saved as a Word document you can edit.", "راهنمای مصاحبه آماده است؛ به‌صورت فایل ورد قابل ویرایش ذخیره شد.")),
    ],
  },
  image: {
    user: copy("Make a hero illustration for the pricing launch page — soft lavender, no text", "یک تصویر اصلی برای صفحهٔ عرضهٔ قیمت‌گذاری بساز؛ بنفش ملایم، بدون متن"),
    script: [
      ...reasoning("An abstract, quiet image in lavender and pearl tones, with no text so it works behind the headline."),
      ...createFile({ toolCallId: "call_image_1", artifactId: "art_demo_image", kind: "image", title: TITLES.image, brief: BRIEFS.image, generatingMs: 3000 }),
      ...reply(copy("Here's the hero illustration — saved as a PNG.", "تصویر اصلی آماده است؛ به‌صورت PNG ذخیره شد.")),
    ],
  },
  revision: {
    user: copy("Make the headline bigger and add a timeline", "تیتر را بزرگ‌تر کن و یک خط زمانی اضافه کن"),
    script: [
      ...reasoning("Revise the existing brief rather than starting over: larger headline, plus a launch-week timeline from the dates already in it."),
      ...createFile({
        toolCallId: "call_html_2",
        artifactId: "art_demo_html_v2",
        kind: "html",
        title: TITLES.html,
        version: 2,
        reviseArtifactId: "art_demo_html",
        brief: "Same brief. Make the headline much larger and add a launch-week timeline (Mon 12 launch sync, Tue 13 redirect fix, Wed 14 go/no-go and price-lock email, Thu 15 live at 10:00 PT, Fri 16 day-one review).",
        source: launchBriefV2,
      }),
      ...reply(copy("Done — bigger headline and a launch-week timeline. This is version 2; version 1 is still there.", "انجام شد؛ تیتر بزرگ‌تر شد و خط زمانی هفتهٔ عرضه اضافه شد. این نسخهٔ ۲ است و نسخهٔ ۱ هم باقی است.")),
    ],
  },
};

// ---------------------------------------------------------------------------
// History: sessions restored through chat.getHomeSessionMessages, so the cards
// come back through the real generated_artifact display-part path.
// ---------------------------------------------------------------------------
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
function historyTurn(id: string, kind: ChatArtifactKind, artifactId: string, user: string, answer: string, minutes: number): HomeChatMessage[] {
  const { summary: file } = store[artifactId];
  return [
    { id: `${id}-u`, role: "user", content: user, createdAt: minutesAgo(minutes) },
    {
      id: `${id}-a`,
      role: "assistant",
      content: answer,
      createdAt: minutesAgo(minutes - 1),
      displayParts: [{ type: "generated_artifact", artifactId, kind, title: file.title, version: file.version, mimeType: file.mimeType }],
    },
  ];
}

const history: HomeChatMessage[] | null =
  scenario === "revision"
    ? historyTurn("h1", "html", "art_demo_html", turns.html.user, copy("Here's the launch brief — saved as an HTML page.", "خلاصهٔ عرضه آماده است؛ به‌صورت صفحهٔ HTML ذخیره شد."), 6)
    : scenario === "all"
      ? [
          ...historyTurn("h1", "html", "art_demo_html", turns.html.user, copy("Here's the launch brief — saved as an HTML page.", "خلاصهٔ عرضه آماده است؛ به‌صورت صفحهٔ HTML ذخیره شد."), 14),
          ...historyTurn("h2", "docx", "art_demo_docx", turns.docx.user, copy("Here's the interview guide — saved as a Word document you can edit.", "راهنمای مصاحبه آماده است؛ به‌صورت فایل ورد قابل ویرایش ذخیره شد."), 9),
          ...historyTurn("h3", "image", "art_demo_image", turns.image.user, copy("Here's the hero illustration — saved as a PNG.", "تصویر اصلی آماده است؛ به‌صورت PNG ذخیره شد."), 4),
        ]
      : null;

const sessions: HomeChatSessionSummary[] = history
  ? [{ id: CONVERSATION_ID, title: TITLES.html, preview: history[history.length - 1].content, updatedAt: minutesAgo(1) }]
  : [];

// ---------------------------------------------------------------------------
// IPC mock: the chat bridge use-chat subscribes to, and window.collabute.artifacts.
// ---------------------------------------------------------------------------
const listeners = new Set<(event: ChatStreamEvent) => void>();
let sentOnce = false;
const running = new Map<string, number[]>();
const delay = <T,>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

function runScript(sessionId: string, script: Script) {
  const timers: number[] = [];
  running.set(sessionId, timers);
  const full: Script = [
    [120, { type: "conversation_id", conversationId: CONVERSATION_ID }],
    [0, step("load_history", "Loading conversation history", "started", "system")],
    [160, step("load_history", "Loading conversation history", "complete", "system")],
    ...script,
    [250, { type: "done", content: CONVERSATION_ID }],
  ];
  let at = 0;
  for (const [wait, event] of full) {
    at += wait;
    timers.push(
      window.setTimeout(() => {
        if (event.type === "done") {
          running.delete(sessionId);
          if (!sessions.length) sessions.push({ id: CONVERSATION_ID, title: TITLES[scenario === "revision" || scenario === "all" ? "html" : scenario], preview: "", updatedAt: new Date().toISOString() });
        }
        listeners.forEach((listener) => listener({ ...event, sessionId } as ChatStreamEvent));
      }, at)
    );
  }
}

const turnForMessage = (): Turn | undefined => (scenario === "all" ? undefined : turns[scenario]);

installIpcMock({
  chat: {
    onStream: (callback: (event: ChatStreamEvent) => void) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    sendMessage: async (_request: unknown, sessionId: string) => {
      const turn = turnForMessage();
      // Anything typed after the scripted turn gets a short plain answer.
      runScript(sessionId, turn && !sentOnce ? turn.script : reply(copy("This preview only scripts one turn. Reload to replay it.", "این پیش‌نمایش فقط یک نوبت دارد. برای تکرار، صفحه را بارگذاری مجدد کنید.")));
      sentOnce = true;
      return { success: true };
    },
    sendMessageWithFiles: async (request: unknown, _files: unknown, sessionId: string) => {
      runScript(sessionId, reply(copy("Attachments aren't scripted in this preview.", "پیوست‌ها در این پیش‌نمایش پشتیبانی نمی‌شوند.")));
      return { success: true, request };
    },
    cancel: async (sessionId: string) => {
      running.get(sessionId)?.forEach((timer) => window.clearTimeout(timer));
      const cancelled = running.delete(sessionId);
      return { success: true, cancelled };
    },
    listHomeSessions: async () => sessions,
    getHomeSessionMessages: async (sessionId: string) => ({ sessionId, messages: history ?? [] }),
    syncHomeSession: async () => undefined,
    confirmAction: async () => ({ success: false, error: "Not scripted" }),
  },
  artifacts: {
    get: async (id: string) => {
      const entry = store[id];
      if (!entry) throw new Error("This file is no longer available.");
      return delay(250, { artifact: entry.summary, source: entry.source });
    },
    versions: async (id: string) =>
      delay(150, HTML_FAMILY.includes(id) ? HTML_FAMILY.map((key) => store[key].summary) : store[id] ? [store[id].summary] : []),
    fetchFile: async (id: string) => {
      if (id === "art_demo_image") return delay(300, (await heroBytes).slice(0));
      return new TextEncoder().encode(store[id]?.source ?? "").buffer;
    },
    setPreviewHtml: async (token: string, html: string) => {
      previewHtml.set(token, html);
    },
    releasePreview: async (token: string) => {
      previewHtml.delete(token);
    },
    save: () => delay(400, true),
    open: () => delay(400, undefined),
    copyImage: () => delay(400, undefined),
    addToDocuments: (id: string) =>
      delay(400, { id: `doc_${id}`, name: store[id]?.summary.title ?? "", status: "processing" }),
  },
  documents: {
    getContext: async () => ({ selectedIds: [], excludedIds: [], automatic: true }),
    list: async () => [],
    capabilities: async () => ({ enabled: true, extensions: [".pdf", ".docx", ".txt", ".md"], maxBytes: 10485760, maxFiles: 5 }),
  },
  // Shell queries that must not resolve to undefined (React Query logs an error).
  linear: { getStatus: async () => ({ connected: false }) },
  jira: { getStatus: async () => ({ connected: false }) },
  slack: { getStatus: async () => ({ connected: false }) },
  teams: { getStatus: async () => ({ connected: false }) },
  vercel: { getStatus: async () => ({ connected: false }) },
  inbox: { getUnreadCount: async () => 0 },
  org: { getMyPermissions: async () => ({ role: "owner", permissions: [] }), listIntegrationSettings: async () => [] },
  billing: { getEntitlement: async () => null },
  team: { getMembers: async () => [], listMembers: async () => [], listInvitations: async () => [] },
  behavior: { recordEvents: async () => ({ recorded: 0 }) },
  calendar: { getEvents: async () => [] },
  proactiveDeck: { get: async () => null },
});

// ---------------------------------------------------------------------------
// Autoplay: type the scenario's message into the real composer and submit it.
// ---------------------------------------------------------------------------
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor<T>(find: () => T | null | undefined, timeoutMs = 5000): Promise<T | null> {
  const started = Date.now();
  for (;;) {
    const found = find();
    if (found) return found;
    if (Date.now() - started > timeoutMs) return null;
    await sleep(50);
  }
}

async function typeAndSend(text: string, fallback: (text: string) => void) {
  const textarea = await waitFor(() => document.querySelector<HTMLTextAreaElement>("textarea[data-chat-composer]:not([disabled])"));
  if (!textarea) {
    fallback(text);
    return;
  }
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  textarea.focus();
  for (let i = 1; i <= text.length; i++) {
    setValue.call(textarea, text.slice(0, i));
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(text[i - 1] === " " ? 34 : 16 + Math.random() * 14);
  }
  await sleep(380);
  const form = textarea.closest("form");
  if (form) form.requestSubmit();
  else fallback(text);
}

// ---------------------------------------------------------------------------
// App shell: the same tree App.tsx renders for the home chat.
// ---------------------------------------------------------------------------
const user = { id: "u1", email: "behrooz@collabute.com", name: "Behrooz Evans", organizationId: "o1", organizationName: "Collabute", briefingProfile: "founder" };
const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Preview() {
  const chat = useChat({ meetingId: null });
  const sendRef = useRef(chat.sendMessage);
  sendRef.current = chat.sendMessage;
  const startedRef = useRef(false);
  const { loadHomeSession } = chat;

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void (async () => {
      if (history) await loadHomeSession(CONVERSATION_ID);
      const turn = turnForMessage();
      if (!autoplay || !turn) return;
      await sleep(800);
      await typeAndSend(turn.user, (text) => void sendRef.current(text));
    })();
  }, [loadHomeSession]);

  return (
    <div className="flex h-screen w-full bg-background">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 overflow-hidden">
          <SidebarMinimal user={user as never} activeView={"home" as never} onViewChange={noop} onSettingsClick={noop} activeHomeSessionId={chat.activeHomeSessionId} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <MainContentHeader pageTitle={copy("Home", "خانه")} pageIcon={<HugeiconsIcon icon={Home01Icon} size={16} />} onOpenShortcuts={noop} />
            <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-tl-[var(--radius)] bg-background p-2">
              <HomeViewMinimal
                user={user as never}
                recording={null}
                messages={chat.messages}
                isLoading={chat.isLoading}
                onSendMessage={(message, attachments, options) => void chat.sendMessage(message, attachments, options)}
                onStopGenerating={chat.stopGenerating}
                onConfirmAction={chat.confirmAction}
                onSubmitSelection={chat.submitSelection}
                onStartRecording={async () => false}
                onStopRecording={noop}
                lastCompletedMeeting={null}
                onViewMeeting={noop}
                draftKey={chat.activeHomeSessionId ?? "new"}
              />
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <Preview />
    </QueryClientProvider>
  </ThemeProvider>
);
