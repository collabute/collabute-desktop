import {
  clipboard,
  globalShortcut,
  Notification,
  systemPreferences,
} from "electron";
import { randomUUID } from "node:crypto";
import {
  dictationShortcutParts,
  dictationShortcutsMatch,
  parseDictationShortcutUpdate,
  type DictationShortcut,
} from "../../../shared/dictation-shortcut";
import {
  parseDictationTransformSettings,
  transformKind,
  transformPayload,
  type DictationTransformMetrics,
  type DictationTransformSettings,
} from "../../../shared/dictation-transforms";
import type { NotchAction, NotchHudState } from "../../../shared/types/notch";
import { IPC_CHANNELS } from "../../../shared/types";
import { ipcHandlerRegistry } from "../../utils/ipc-handler-registry";
import { requestMacAccessibility } from "../../lib/request-mac-accessibility";
import { tMain } from "../../i18n";
import { notchService } from "../notch/notch-service";
import {
  transformFailureMessage,
  transformWithin,
  type DictationTransformRequest,
  type DictationTransformResult,
} from "./dictation-transform-client";
import { captureFrontmostApp } from "./dictation-style";
import { postCommandC, postCommandV } from "./post-command-v";
import { selectionReader } from "./selected-text";
import {
  copySelection,
  pasteOverSelection,
  runSelectionTransform,
  withDeadline,
  type SelectionTransformOutcome,
  type SnapshotClipboard,
} from "./selection-flow";

/** A transform after a dictation gets this long; then the dictation pastes as it was. */
export const AFTER_DICTATION_TIMEOUT_MS = 4_000;
/** A kept rewrite's Copy button stays up this long. */
const KEPT_NOTICE_MS = 10_000;
const CANCEL_ACTION = "transform-cancel";
const COPY_ACTION = "transform-copy";

interface TransformControllerOptions {
  load: () => DictationTransformSettings;
  save: (settings: DictationTransformSettings) => void;
  transform: (request: DictationTransformRequest) => Promise<DictationTransformResult>;
  /** Dictation's and Obvee's shortcuts, so Rewrite selection never takes theirs. */
  shortcuts: () => { dictation: DictationShortcut; agent: DictationShortcut | null };
  /** A dictation or Obvee holds the notch. */
  voiceBusy: () => boolean;
  language: () => string | undefined;
  onMetrics: (metrics: DictationTransformMetrics) => void;
}

type ShortcutResult = { success: boolean; shortcut: DictationShortcut; error?: string };

interface RichClip {
  text: string;
  html: string;
  rtf: string;
  image: Electron.NativeImage;
  bookmark: { title: string; url: string };
}

/** Every format a copy might have put on the clipboard, to put back exactly. */
const richClipboard: SnapshotClipboard<RichClip> = {
  readText: () => clipboard.readText(),
  writeText: (text) => clipboard.writeText(text),
  snapshot: () => ({
    text: clipboard.readText(),
    html: clipboard.readHTML(),
    rtf: clipboard.readRTF(),
    image: clipboard.readImage(),
    bookmark: process.platform === "darwin" ? clipboard.readBookmark() : { title: "", url: "" },
  }),
  restore: (saved) => {
    const data: Electron.Data = {};
    if (saved.text) data.text = saved.text;
    if (saved.html) data.html = saved.html;
    if (saved.rtf) data.rtf = saved.rtf;
    if (!saved.image.isEmpty()) data.image = saved.image;
    // A bookmark's URL is the clipboard text, so it comes back only with that text.
    if (saved.bookmark.url && (!saved.text || saved.text === saved.bookmark.url)) {
      data.text = saved.bookmark.url;
      data.bookmark = saved.bookmark.title;
    }
    if (Object.keys(data).length === 0) clipboard.clear();
    else clipboard.write(data);
  },
};

/**
 * Transforms, Mac only: Rewrite selection (⌥⇧R by default) rewrites the
 * text selected in any app and pastes it back in place, and a transform can
 * run on every Flow dictation before it's pasted.
 */
