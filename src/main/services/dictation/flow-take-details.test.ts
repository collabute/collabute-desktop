import { describe, expect, it } from "bun:test";
import { countFlowFixes, flowCategoryForApp } from "./flow-take-details";

describe("flowCategoryForApp", () => {
  it("maps bundle ids", () => {
    expect(flowCategoryForApp({ bundleId: "com.apple.mail" })).toBe("email");
    expect(flowCategoryForApp({ bundleId: "com.tinyspeck.slackmacgap" })).toBe("work_message");
    expect(flowCategoryForApp({ bundleId: "com.apple.MobileSMS" })).toBe("personal_message");
    expect(flowCategoryForApp({ bundleId: "com.openai.chat" })).toBe("ai_prompt");
    expect(flowCategoryForApp({ bundleId: "notion.id" })).toBe("document");
    expect(flowCategoryForApp({ bundleId: "com.microsoft.VSCode" })).toBe("code");
    expect(flowCategoryForApp({ bundleId: "com.googlecode.iterm2" })).toBe("code");
  });

  it("falls back to the app name, then other", () => {
    expect(flowCategoryForApp({ app: "Microsoft Teams" })).toBe("work_message");
    expect(flowCategoryForApp({ app: "Claude" })).toBe("ai_prompt");
    expect(flowCategoryForApp({ app: "WhatsApp" })).toBe("personal_message");
    expect(flowCategoryForApp({ app: "Cursor" })).toBe("code");
    expect(flowCategoryForApp({ app: "Google Chrome", bundleId: "com.google.chrome" })).toBe("other");
    expect(flowCategoryForApp({})).toBe("other");
  });
});

describe("countFlowFixes", () => {
  it("is zero when nothing changed but case and punctuation", () => {
    expect(countFlowFixes("hello there how are you", "Hello there, how are you?")).toBe(0);
    expect(countFlowFixes("", "")).toBe(0);
  });

  it("counts each removed filler once", () => {
    expect(countFlowFixes("um so I think uh we should go", "So I think we should go.")).toBe(2);
    expect(countFlowFixes("you know you know it works", "It works.")).toBe(1);
  });

  it("counts a replacement and a snippet expansion once each", () => {
    expect(countFlowFixes("send it to jon tomorrow", "Send it to John tomorrow.")).toBe(1);
    expect(countFlowFixes("thanks sig", "Thanks Best regards, Sam Lee, Collabute")).toBe(1);
  });

  it("counts a change at either end", () => {
    expect(countFlowFixes("okay so the plan", "The plan")).toBe(1);
    expect(countFlowFixes("the plan", "")).toBe(1);
  });

  it("estimates very long takes without the grid", () => {
    const before = Array.from({ length: 800 }, (_, i) => `w${i}`).join(" ");
    const after = Array.from({ length: 700 }, (_, i) => `x${i}`).join(" ");
    expect(countFlowFixes(before, after)).toBe(100);
  });
});
