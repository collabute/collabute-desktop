import { describe, expect, it } from "bun:test";
import { ackTopic } from "./ack-phrases";

describe("ack topic", () => {
  const cases: Array<[string, string]> = [
    [
      "In the background, look up the top three AI agents and let me know when it's done",
      "background",
    ],
    ["Remember that I prefer morning meetings", "remember"],
    ["What did we decide in my last meeting?", "meetings"],
    ["What meetings do I have tomorrow?", "calendar"],
    ["Am I free on Friday afternoon", "calendar"],
    ["Any unread emails from Ali?", "email"],
    ["What's on my task list?", "tasks"],
    ["Create a Linear issue for the login bug", "tasks"],
    ["Send Ali a message saying I'm running late", "create"],
    ["Look up the latest news about OpenAI", "lookup"],
    ["What time is it in Tokyo?", "lookup"],
    ["Why is the sky blue?", "question"],
    ["Thanks", "general"],
    ["فردا چه جلساتی دارم", "general"],
  ];
  for (const [text, topic] of cases) {
    it(`"${text}" is ${topic}`, () => {
      expect(ackTopic(text)).toBe(topic as never);
    });
  }
});