export class DictationTransformController {
  private settings: DictationTransformSettings;
  private accelerator: string | null = null;
  private capturing = false;
  private running: AbortController | null = null;
  private escapeBound = false;
  private kept: string | null = null;
  private noticeTimer: NodeJS.Timeout | null = null;
  private shownState: NotchHudState | null = null;
  private unsubscribeActions: (() => void) | null = null;
  private started = false;
  /** The shortcut couldn't be registered: Settings shows it, and the user is told once. */
  private bindFailed = false;
  private toldBindFailed = false;

  constructor(private readonly options: TransformControllerOptions) {
    this.settings = parseDictationTransformSettings(undefined);
  }

  start(): void {
    if (this.started || process.platform !== "darwin") return;
    this.started = true;
    this.settings = this.options.load();
    this.registerIpc();
    this.bindOrTell();
    this.unsubscribeActions = notchService.onAction((id) => this.onAction(id));
  }

  destroy(): void {
    this.running?.abort();
    this.unbind();
    this.unbindEscape();
    this.clearNotice();
    this.unsubscribeActions?.();
    this.unsubscribeActions = null;
  }

  /** The Rewrite selection shortcut, for dictation's and Obvee's clash checks. */
  shortcut(): DictationShortcut | null {
    return this.started ? this.settings.shortcut : null;
  }

  /** While Settings records a shortcut, Rewrite selection doesn't fire. */
  setCapturing(capturing: boolean): void {
    if (!this.started || this.capturing === capturing) return;
    this.capturing = capturing;
    if (capturing) this.unbind();
    else this.bindOrTell();
  }

  /** Binds the shortcut; if another app holds it, says so once per launch. */
  private bindOrTell(): void {
    if (this.bind() || this.toldBindFailed) return;
    this.toldBindFailed = true;
    const keys = dictationShortcutParts(this.settings.shortcut).join("");
    try {
      new Notification({
        title: tMain("{keys} is used by another app", { keys }),
        body: tMain("Rewrite selection is off. Change its shortcut in Settings › Dictation."),
      }).show();
    } catch (error) {
      console.warn("[Transforms] could not show shortcut notice", error);
    }
  }

  /**
   * The chosen after-dictation transform applied to a cleaned dictation. Past
   * the timeout or on any failure the text comes back unchanged.
   */
  async transformDictation(text: string): Promise<string> {
    const id = this.settings.afterDictationId;
    const payload = id ? transformPayload(id, this.settings.custom) : null;
    if (!id || !payload || !text.trim()) return text;
    const started = Date.now();
    const result = await transformWithin(AFTER_DICTATION_TIMEOUT_MS, (signal) =>
      this.options.transform({
        text,
        transform: payload,
        language: this.options.language(),
        signal,
      })
    );
    this.report({
      trigger: "dictation",
      transform: transformKind(id),
      outcome: result.status === "ok" ? "pasted" : "failed",
      ...(result.status === "ok" ? {} : { reason: result.status }),
      inputChars: text.length,
      outputChars: result.status === "ok" ? result.text.length : 0,
      latencyMs: Date.now() - started,
    });
    return result.status === "ok" ? result.text : text;
  }

  private registerIpc(): void {
    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_TRANSFORMS,
      () => this.settings
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SET_TRANSFORMS,
      (_event, value: unknown) => {
        const record = value && typeof value === "object" ? value : {};
        const next = parseDictationTransformSettings({
          ...record,
          shortcut: this.settings.shortcut,
        });
        if (!this.store(next)) return { success: false, settings: this.settings };
        return { success: true, settings: next };
      }
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_GET_TRANSFORM_SHORTCUT_STATUS,
      () => ({ bound: !this.bindFailed })
    );

