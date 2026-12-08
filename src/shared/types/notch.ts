/** A button on a notch card. A click comes back as NotchService.onAction(id). */
export interface NotchAction {
  id: string;
  label: string;
  style?: "primary" | "secondary";
}

/** What the native notch HUD shows. Mirrors NotchState in native/CollabuteNotch. */
export type NotchHudState =
  | { kind: "idle" }
  | { kind: "dictating"; caption?: string }
  | { kind: "finishing"; caption?: string }
  | { kind: "agentListening"; transcript?: string }
  | { kind: "working"; status?: string; actions?: NotchAction[] }
  | {
      kind: "speaking";
      title?: string;
      detail?: string;
      /** What a held action would type, paste or run: shown whole, as plain text, scrolling. */
      preview?: string;
      actions?: NotchAction[];
    }
  | {
      kind: "notice";
      title: string;
      detail?: string;
      tone?: "info" | "success" | "error";
      actions?: NotchAction[];
    };

/** Flow's state as the main window shows it. */
export interface FlowVoiceState {
  kind: "idle" | "dictating" | "listening" | "working" | "speaking" | "notice";
  /** The caption, transcript, status or card title, when there is one. */
  text?: string;
}

/** Why Talk to Flow didn't start. */
export interface FlowStartResult {
  success: boolean;
  reason?: "unavailable" | "busy" | "meeting";
}

/** The notch state reduced to what the main window draws. */
export function toFlowVoiceState(state: NotchHudState): FlowVoiceState {
  const withText = (
    kind: FlowVoiceState["kind"],
    text: string | undefined
  ): FlowVoiceState => (text?.trim() ? { kind, text: text.trim() } : { kind });
  switch (state.kind) {
    case "idle":
      return { kind: "idle" };
    case "dictating":
    case "finishing":
      return withText("dictating", state.caption);
    case "agentListening":
      return withText("listening", state.transcript);
    case "working":
      return withText("working", state.status);
    case "speaking":
      return withText("speaking", state.title);
    case "notice":
      return withText("notice", state.title);
  }
}

/** Live dictation state the overlay renderer reports to the main process. */
export type DictationHudUpdate =
  | { type: "phase"; phase: "listening" | "finishing"; caption: string }
  | { type: "level"; value: number }
  | { type: "error"; message: string }
  /** Flow dictation: the mic reads digital silence (silent), or came back. */
  | { type: "mic"; silent: boolean; device: string };

/** The last few words, for a one-line caption under the notch. */
export function captionTail(text: string, words = 8): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= words) return parts.join(" ");
  return `…${parts.slice(-words).join(" ")}`;
}

/** One stdout line from the helper; null for anything unexpected. */
export function parseNotchOutput(
  line: string
):
  | { type: "ready" }
  | { type: "action"; id: string }
  | { type: "audioRoute"; headphones: boolean; name: string }
  | { type: "ax_result"; id: string; body: Record<string, unknown> }
  | null {
  try {
    const value = JSON.parse(line) as {
      type?: unknown;
      id?: unknown;
      headphones?: unknown;
      name?: unknown;
    };
    if (value.type === "ready") return { type: "ready" };
    if (value.type === "audioRoute" && typeof value.headphones === "boolean") {
      return {
        type: "audioRoute",
        headphones: value.headphones,
        name: typeof value.name === "string" ? value.name : "",
      };
    }
    if (value.type === "action" && typeof value.id === "string" && value.id) {
      return { type: "action", id: value.id };
    }
    if (value.type === "ax_result" && typeof value.id === "string" && value.id) {
      const { type: _type, id, ...body } = value as Record<string, unknown>;
      return { type: "ax_result", id: id as string, body };
    }
  } catch {
    // Not a protocol line.
  }
  return null;
}
