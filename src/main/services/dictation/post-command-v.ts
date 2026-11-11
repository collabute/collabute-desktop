import { loadKoffi } from "./load-koffi";

const kCGEventSourceStateCombinedSessionState = 0;
// Posting after the session tap keeps our own ⌘ listener from hearing the paste.
const kCGAnnotatedSessionEventTap = 2;
const kVK_ANSI_V = 9;
const kVK_ANSI_C = 8;
const kCGEventFlagMaskCommand = 0x00100000;

type PostCommandKey = (keycode: number) => void;

let poster: PostCommandKey | null | undefined;

/**
 * Sends ⌘V to the focused app through CoreGraphics. This needs only the
 * Accessibility grant the dictation shortcut already uses; AppleScript's
 * System Events route also needs Automation, which our hardened-runtime build
 * cannot get. Returns false when CoreGraphics is unavailable.
 */
export function postCommandV(): boolean {
  const post = resolvePoster();
  if (!post) return false;
  post(kVK_ANSI_V);
  return true;
}

/** ⌘C, the same way: copies the selection of the focused app (Transforms). */
export function postCommandC(): boolean {
  const post = resolvePoster();
  if (!post) return false;
  post(kVK_ANSI_C);
  return true;
}

function resolvePoster(): PostCommandKey | null {
  if (poster !== undefined) return poster;
  poster = null;

  const koffi = loadKoffi();
  if (!koffi) return null;

  try {
    const graphics = koffi.load(
      "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"
    );
    const foundation = koffi.load(
      "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
    );
    const createSource = graphics.func(
      "void* CGEventSourceCreate(int32 stateID)"
    );
    const createKeyEvent = graphics.func(
      "void* CGEventCreateKeyboardEvent(void* source, uint16 keycode, bool keyDown)"
    );
    const setFlags = graphics.func(
      "void CGEventSetFlags(void* event, uint64 flags)"
    );
    const postEvent = graphics.func("void CGEventPost(uint32 tap, void* event)");
    const release = foundation.func("void CFRelease(void* value)");

    poster = (keycode) => {
      const source = createSource(kCGEventSourceStateCombinedSessionState);
      try {
        for (const keyDown of [true, false]) {
          const event = createKeyEvent(source, keycode, keyDown);
          if (!event) throw new Error("CGEventCreateKeyboardEvent failed");
          try {
            setFlags(event, kCGEventFlagMaskCommand);
            postEvent(kCGAnnotatedSessionEventTap, event);
          } finally {
            release(event);
          }
        }
      } finally {
        if (source) release(source);
      }
    };
  } catch (error) {
    console.warn("[Dictation] CoreGraphics paste is unavailable", error);
  }
  return poster;
}