    ipcHandlerRegistry.registerHandler(
      IPC_CHANNELS.DICTATION_SET_TRANSFORM_SHORTCUT,
      (_event, value: unknown) => this.setShortcut(value)
    );
  }

  private store(next: DictationTransformSettings): boolean {
    try {
      this.options.save(next);
    } catch (error) {
      console.warn("[Transforms] Could not store transforms", error);
      return false;
    }
    this.settings = next;
    return true;
  }

  private setShortcut(value: unknown): ShortcutResult {
    const current = this.settings.shortcut;
    const next = parseDictationShortcutUpdate(value);
    if (!next || next.kind !== "combo") {
      return {
        success: false,
        shortcut: current,
        error: "Rewrite selection needs a key combination, like ⌥⇧R.",
      };
    }
    const { dictation, agent } = this.options.shortcuts();
    if (dictationShortcutsMatch(next, dictation)) {
      return {
        success: false,
        shortcut: current,
        error: "Dictation already uses that shortcut. Pick another one.",
      };
    }
    if (agent && dictationShortcutsMatch(next, agent)) {
      return {
        success: false,
        shortcut: current,
        error: "Obvee already uses that shortcut. Pick another one.",
      };
    }
    this.unbind();
    this.capturing = false;
    const previous = this.settings;
    this.settings = { ...previous, shortcut: next };
    if (this.bind() && this.store(this.settings)) {
      return { success: true, shortcut: next };
    }
    this.unbind();
    this.settings = previous;
    this.bind();
    return {
      success: false,
      shortcut: current,
      error: "That shortcut is already used by another app.",
    };
  }

  private bind(): boolean {
    this.unbind();
    if (this.capturing || this.settings.shortcut.kind !== "combo") return true;
    const accelerator = this.settings.shortcut.accelerator;
    let registered = false;
    try {
      registered = globalShortcut.register(accelerator, () => this.onShortcut());
    } catch (error) {
      console.warn(`[Transforms] Could not register ${accelerator}`, error);
    }
    if (!registered) {
      console.warn(`[Transforms] ${accelerator} is taken`);
      this.bindFailed = true;
      return false;
    }
    this.bindFailed = false;
    this.accelerator = accelerator;
    console.log(`[Transforms] Listening for ${accelerator}`);
    return true;
  }

  private unbind(): void {
    if (!this.accelerator) return;
    globalShortcut.unregister(this.accelerator);
    this.accelerator = null;
  }

  /** Esc cancels a rewrite, only while one is running. */
  private bindEscape(): void {
    if (this.escapeBound) return;
    try {
      this.escapeBound = globalShortcut.register("Escape", () => this.running?.abort());
    } catch {
      this.escapeBound = false;
    }
  }

  private unbindEscape(): void {
    if (!this.escapeBound) return;
    globalShortcut.unregister("Escape");
    this.escapeBound = false;
  }

  private onShortcut(): void {
    if (this.capturing) return;
    // A second press cancels the rewrite in progress.
    if (this.running) {
      this.running.abort();
      return;
    }
    if (this.options.voiceBusy()) return;
    if (!systemPreferences.isTrustedAccessibilityClient(false)) {
      requestMacAccessibility();
      this.notify(
        tMain("Allow Accessibility to rewrite text"),
        "error",
        tMain("Collabute reads the selection and pastes the rewrite with it.")
      );
      return;
    }
    void this.rewriteSelection();
  }

  private async rewriteSelection(): Promise<void> {
    const reader = selectionReader();
    if (!reader) {
      this.notify(tMain("Rewriting isn't available right now."), "error");
      return;
    }
    const id = this.settings.shortcutTransformId;
    const payload = transformPayload(id, this.settings.custom) ?? "polish";
    const controller = new AbortController();
    // Esc and the notch are let go by the deadline even if a request never answers.
    const signal = withDeadline(controller.signal);
    this.running = controller;
    this.kept = null;
    const started = Date.now();
    const app = captureFrontmostApp().catch(() => ({ app: undefined }));
    let outcome: SelectionTransformOutcome;
    try {
      outcome = await runSelectionTransform(
        {
          readTarget: () => reader.read(),
          sameElement: (a, b) => reader.sameElement(a, b),
          release: (target) => reader.release(target),
          copySelection: () =>
            copySelection({
              clipboard: richClipboard,
              sendCopy: postCommandC,
              marker: `\u2063collabute-${randomUUID()}`,
            }),
          transform: async (text, signal) =>
            this.options.transform({
              text,
              transform: payload,
              app: (await app).app,
              language: this.options.language(),
              signal,
            }),
          paste: (text) =>
            pasteOverSelection(text, {
              clipboard: richClipboard,
              isAccessibilityTrusted: () =>
                systemPreferences.isTrustedAccessibilityClient(false),
              sendPaste: postCommandV,
            }),
          onRewriting: () => {
            this.bindEscape();
            this.show({
              kind: "working",
              status: tMain("Rewriting…"),
              actions: [{ id: CANCEL_ACTION, label: tMain("Cancel"), style: "secondary" }],
            });
          },
        },
        signal
      );
    } catch (error) {
      console.warn("[Transforms] Rewrite failed", error);
      outcome = { kind: "failed", result: { status: "failed" }, inputChars: 0 };
    } finally {
      this.running = null;
      this.unbindEscape();
    }
    this.finish(outcome);
    this.report({
      trigger: "shortcut",
      transform: transformKind(id),
      outcome: outcome.kind,
      ...(outcome.kind === "failed" ? { reason: outcome.result.status } : {}),
      inputChars: "inputChars" in outcome ? outcome.inputChars : 0,
      outputChars: "text" in outcome ? outcome.text.length : 0,
      latencyMs: Date.now() - started,
    });
  }

  private finish(outcome: SelectionTransformOutcome): void {
    switch (outcome.kind) {
      case "empty":
        this.notify(tMain("Select some text to rewrite first."), "info");
        return;
      case "cancelled":
        this.notify(tMain("Rewrite cancelled"), "info", undefined, [], 1_200);
        return;
      case "failed":
        this.notify(transformFailureMessage(outcome.result), "error");
        return;
      case "pasted":
        this.notify(tMain("Rewritten"), "success", undefined, [], 1_200);
        return;
      case "copied":
        this.notify(tMain("Rewrite copied"), "info", tMain("Press ⌘V to paste it."));
        return;
      case "kept":
        if (!this.canShow()) {
          clipboard.writeText(outcome.text);
          this.notify(
            tMain("Rewrite copied"),
            "info",
            tMain("The selection changed, so it wasn't pasted. Press ⌘V to paste it.")
          );
          return;
        }
        this.kept = outcome.text;
        this.notify(
          tMain("Rewritten, not pasted"),
          "info",
          tMain("The selection changed while it was rewriting."),
          [{ id: COPY_ACTION, label: tMain("Copy"), style: "primary" }],
          KEPT_NOTICE_MS
        );
    }
  }

  private onAction(id: string): void {
    if (id === CANCEL_ACTION) {
      this.running?.abort();
      return;
    }
    if (id === COPY_ACTION && this.kept !== null) {
      clipboard.writeText(this.kept);
      this.kept = null;
      this.notify(tMain("Copied"), "success", undefined, [], 1_200);
    }
  }

  private canShow(): boolean {
    return process.env.COLLABUTE_NOTCH !== "0" && notchService.isAvailable();
  }

  private show(state: NotchHudState): void {
    if (!this.canShow() || this.options.voiceBusy()) return;
    this.clearNotice();
    this.shownState = state;
    notchService.setState(state);
  }

  /** A notch notice, or a system notification when there's no notch. */
  private notify(
    title: string,
    tone: "info" | "error" | "success",
    detail?: string,
    actions: NotchAction[] = [],
    holdMs = 3_000
  ): void {
    if (!this.canShow()) {
      if (tone === "success") return;
      try {
        new Notification({ title, ...(detail ? { body: detail } : {}) }).show();
      } catch (error) {
        console.warn("[Transforms] could not show notification", error);
      }
      return;
    }
    if (this.options.voiceBusy()) return;
    this.show({
      kind: "notice",
      title,
      tone,
      ...(detail ? { detail } : {}),
      ...(actions.length ? { actions } : {}),
    });
    this.noticeTimer = setTimeout(() => {
      this.noticeTimer = null;
      this.kept = null;
      // Only if nothing else took the notch meanwhile.
      if (notchService.getState() === this.shownState) {
        notchService.setState({ kind: "idle" });
      }
      this.shownState = null;
    }, holdMs);
  }

  private clearNotice(): void {
    if (!this.noticeTimer) return;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
  }

  private report(metrics: DictationTransformMetrics): void {
    try {
      this.options.onMetrics(metrics);
    } catch {
      // Analytics never gets in the way of a rewrite.
    }
  }
}
