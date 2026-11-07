import { describe, expect, it } from "bun:test";
import { includesModule, toModuleIdPath } from "./module-id";

describe("toModuleIdPath", () => {
  it("turns Windows separators into forward slashes", () => {
    expect(
      toModuleIdPath("D:\\a\\collabute-desktop\\src\\renderer\\main-window.tsx")
    ).toBe("D:/a/collabute-desktop/src/renderer/main-window.tsx");
  });

  it("leaves POSIX paths alone", () => {
    expect(toModuleIdPath("/home/me/app/src/renderer/main-window.tsx")).toBe(
      "/home/me/app/src/renderer/main-window.tsx"
    );
  });
});

describe("includesModule", () => {
  const windowsIds = [
    "D:/a/collabute-desktop/src/renderer/App.tsx",
    "D:/a/collabute-desktop/src/renderer/main-window.tsx",
  ];

  it("finds a module from a Windows path.resolve() result", () => {
    expect(
      includesModule(
        windowsIds,
        "D:\\a\\collabute-desktop\\src\\renderer\\main-window.tsx"
      )
    ).toBe(true);
  });

  it("finds a module from a POSIX path", () => {
    expect(
      includesModule(
        ["/home/me/app/src/renderer/main-window.tsx"],
        "/home/me/app/src/renderer/main-window.tsx"
      )
    ).toBe(true);
  });

  it("does not match a different module", () => {
    expect(
      includesModule(
        windowsIds,
        "D:\\a\\collabute-desktop\\src\\renderer\\index.tsx"
      )
    ).toBe(false);
  });
});
