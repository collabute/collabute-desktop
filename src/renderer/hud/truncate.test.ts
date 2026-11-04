import { describe, expect, test } from "bun:test";
import { truncateHead } from "./truncate";

/** Every character is 10px wide. */
const measure = (value: string) => Array.from(value).length * 10;

describe("truncateHead", () => {
  test("leaves text that fits alone", () => {
    expect(truncateHead("hello", 50, measure)).toBe("hello");
  });

  test("keeps the newest words and marks the cut at the start", () => {
    expect(truncateHead("one two three four", 100, measure)).toBe("…hree four");
    expect(
      measure(truncateHead("one two three four", 100, measure))
    ).toBeLessThanOrEqual(100);
  });

  test("drops the space after the cut", () => {
    expect(truncateHead("aaaa bbbb", 50, measure)).toBe("…bbbb");
  });

  test("counts characters, not UTF-16 units", () => {
    expect(truncateHead("سلام دنیا 👋🏽", 60, measure)).toBe("…یا 👋🏽");
  });

  test("an impossibly narrow room still shows the ellipsis", () => {
    expect(truncateHead("hello", 5, measure)).toBe("…");
  });
});
