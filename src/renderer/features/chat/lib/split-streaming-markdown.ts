export interface StreamingMarkdownParts {
  stable: string;
  tail: string;
}

const FENCE_LINE = /^( {0,3})(`{3,}|~{3,})(.*)$/;

/**
 * Closed fences and paragraphs that already end in a blank line stay in
 * `stable`. The open fence, or the last unfinished paragraph, stays in `tail`.
 * Finished replies are entirely stable so they render once.
 */
export const splitStreamingMarkdown = (
  markdown: string,
  isStreaming: boolean
): StreamingMarkdownParts => {
  if (!isStreaming || markdown.length === 0) {
    return { stable: markdown, tail: "" };
  }

  const lines = markdown.split("\n");
  const { openStart, lastClosedEnd } = scanFences(lines);
  if (openStart >= 0) {
    return {
      stable: lines.slice(0, openStart).join("\n"),
      tail: lines.slice(openStart).join("\n"),
    };
  }

  if (lastClosedEnd >= 0) {
    const afterFence = lines.slice(lastClosedEnd + 1);
    const hasBlankAfterFence = afterFence.some((line) => line.trim() === "");
    if (!hasBlankAfterFence) {
      return {
        stable: lines.slice(0, lastClosedEnd + 1).join("\n"),
        tail: afterFence.join("\n"),
      };
    }
  }

  let lastBlankLine = -1;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if ((lines[index] ?? "").trim() === "") {
      lastBlankLine = index;
      break;
    }
  }

  if (lastBlankLine < 0) {
    return { stable: "", tail: markdown };
  }

  return {
    stable: lines.slice(0, lastBlankLine + 1).join("\n"),
    tail: lines.slice(lastBlankLine + 1).join("\n"),
  };
};

const scanFences = (
  lines: string[]
): { openStart: number; lastClosedEnd: number } => {
  let openMarker = "";
  let openStart = -1;
  let lastClosedEnd = -1;

  for (let index = 0; index < lines.length; index += 1) {
    const match = FENCE_LINE.exec(lines[index] ?? "");
    if (!match) continue;

    const marker = match[2] ?? "";
    const info = match[3] ?? "";

    if (!openMarker) {
      openMarker = marker;
      openStart = index;
      continue;
    }

    const closes =
      marker[0] === openMarker[0] &&
      marker.length >= openMarker.length &&
      info.trim() === "";

    if (closes) {
      lastClosedEnd = index;
      openMarker = "";
      openStart = -1;
    }
  }

  return { openStart, lastClosedEnd };
};
