import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageResponse } from "@renderer/features/chat/components/message";
import {
  OPENMOJI_RESPONSE_STYLE_HINT,
  transformOpenMojiTree,
} from "./openmoji";

describe("OpenMoji Markdown transform", () => {
  it("replaces approved emoji with semantic OpenMoji elements", () => {
    const tree = {
      type: "root",
      children: [{ type: "text", value: "🔴 Critical, then ✅ complete." }],
    };

    transformOpenMojiTree(tree);

    expect(tree.children).toEqual([
      {
        type: "element",
        tagName: "openmoji",
        properties: { code: "1F534", label: "Critical" },
        children: [],
      },
      { type: "text", value: " Critical, then " },
      {
        type: "element",
        tagName: "openmoji",
        properties: { code: "2705", label: "Complete" },
        children: [],
      },
      { type: "text", value: " complete." },
    ]);
  });

  it("does not replace emoji inside code", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "code",
          children: [{ type: "text", value: "const marker = '🔴'" }],
        },
      ],
    };

    transformOpenMojiTree(tree);

    expect(tree.children[0]?.children).toEqual([
      { type: "text", value: "const marker = '🔴'" },
    ]);
  });

  it("leaves unapproved emoji untouched", () => {
    const tree = {
      type: "root",
      children: [{ type: "text", value: "Keep 🙂 as text." }],
    };

    transformOpenMojiTree(tree);

    expect(tree.children).toEqual([
      { type: "text", value: "Keep 🙂 as text." },
    ]);
  });

  it("supports warning markers with or without an emoji variation selector", () => {
    const tree = {
      type: "root",
      children: [{ type: "text", value: "⚠ Warning and ⚠️ warning." }],
    };

    transformOpenMojiTree(tree);

    expect(
      tree.children.filter(
        (child) => child.type === "element" && child.tagName === "openmoji"
      )
    ).toHaveLength(2);
  });

  it("renders an accessible branded glyph through Streamdown", () => {
    const html = renderToStaticMarkup(
      <MessageResponse>## 🔴 Critical work</MessageResponse>
    );

    expect(html).toContain('data-openmoji="1F534"');
    expect(html).toContain('aria-label="Critical"');
    expect(html).toContain("openmoji-inline");
    expect(html).not.toContain("🔴");
  });

  it("constrains the assistant to the approved visual vocabulary", () => {
    expect(OPENMOJI_RESPONSE_STYLE_HINT).toContain(
      "Use only these approved markers"
    );
    expect(OPENMOJI_RESPONSE_STYLE_HINT).toContain(
      "Do not use any other emoji"
    );
    expect(OPENMOJI_RESPONSE_STYLE_HINT).toContain(
      "four columns or fewer"
    );
  });
});
