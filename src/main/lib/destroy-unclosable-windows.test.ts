import { describe, expect, it } from "bun:test";
import {
  destroyUnclosableWindows,
  type ClosableWindow,
} from "./destroy-unclosable-windows";

function fakeWindow(options: { closable: boolean; destroyed?: boolean }) {
  const window = {
    destroyed: options.destroyed ?? false,
    isDestroyed: () => window.destroyed,
    isClosable: () => options.closable,
    destroy: () => {
      window.destroyed = true;
    },
  };
  return window satisfies ClosableWindow;
}

describe("destroyUnclosableWindows", () => {
  it("destroys windows that would cancel the update's close-all", () => {
    const overlay = fakeWindow({ closable: false });
    const pill = fakeWindow({ closable: false });

    expect(destroyUnclosableWindows([overlay, pill])).toBe(2);
    expect(overlay.destroyed).toBe(true);
    expect(pill.destroyed).toBe(true);
  });

  it("leaves closable windows for the normal close", () => {
    const main = fakeWindow({ closable: true });

    expect(destroyUnclosableWindows([main])).toBe(0);
    expect(main.destroyed).toBe(false);
  });

  it("skips windows that are already destroyed", () => {
    const gone = fakeWindow({ closable: false, destroyed: true });
    let destroyCalls = 0;
    gone.destroy = () => {
      destroyCalls += 1;
    };

    expect(destroyUnclosableWindows([gone])).toBe(0);
    expect(destroyCalls).toBe(0);
  });
});
