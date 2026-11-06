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
    expect(warned).toEqual([
      "[VoiceAgent] couldn't open a surface link to mail.example.com (Error)",
    ]);
  });

  it("never logs the message, even with the URL percent-encoded", async () => {
    const url = "https://mail.example.com/reset?token=secret123";
    const warned: string[] = [];
    await openSurfaceLink(
      url,
      () => Promise.reject(new Error(`Failed to open ${encodeURI(url).replace("=", "%3D")}`)),
      (message) => warned.push(message)
    );
    expect(warned).toHaveLength(1);
    expect(warned[0]).not.toContain("secret123");
    expect(warned[0]).not.toContain("Failed to open");
  });

  it("logs the error's name and code", async () => {
    const warned: string[] = [];
    const error = Object.assign(new TypeError("https://x.example/?t=secret"), {
      code: "ERR_INVALID_URL",
    });
    await openSurfaceLink(
      "https://x.example/?t=secret",
      () => Promise.reject(error),
      (message) => warned.push(message)
    );
    expect(warned).toEqual([
      "[VoiceAgent] couldn't open a surface link to x.example (TypeError, ERR_INVALID_URL)",
    ]);
  });

  it("drops a name or code that isn't a plain identifier", async () => {
    const warned: string[] = [];
    await openSurfaceLink(
      "https://x.example/",
      () => Promise.reject({ name: "https://x.example/?t=secret", code: 42 }),
      (message) => warned.push(message)
    );
    expect(warned).toEqual(["[VoiceAgent] couldn't open a surface link to x.example (42)"]);
  });

  it("logs a thrown non-error by host alone", async () => {
    const warned: string[] = [];
    await openSurfaceLink(
      "https://x.example/?t=secret",
      () => Promise.reject("https://x.example/?t=secret"),
      (message) => warned.push(message)
    );
    expect(warned).toEqual(["[VoiceAgent] couldn't open a surface link to x.example"]);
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
      "[VoiceAgent] couldn't open a surface link to example.com (Error)",
    ]);
  });
});
