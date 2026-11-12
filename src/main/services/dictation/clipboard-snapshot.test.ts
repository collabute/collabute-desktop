import { describe, expect, it } from "bun:test";
import { snapshotClipboard } from "./clipboard-snapshot";

interface FakeImage {
  name: string;
  isEmpty: () => boolean;
}

function fakeClipboard(
  formats: string[],
  content: { text?: string; html?: string; rtf?: string; image?: FakeImage }
) {
  const reads: string[] = [];
  const empty: FakeImage = { name: "empty", isEmpty: () => true };
  return {
    reads,
    reader: {
      availableFormats: () => formats,
      readText: () => {
        reads.push("text");
        return content.text ?? "";
      },
      readHTML: () => {
        reads.push("html");
        return content.html ?? "";
      },
      readRTF: () => {
        reads.push("rtf");
        return content.rtf ?? "";
      },
      readImage: () => {
        reads.push("image");
        return content.image ?? empty;
      },
    },
  };
}

const picture: FakeImage = { name: "picture", isEmpty: () => false };

describe("snapshotClipboard", () => {
  it("keeps a picture-only clipboard as just the picture, with no text entry", () => {
    const { reader, reads } = fakeClipboard(["image/png"], { image: picture });
    const saved = snapshotClipboard(reader);
    expect(saved).toEqual({ image: picture });
    expect("text" in saved).toBe(false);
    expect(reads).toEqual(["image"]);
  });

  it("keeps plain text", () => {
    const { reader } = fakeClipboard(["text/plain"], { text: "hello" });
    expect(snapshotClipboard(reader)).toEqual({ text: "hello" });
  });

  it("keeps every format the clipboard reports, and only those", () => {
    const { reader } = fakeClipboard(
      ["text/plain", "text/html", "text/rtf", "image/png"],
      { text: "hi", html: "<b>hi</b>", rtf: "{\\rtf1 hi}", image: picture }
    );
    expect(snapshotClipboard(reader)).toEqual({
      text: "hi",
      html: "<b>hi</b>",
      rtf: "{\\rtf1 hi}",
      image: picture,
    });
  });

  it("leaves out formats that aren't reported, even if a read would return something", () => {
    const { reader, reads } = fakeClipboard(["text/html"], {
      text: "stale",
      html: "<i>x</i>",
    });
    expect(snapshotClipboard(reader)).toEqual({ html: "<i>x</i>" });
    expect(reads).toEqual(["html"]);
  });

  it("drops an image format whose picture reads back empty", () => {
    const { reader } = fakeClipboard(["image/png"], {});
    expect(snapshotClipboard(reader)).toEqual({});
  });

  it("saves an empty clipboard as nothing", () => {
    const { reader, reads } = fakeClipboard([], {});
    expect(snapshotClipboard(reader)).toEqual({});
    expect(reads).toEqual([]);
  });
});
