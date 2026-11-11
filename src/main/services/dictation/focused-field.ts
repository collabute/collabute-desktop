import { execFile } from "node:child_process";
import { loadKoffi } from "./load-koffi";

/** The focused text field, read through macOS Accessibility. */
export interface FocusedField {
  /** The field's AXUIElement (retained): compare with sameField, then release. */
  element: unknown;
  value: string;
}

export interface FocusedFieldReader {
  read: () => Promise<FocusedField | null>;
  sameField: (a: FocusedField, b: FocusedField) => boolean;
  release: (field: FocusedField) => void;
}

const kCFStringEncodingUTF8 = 0x08000100;
/** Longer documents aren't read; a dictated fix is looked for in short fields. */
const MAX_FIELD_CHARS = 20_000;
/** A busy app can't hold up a read for long. */
const MESSAGING_TIMEOUT_S = 0.25;
const TEXT_ROLES = new Set(["AXTextField", "AXTextArea", "AXComboBox"]);
const SECURE = "AXSecureTextField";

type Native = (...args: unknown[]) => unknown;
type AsyncNative = Native & { async: (...args: unknown[]) => void };

let reader: FocusedFieldReader | null | undefined;

/** `pid = 123` (or `"pid"=123`) in lsappinfo's line for the app in front. */
export function parseLsappinfoPid(output: string): number | null {
  const pid = Number(output.match(/(?:^|[\s"])pid"?\s*=\s*(\d+)/im)?.[1]);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

export function frontPid(): Promise<number | null> {
  return new Promise((resolve) => {
    execFile(
      "/bin/sh",
      ["-c", 'lsappinfo info -only pid "$(lsappinfo front)"'],
      { timeout: 500 },
      (error, stdout) => resolve(error ? null : parseLsappinfoPid(stdout))
    );
  });
}

/**
 * Reads the value of the field the user is typing in, macOS only, with the
 * Accessibility grant dictation already has. The text stays on this Mac; it's
 * only compared with what was just pasted. Password fields, Collabute's own
 * windows and anything that isn't a plain text field read as null, as does
 * any failure.
 */
export function focusedFieldReader(): FocusedFieldReader | null {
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
    const VALUE = name("AXValue");

    // Off the main thread: the app answers over IPC and may be slow.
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
          // The system-wide element can't answer for some apps; the app in
          // front always can.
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
          if (!element) return null;
          setTimeoutFor(element, MESSAGING_TIMEOUT_S);
          const role = text(await copy(element, ROLE), 64);
          const subrole = text(await copy(element, SUBROLE), 64);
          if (!role || !TEXT_ROLES.has(role) || role === SECURE || subrole === SECURE) {
            return null;
          }
          const value = text(await copy(element, VALUE), MAX_FIELD_CHARS);
          if (value === null) return null;
          const field = { element, value };
          element = null;
          return field;
        } catch {
          return null;
        } finally {
          if (element) release(element);
        }
      },
      sameField: (a, b) => {
        try {
          return Boolean(equal(a.element, b.element));
        } catch {
          return false;
        }
      },
      release: (field) => {
        try {
          release(field.element);
        } catch {
          // Already gone.
        }
      },
    };
  } catch (error) {
    console.warn("[Dictation] Accessibility field reading is unavailable", error);
    reader = null;
  }
  return reader;
}
