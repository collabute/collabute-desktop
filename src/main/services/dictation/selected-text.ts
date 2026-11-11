import { frontPid } from "./focused-field";
import { loadKoffi } from "./load-koffi";

/** Where the user's selection is: the app in front and its focused element. */
export interface SelectionTarget {
  pid: number;
  /** The focused AXUIElement (retained), or null; release when done. */
  element: unknown;
  /** AXSelectedText, or null when the app doesn't expose it. */
  selected: string | null;
}

export interface SelectionReader {
  read: () => Promise<SelectionTarget | null>;
  sameElement: (a: SelectionTarget, b: SelectionTarget) => boolean;
  release: (target: SelectionTarget) => void;
}

const kCFStringEncodingUTF8 = 0x08000100;
/** Longer selections read as null; the copy fallback measures them. */
const MAX_SELECTED_CHARS = 40_000;
const MESSAGING_TIMEOUT_S = 0.25;
const SECURE = "AXSecureTextField";

type Native = (...args: unknown[]) => unknown;
type AsyncNative = Native & { async: (...args: unknown[]) => void };

let reader: SelectionReader | null | undefined;

/**
 * Reads the selection in the app in front through macOS Accessibility, with
 * the grant dictation already has. Password fields and Collabute's own
 * windows read as null, as does any failure.
 */
export function selectionReader(): SelectionReader | null {
  if (reader !== undefined) return reader;
  reader = null;
  if (process.platform !== "darwin") return null;
  const koffi = loadKoffi();
  if (!koffi) return null;
  try {
    const services = koffi.load(
      "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices"
    );
    const foundation = koffi.load(
      "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
    );
    const appElement = services.func(
      "void* AXUIElementCreateApplication(int32 pid)"
    ) as Native;
    const copyAttribute = services.func(
      "int32 AXUIElementCopyAttributeValue(void* element, void* attribute, _Out_ void** value)"
    ) as AsyncNative;
    const setTimeoutFor = services.func(
      "int32 AXUIElementSetMessagingTimeout(void* element, float seconds)"
    ) as Native;
    const createString = foundation.func(
      "void* CFStringCreateWithCString(void* alloc, const char* text, uint32 encoding)"
    ) as Native;
    const typeId = foundation.func("uint64 CFGetTypeID(void* value)") as Native;
    const stringTypeId = Number(
      (foundation.func("uint64 CFStringGetTypeID()") as Native)()
    );
    const stringLength = foundation.func(
      "int64 CFStringGetLength(void* text)"
    ) as Native;
    const getCString = foundation.func(
      "bool CFStringGetCString(void* text, void* buffer, int64 size, uint32 encoding)"
    ) as Native;
    const equal = foundation.func("bool CFEqual(void* a, void* b)") as Native;
    const release = foundation.func("void CFRelease(void* value)") as Native;

    const name = (value: string) =>
      createString(null, value, kCFStringEncodingUTF8);
    const FOCUSED = name("AXFocusedUIElement");
    const ROLE = name("AXRole");
    const SUBROLE = name("AXSubrole");
    const SELECTED = name("AXSelectedText");

    const copy = (element: unknown, attribute: unknown) =>
      new Promise<unknown>((resolve) => {
        const out: unknown[] = [null];
        copyAttribute.async(element, attribute, out, (error: unknown, code: unknown) =>
          resolve(!error && Number(code) === 0 ? out[0] : null)
        );
      });

    /** A CFString as text (released), or null for anything else. */
    const text = (value: unknown, max: number): string | null => {
      if (!value) return null;
      try {
        if (Number(typeId(value)) !== stringTypeId) return null;
        const length = Number(stringLength(value));
        if (length > max) return null;
        const buffer = Buffer.alloc(length * 4 + 1);
        if (!getCString(value, buffer, buffer.length, kCFStringEncodingUTF8)) {
          return null;
        }
        return buffer.toString("utf8", 0, buffer.indexOf(0));
      } finally {
        release(value);
      }
    };

    reader = {
      read: async () => {
        let element: unknown = null;
        try {
          const pid = await frontPid();
          if (!pid || pid === process.pid) return null;
          const app = appElement(pid);
          if (!app) return null;
          try {
            setTimeoutFor(app, MESSAGING_TIMEOUT_S);
            element = await copy(app, FOCUSED);
          } finally {
            release(app);
          }
          if (!element) return { pid, element: null, selected: null };
          setTimeoutFor(element, MESSAGING_TIMEOUT_S);
          const role = text(await copy(element, ROLE), 64);
          const subrole = text(await copy(element, SUBROLE), 64);
          if (role === SECURE || subrole === SECURE) return null;
          const selected = text(await copy(element, SELECTED), MAX_SELECTED_CHARS);
          const target = { pid, element, selected };
          element = null;
          return target;
        } catch {
          return null;
        } finally {
          if (element) release(element);
        }
      },
      sameElement: (a, b) => {
        if (!a.element || !b.element) return a.element === b.element;
        try {
          return Boolean(equal(a.element, b.element));
        } catch {
          return false;
        }
      },
      release: (target) => {
        if (!target.element) return;
        try {
          release(target.element);
        } catch {
          // Already gone.
        }
      },
    };
  } catch (error) {
    console.warn("[Dictation] Accessibility selection reading is unavailable", error);
    reader = null;
  }
  return reader;
}
