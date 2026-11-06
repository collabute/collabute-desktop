import { describe, expect, it } from "bun:test";
import { openSurfaceLink } from "./open-surface-link";

describe("openSurfaceLink", () => {
  it("opens the link", async () => {
    const opened: string[] = [];
    const warned: string[] = [];
    await openSurfaceLink(
      "https://example.com/a",
      async (url) => {
        opened.push(url);
      },
      (message) => warned.push(message)
    );
    expect(opened).toEqual(["https://example.com/a"]);
    expect(warned).toEqual([]);
  });

  it("logs a failure by host, without the query", async () => {
    const url = "https://mail.example.com/reset?token=secret123";
    const warned: string[] = [];
    await openSurfaceLink(
      url,
      () => Promise.reject(new Error(`Failed to open ${url}`)),
      (message) => warned.push(message)
    );
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain("mail.example.com");
    expect(warned[0]).not.toContain("secret123");
    expect(warned[0]).not.toContain("token=");
  });

  it("catches an opener that throws before returning a promise", async () => {
    const warned: string[] = [];
    await openSurfaceLink(
      "https://example.com/?q=1",
      () => {
        throw new Error("boom");
      },
      (message) => warned.push(message)
    );
    expect(warned).toEqual([
      "[VoiceAgent] couldn't open a surface link to example.com: boom",
    ]);
  });
});
