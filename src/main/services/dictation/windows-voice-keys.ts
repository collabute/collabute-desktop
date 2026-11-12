/**
 * Dictation's and Flow's keys on Windows, with Electron and Win32 injected
 * so the wiring is unit tested (windows-voice-keys.test.ts):
 *
 * - dictation: a Ctrl/Alt/Shift double-tap through the WH_KEYBOARD_LL hook
 *   (win-key-tap.ts), or a combo registered as a global shortcut;
 * - Flow: its chord (WINDOWS_FLOW_ACCELERATOR), a global shortcut of its own
 *   (flow-chord.ts). It doesn't need the hook, so a hook that fails to load
 *   leaves Flow working.
 *
 * Each says whether it is listening (VoiceShortcutHealth), so Settings and
 * the home screen can say plainly when a shortcut couldn't be set up.
 *
 * macOS doesn't use this: its ⌘ tap and Accessibility flow stay in
 * system-dictation.ts.
 */
import type { DictationShortcut } from "../../../shared/dictation-shortcut";
import {
  voiceShortcutHealthEqual,
  type VoiceShortcutHealth,
} from "../../../shared/voice-shortcut-health";
import {
  FlowChord,
  type FlowChordDeps,
  type FlowChordTarget,
} from "./flow-chord";
import type { StartKeyTap } from "./key-tap";

export interface WindowsVoiceKeysDeps extends FlowChordDeps {
  startKeyTap: StartKeyTap;
}

export interface WindowsVoiceKeysHandlers {
  /** A sample for dictation's double-tap detector. */
  onSample: (sample: { commandDown: boolean; otherKey: boolean }) => void;
  /** Dictation's combo shortcut was pressed. */
  onCombo: () => void;
  flow: FlowChordTarget;
  onHealth: (health: VoiceShortcutHealth) => void;
}

export interface WindowsVoiceKeysBinding {
  shortcut: DictationShortcut;
  /** Flow's chord, or null when Flow is off (signed out, or dictation took it). */
  flowAccelerator: string | null;
}

export class WindowsVoiceKeys {
  readonly flow: FlowChord;
  private stopTap: (() => void) | null = null;
  /** Counts binds, so a hook from an earlier bind can't report into this one. */
  private generation = 0;
  private combo: string | null = null;
  private binding: WindowsVoiceKeysBinding | null = null;
  private health: VoiceShortcutHealth = { dictation: "off", flow: "off" };

  constructor(
    private readonly deps: WindowsVoiceKeysDeps,
    private readonly handlers: WindowsVoiceKeysHandlers
  ) {
    this.flow = new FlowChord(deps, handlers.flow);
  }

  get current(): VoiceShortcutHealth {
    return this.health;
  }

  /**
   * Listens for `binding`. False only when dictation's combo is taken by
   * another app, so the caller can put the previous shortcut back. Flow is
   * set up either way, and on its own: a failed hook or combo doesn't stop it.
   */
  bind(binding: WindowsVoiceKeysBinding): boolean {
    this.release();
    this.binding = binding;
    const generation = ++this.generation;
    let dictationOk = true;

    if (binding.shortcut.kind === "combo") {
      const accelerator = binding.shortcut.accelerator;
      dictationOk = this.registerCombo(accelerator);
      this.setHealth({ dictation: dictationOk ? "ok" : "failed" });
    } else {
      this.setHealth({ dictation: "pending" });
      this.startTap(binding.shortcut.modifier, generation);
    }

    this.startFlow();
    return dictationOk;
  }

  /** Stops listening for everything. */
  release(): void {
    this.generation += 1;
    this.releaseCombo();
    const stop = this.stopTap;
    this.stopTap = null;
    stop?.();
    this.flow.stop();
    this.binding = null;
  }

  /**
   * A shortcut box is capturing keys: let go of the global shortcuts, or the
   * box would never see them (pressing Flow's chord there would save
   * something else). The hook only listens, so it stays; its taps are ignored
   * while capturing. The next bind() (a save, or the box closing) puts them
   * back.
   *
   * Nothing broke, but what was let go isn't listening: health says
   * "pending" for it until then, never "ok" for a key that does nothing.
   */
  beginCapture(): void {
    this.releaseCombo();
    this.flow.stop();
    const patch: Partial<VoiceShortcutHealth> = {};
    if (this.binding?.shortcut.kind === "combo") patch.dictation = "pending";
    if (this.binding?.flowAccelerator) patch.flow = "pending";
    this.setHealth(patch);
  }

  /**
   * A save failed while the box is still capturing: nothing listens until
   * the next bind(), and health says so ("pending", or "off" for a Flow that
   * was off on purpose) instead of the failed attempt's answer.
   */
  suspend(): void {
    this.release();
    this.setHealth({
      dictation: "pending",
      flow: this.health.flow === "off" ? "off" : "pending",
    });
  }

  private startFlow(): void {
    const accelerator = this.binding?.flowAccelerator ?? null;
    if (!accelerator) {
      this.flow.turnOff();
      this.setHealth({ flow: "off" });
      return;
    }
    const ok = this.flow.start(accelerator);
    this.setHealth({ flow: ok ? "ok" : "failed" });
  }

  private startTap(
    modifier: Extract<DictationShortcut, { kind: "modifier" }>["modifier"],
    generation: number
  ): void {
    const current = () => generation === this.generation;
    const failed = (error: unknown) => {
      if (!current()) return;
      const stop = this.stopTap;
      this.stopTap = null;
      stop?.();
      this.deps.log?.("[Dictation] The keyboard hook didn't load", error);
      this.setHealth({ dictation: "failed" });
    };
    try {
      this.stopTap = this.deps.startKeyTap(
        {
          onReady: () => {
            if (!current()) return;
            this.deps.log?.(
              `[Dictation] Listening for a ${modifier} double-tap`
            );
            this.setHealth({ dictation: "ok" });
          },
          onCommandFlag: (commandDown) => {
            if (current())
              this.handlers.onSample({ commandDown, otherKey: false });
          },
          onOtherKeyDown: () => {
            if (current())
              this.handlers.onSample({ commandDown: true, otherKey: true });
          },
          onFailed: failed,
        },
        modifier
      );
    } catch (error) {
      failed(error);
    }
  }

  private registerCombo(accelerator: string): boolean {
    let ok = false;
    try {
      ok = this.deps.register(accelerator, () => this.handlers.onCombo());
    } catch (error) {
      this.deps.log?.(`[Dictation] Could not register ${accelerator}`, error);
    }
    if (ok) {
      this.combo = accelerator;
      this.deps.log?.(`[Dictation] Listening for ${accelerator}`);
    }
    return ok;
  }

  private releaseCombo(): void {
    const accelerator = this.combo;
    this.combo = null;
    if (!accelerator) return;
    try {
      this.deps.unregister(accelerator);
    } catch (error) {
      this.deps.log?.(`[Dictation] Could not unregister ${accelerator}`, error);
    }
  }

  private setHealth(patch: Partial<VoiceShortcutHealth>): void {
    const next = { ...this.health, ...patch };
    if (voiceShortcutHealthEqual(next, this.health)) return;
    this.health = next;
    this.handlers.onHealth(next);
  }
}
