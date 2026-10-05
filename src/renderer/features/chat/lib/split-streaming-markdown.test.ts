import { describe, expect, it } from "bun:test";
import { splitStreamingMarkdown } from "./split-streaming-markdown";

describe("splitStreamingMarkdown", () => {
  it("keeps a finished reply entirely stable", () => {
    const markdown = "Hello\n\n```ts\nconst n = 1;\n```\n\nDone";
    expect(splitStreamingMarkdown(markdown, false)).toEqual({
      stable: markdown,
      tail: "",
    });
  });

  it("puts an open fence in the tail and leaves the closed prefix stable", () => {
    const markdown = "Intro\n\n```ts\nconst n = 1;\n```\n\n```js\nconst x =";
    expect(splitStreamingMarkdown(markdown, true)).toEqual({
      stable: "Intro\n\n```ts\nconst n = 1;\n```\n",
      tail: "```js\nconst x =",
    });
  });

  it("puts only the unfinished paragraph in the tail", () => {
    const markdown = "First paragraph.\n\nSecond is still";
    expect(splitStreamingMarkdown(markdown, true)).toEqual({
      stable: "First paragraph.\n",
      tail: "Second is still",
    });
  });

  it("treats a reply with no blank line as entirely open", () => {
    expect(splitStreamingMarkdown("Still typing", true)).toEqual({
      stable: "",
      tail: "Still typing",
    });
  });

  it("keeps a closed fence stable while the next line is still streaming", () => {
    const markdown = "Intro\n\n```ts\nconst n = 1;\n```\nStill typing";
    expect(splitStreamingMarkdown(markdown, true)).toEqual({
      stable: "Intro\n\n```ts\nconst n = 1;\n```",
      tail: "Still typing",
    });
  });

  it("closes a fence when the closing marker is indented", () => {
    const markdown = "```ts\nconst n = 1;\n  ```\nNext";
    expect(splitStreamingMarkdown(markdown, true)).toEqual({
      stable: "```ts\nconst n = 1;\n  ```",
      tail: "Next",
    });
  });
});
