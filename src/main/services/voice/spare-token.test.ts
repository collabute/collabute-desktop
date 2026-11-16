import { describe, expect, it } from "bun:test";
import { createSpareTokens } from "./spare-token";

function setup() {
  let clock = 0;
  let minted = 0;
  const spares = createSpareTokens({
    mint: async (key) => `${key}#${++minted}`,
    maxAgeMs: 1_000,
    now: () => clock,
  });
  return {
    spares,
    advance: (ms: number) => {
      clock += ms;
    },
    minted: () => minted,
  };
}

describe("spare transcription tokens", () => {
  it("mints on first use and keeps the next one ready", async () => {
    const { spares, minted } = setup();
    expect(await spares.take("dev")).toBe("dev#1");
    expect(minted()).toBe(2);
    expect(await spares.take("dev")).toBe("dev#2");
    expect(minted()).toBe(3);
  });

  it("mints no spare when asked not to keep one", async () => {
    const { spares, minted } = setup();
    expect(await spares.take("dev", false)).toBe("dev#1");
    expect(minted()).toBe(1);
    await spares.take("dev");
    expect(await spares.take("dev", false)).toBe("dev#3");
    expect(minted()).toBe(3);
  });

  it("drops a spare that is too old", async () => {
    const { spares, advance } = setup();
    await spares.take("dev");
    advance(1_500);
    expect(await spares.take("dev")).toBe("dev#3");
  });

  it("never hands a spare to a different API", async () => {
    const { spares } = setup();
    await spares.take("dev");
    expect(await spares.take("prod")).toBe("prod#3");
  });

  it("mints again when the spare failed", async () => {
    let calls = 0;
    const spares = createSpareTokens({
      mint: async () => {
        calls += 1;
        if (calls === 2) throw new Error("rate limited");
        return `t${calls}`;
      },
      maxAgeMs: 1_000,
    });
    expect(await spares.take("dev")).toBe("t1");
    expect(await spares.take("dev")).toBe("t3");
  });

  it("forgets the spare on clear", async () => {
    const { spares } = setup();
    await spares.take("dev");
    spares.clear();
    expect(await spares.take("dev")).toBe("dev#3");
  });
});
