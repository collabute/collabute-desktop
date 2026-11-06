import { describe, expect, test } from "bun:test";
import {
  HUD_CONTENT_SECURITY_POLICY,
  HUD_ORIGIN,
  hudFileFor,
  hudRequestAllowed,
} from "./windows-hud-electron";

describe("the HUD session", () => {
  test("serves only the HUD page and its own built assets", () => {
    expect(hudFileFor("/hud.html")).toBe("hud.html");
    expect(hudFileFor("/assets/hud-C8g3pHdR.js")).toBe(
      "assets/hud-C8g3pHdR.js"
    );
    expect(hudFileFor("/assets/hud-Bu3d5yPG.css")).toBe(
      "assets/hud-Bu3d5yPG.css"
    );
    // The main window's page and bundle aren't the HUD's.
    expect(hudFileFor("/index.html")).toBeNull();
    expect(hudFileFor("/assets/index-abc.js")).toBeNull();
    expect(hudFileFor("/assets/hud-x.js.map")).toBeNull();
    expect(hudFileFor("/assets/../index.html")).toBeNull();
    expect(hudFileFor("/assets/hud-../../secret.js")).toBeNull();
    expect(hudFileFor("/")).toBeNull();
  });

  test("lets through only its own origin, or the dev server in dev", () => {
    const built = {
      pageUrl: `${HUD_ORIGIN}/hud.html`,
      preloadPath: "/x/hud-preload.js",
      rendererDir: "/x/renderer/main_window",
    };
    expect(hudRequestAllowed(`${HUD_ORIGIN}/assets/hud-a.js`, built)).toBe(
      true
    );
    for (const url of [
      "https://example.com/",
      "http://127.0.0.1:5173/hud.html",
      "ws://localhost:5173/",
      "file:///C:/Windows/win.ini",
      "collabute-app://evil.example/hud.html",
      "data:text/plain,hi",
    ]) {
      expect(hudRequestAllowed(url, built)).toBe(false);
    }
    const dev = {
      pageUrl: "http://127.0.0.1:5173/hud.html",
      preloadPath: "/x/hud-preload.js",
    };
    expect(hudRequestAllowed("http://127.0.0.1:5173/src/main.ts", dev)).toBe(
      true
    );
    expect(hudRequestAllowed("ws://127.0.0.1:5173/", dev)).toBe(true);
    expect(hudRequestAllowed("https://example.com/", dev)).toBe(false);
    expect(hudRequestAllowed(`${HUD_ORIGIN}/hud.html`, dev)).toBe(false);
  });

  test("the policy allows its own scripts and styles and no network", () => {
    const directives = new Map(
      HUD_CONTENT_SECURITY_POLICY.split(";").map((part) => {
        const [name, ...values] = part.trim().split(/\s+/);
        return [name, values.join(" ")] as const;
      })
    );
    expect(directives.get("default-src")).toBe("'none'");
    expect(directives.get("script-src")).toBe("'self'");
    expect(directives.get("style-src")).toBe("'self'");
    expect(directives.get("connect-src")).toBe("'none'");
    expect(HUD_CONTENT_SECURITY_POLICY).not.toContain("unsafe");
    expect(HUD_CONTENT_SECURITY_POLICY).not.toContain("http");
  });
});
