import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { MessageQueue } from "../hooks/use-message-queue";
import { QueuedMessages } from "./queued-messages";

function queueWith(
  items: MessageQueue["items"],
  editingId: string | null = null
): MessageQueue {
  const noop = () => {};
  return {
    items,
    editingId,
    enqueue: noop,
    steer: noop,
    update: noop,
    remove: noop,
    setEditingId: noop,
  };
}

describe("QueuedMessages", () => {
  it("renders nothing when the queue is empty", () => {
    const html = renderToStaticMarkup(
      <QueuedMessages queue={queueWith([])} isReplying />
    );
    expect(html).toBe("");
  });

  it("lists each queued message with send, edit, and remove", () => {
    const html = renderToStaticMarkup(
      <QueuedMessages
        queue={queueWith([
          { id: "a", message: "Draft the follow-up email" },
          {
            id: "b",
            message: "Compare with last week",
            attachments: [new File(["x"], "notes.pdf")],
          },
        ])}
        isReplying
      />
    );
    expect(html).toContain("Draft the follow-up email");
    expect(html).toContain("Compare with last week");
    expect(html).toContain("1 file");
    expect(html).toContain("Sends when Collabute finishes replying");
    expect(html.match(/Send now/g)).toHaveLength(2);
    expect(html.match(/aria-label="Edit queued message"/g)).toHaveLength(2);
    expect(html.match(/aria-label="Remove queued message"/g)).toHaveLength(2);
  });

  it("swaps the row for an editor while editing", () => {
    const html = renderToStaticMarkup(
      <QueuedMessages
        queue={queueWith([{ id: "a", message: "Draft the email" }], "a")}
        isReplying={false}
      />
    );
    expect(html).toContain("<textarea");
    expect(html).toContain("Draft the email");
    expect(html).not.toContain("Send now");
    expect(html).toContain("Waiting to send");
  });
});
