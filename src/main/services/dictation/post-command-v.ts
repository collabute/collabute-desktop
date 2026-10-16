import { loadKoffi } from "./load-koffi";

const kCGEventSourceStateCombinedSessionState = 0;
// Posting after the session tap keeps our own ⌘ listener from hearing the paste.
const kCGAnnotatedSessionEventTap = 2;
const kVK_ANSI_V = 9;
const kCGEventFlagMaskCommand = 0x00100000;

type PostCommandV = () => void;

let poster: PostCommandV | null | undefined;

/**
 * Sends ⌘V to the focused app through CoreGraphics. This needs only the
 * Accessibility grant the dictation shortcut already uses; AppleScript's
 * System Events route also needs Automation, which our hardened-runtime build
 * cannot get. Returns false when CoreGraphics is unavailable.
 */
export function postCommandV(): boolean {
  const post = resolvePoster();
  if (!post) return false;
  post();
  return true;
}

function resolvePoster(): PostCommandV | null {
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

    poster = () => {
      const source = createSource(kCGEventSourceStateCombinedSessionState);
      try {
        for (const keyDown of [true, false]) {
          const event = createKeyEvent(source, kVK_ANSI_V, keyDown);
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
