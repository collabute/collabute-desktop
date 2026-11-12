import { describe, expect, it } from "bun:test";
import { getToolLabel, toGerund } from "./types";

describe("tool labels for unmapped tools", () => {
  it("drops a silent e: Delegating, not Delegateing", () => {
    expect(getToolLabel("delegateToAgent")).toBe("Delegating to agent");
    expect(getToolLabel("delegateToAgent", "complete")).toBe(
      "Delegated to agent"
    );
    expect(getToolLabel("delegateToAgent", "error")).toBe(
      "Couldn't delegate to agent"
    );
  });

  it("forms other gerunds the same way", () => {
    expect(toGerund("delegate")).toBe("delegating");
    expect(toGerund("write")).toBe("writing");
    expect(toGerund("use")).toBe("using");
    expect(toGerund("see")).toBe("seeing");
    expect(toGerund("stop")).toBe("stopping");
    expect(toGerund("plan")).toBe("planning");
    expect(toGerund("steer")).toBe("steering");
    expect(toGerund("answer")).toBe("answering");
    expect(toGerund("open")).toBe("opening");
    expect(toGerund("follow")).toBe("following");
    expect(toGerund("fix")).toBe("fixing");
  });

  it("labels the other Mac job tools", () => {
    expect(getToolLabel("stopAgentJob")).toBe("Stopping agent job");
    expect(getToolLabel("steerAgentJob")).toBe("Steering agent job");
  });
});
