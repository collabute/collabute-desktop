import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import type { BrowserDraft } from "../../../shared/types/browser";
import { collabutePageScript, type PageOp } from "./snapshot-script";

type DraftRead = Omit<BrowserDraft, "hash">;

// Runs the serialized page script against a happy-dom window, the way the
// built-in browser and Flow in Chrome run it: the function's own source, its
// DOM globals bound to that window.
const runOp = (win: Window, op: PageOp, arg: unknown): DraftRead | null => {
  const globals: Record<string, unknown> = {
    window: win,
    document: win.document,
    location: win.location,
    Node: win.Node,
    Event: win.Event,
    MouseEvent: win.MouseEvent,
    HTMLElement: win.HTMLElement,
    HTMLInputElement: win.HTMLInputElement,
    HTMLTextAreaElement: win.HTMLTextAreaElement,
    HTMLSelectElement: win.HTMLSelectElement,
    getComputedStyle: win.getComputedStyle.bind(win),
  };
  const run = new Function(
    ...Object.keys(globals),
    `return (${collabutePageScript.toString()})(${JSON.stringify(op)}, ${JSON.stringify(arg)});`,
  );
  return run(...Object.values(globals));
};

const readDraft = (win: Window, ref: string): DraftRead => {
  const draft = runOp(win, "gmailDraft", { ref });
  if (!draft) throw new Error(`no draft around ${ref}`);
  return draft;
};

// A chip as Gmail draws it: the address on [email] and [data-hovercard-id],
// the name on [name], and the hidden input the form submits.
const chip = (field: string, address: string, name = "") => `
  <div class="vR">
    <span class="vN bfK a3q" email="${address}" ${name ? `name="${name}"` : ""} data-hovercard-id="${address}" tabindex="-1">
      <div class="vT">${name || address}</div>
      <div class="vM" role="button" aria-label="Remove"></div>
    </span>
    <input type="hidden" name="${field}" value="${name ? `${name} &lt;${address}&gt;` : address}">
  </div>`;

interface ComposeSpec {
  id: string;
  sendRef: string;
  to?: string;
  cc?: string;
  bcc?: string;
  typedTo?: string;
  typedCc?: string;
  subject?: string | null;
  body: string;
}

// One compose window, shaped after Gmail's: the header form (from, a
// collapsed recipient summary, to/cc/bcc rows, subject), then the editor,
// then the toolbar with Send. Labels are English here, and nothing reads them.
const compose = (spec: ComposeSpec) => `
  <div class="nH Hd" role="dialog" id="${spec.id}">
    <div class="nH">
      <div class="aYF"><span class="aYF-title">${spec.subject ?? "New Message"}</span></div>
      <div class="M9">
        <form class="bAs" method="POST" enctype="multipart/form-data">
          <input type="hidden" name="draft" value="#msg-a:r-${spec.id}">
          <input type="hidden" name="composeid" value="${spec.id}">
          <input type="hidden" name="from" value="me@example.com">
          <table class="GS"><tbody>
            <tr class="bzf"><td class="eV">
              <div class="aoD hl" tabindex="1">
                <span email="alice@example.com" name="Alice Example">Alice Example</span>,
                <span email="carol@example.net" name="Carol">Carol</span>
              </div>
            </td></tr>
            <tr class="bzf"><td class="eV"><div class="aA6"><span class="gO aQY">To</span></div></td>
              <td class="GS"><div class="wO nr l1">
                ${spec.to ?? ""}
                <textarea rows="1" id=":to-${spec.id}" class="vO" name="to" spellcheck="false" autocomplete="false" aria-label="To" role="combobox" aria-autocomplete="list">${spec.typedTo ?? ""}</textarea>
              </div></td></tr>
            <tr class="bzf"><td class="eV"><div class="aA6"><span class="gO aQY">Cc</span></div></td>
              <td class="GS"><div class="wO nr l1">
                ${spec.cc ?? ""}
                <textarea rows="1" class="vO" name="cc" aria-label="Cc" role="combobox">${spec.typedCc ?? ""}</textarea>
              </div></td></tr>
            <tr class="bzf"><td class="eV"><div class="aA6"><span class="gO aQY">Bcc</span></div></td>
              <td class="GS"><div class="wO nr l1">
                ${spec.bcc ?? ""}
                <textarea rows="1" class="vO" name="bcc" aria-label="Bcc" role="combobox"></textarea>
              </div></td></tr>
          </tbody></table>
          <div class="aoD az6">
            ${spec.subject === null ? "" : `<input name="subjectbox" id=":subject-${spec.id}" class="aoT" placeholder="Subject" aria-label="Subject" value="${spec.subject ?? ""}">`}
          </div>
        </form>
        <table class="iN"><tbody><tr><td class="Ap"><div class="Ar Au">
          <div id=":body-${spec.id}" class="Am Al editable LW-avf tS-tW" hidefocus="true" aria-label="Message Body"
            g_editable="true" role="textbox" aria-multiline="true" contenteditable="true" tabindex="1">${spec.body}</div>
        </div></td></tr></tbody></table>
        <table class="IZ"><tbody><tr class="btC"><td class="gU Up"><div class="J-J5-Ji btA">
          <div id=":send-${spec.id}" class="T-I J-J5-Ji aoO v7 T-I-atl L3" role="button" tabindex="1"
            data-tooltip="Send ‪(Ctrl-Enter)‬" aria-label="Send ‪(Ctrl-Enter)‬" data-collabute-ref="${spec.sendRef}">Send</div>
        </div></td></tr></tbody></table>
      </div>
    </div>
  </div>`;

const DRAFT_A: ComposeSpec = {
  id: "a",
  sendRef: "e41",
  to: chip("to", "alice@example.com", "Alice Example") + chip("to", "bob@example.org"),
  cc: chip("cc", "carol@example.net", "Carol"),
  subject: "Q3 numbers",
  // Block lines only: happy-dom's innerText skips <br>, Chrome's doesn't.
  body: "<div>Hi Alice,</div><div>The <b>numbers</b> are <a href=\"https://x.co\">here</a>.</div><div>Thanks,</div><div>Me</div>",
};
const DRAFT_B: ComposeSpec = {
  id: "b",
  sendRef: "e77",
  to: chip("to", "dave@example.com", "Dave"),
  subject: "Lunch?",
  body: "<div>Noon works.</div>",
};

// Gmail with the inbox behind and two compose windows docked side by side.
const gmail = (...composes: ComposeSpec[]) => {
  const win = new Window({ url: "https://mail.google.com/mail/u/0/#inbox" });
  win.document.body.innerHTML = `
    <div class="nH">
      <div role="main" class="nH bkK">
        <div class="G-atb"><div role="button" class="T-I J-J5-Ji" data-collabute-ref="e3" aria-label="Archive">Archive</div></div>
        <table class="F cf zt"><tbody><tr class="zA zE"><td><span email="news@example.com" name="News">News</span></td></tr></tbody></table>
      </div>
      <div class="dw"><div class="nH"><div class="nH aJl nn">
        ${composes.map((spec) => `<div class="nH nn">${compose(spec)}</div>`).join("")}
      </div></div></div>
    </div>`;
  return win;
};

describe("gmailDraft", () => {
  it("reads the draft around its own Send, with two drafts open", () => {
    const win = gmail(DRAFT_A, DRAFT_B);
    expect(runOp(win, "gmailDraft", { ref: "e41" })).toEqual({
      site: "gmail",
      to: ["Alice Example <alice@example.com>", "bob@example.org"],
      cc: ["Carol <carol@example.net>"],
      bcc: [],
      subject: "Q3 numbers",
      body: "Hi Alice,\nThe numbers are here.\nThanks,\nMe",
    });
    expect(runOp(win, "gmailDraft", { ref: "e77" })).toEqual({
      site: "gmail",
      to: ["Dave <dave@example.com>"],
      cc: [],
      bcc: [],
      subject: "Lunch?",
      body: "Noon works.",
    });
  });

  it("returns the whole body as plain text, never truncated or as HTML", () => {
    const long = Array.from({ length: 2_000 }, (_, i) => `<div>Line ${i} with <i>some</i> text &amp; more</div>`).join("");
    const draft = readDraft(gmail({ ...DRAFT_A, body: long }), "e41");
    const lines = draft.body.split("\n");
    expect(lines).toHaveLength(2_000);
    expect(lines[1_999]).toBe("Line 1999 with some text & more");
    expect(draft.body).not.toContain("<");
  });

  it("puts bcc recipients in bcc", () => {
    const draft = readDraft(gmail({ ...DRAFT_A, bcc: chip("bcc", "eve@example.com") }), "e41");
    expect(draft.bcc).toEqual(["eve@example.com"]);
    expect(draft.to).toHaveLength(2);
  });

  it("is null while a recipient field holds unconfirmed typed text", () => {
    expect(runOp(gmail({ ...DRAFT_A, typedTo: "frank@exa" }), "gmailDraft", { ref: "e41" })).toBeNull();
    expect(runOp(gmail({ ...DRAFT_A, typedCc: "Frank" }), "gmailDraft", { ref: "e41" })).toBeNull();
    // The other draft's typing doesn't affect this one.
    expect(runOp(gmail(DRAFT_A, { ...DRAFT_B, typedTo: "x" }), "gmailDraft", { ref: "e41" })).not.toBeNull();
  });

  it("is null without a recipient address", () => {
    expect(runOp(gmail({ ...DRAFT_A, to: "", cc: "" }), "gmailDraft", { ref: "e41" })).toBeNull();
  });

  it("is null when a chip has no real address", () => {
    const group = `<div class="vR"><span class="vN" data-hovercard-id="group:team-123" name="Team">Team</span></div>`;
    expect(runOp(gmail({ ...DRAFT_A, to: DRAFT_A.to + group }), "gmailDraft", { ref: "e41" })).toBeNull();
  });

  it("is null when the chips and the submitted fields disagree", () => {
    const orphanChip = `<div class="vR"><span class="vN" email="mallory@example.com">mallory@example.com</span></div>`;
    expect(runOp(gmail({ ...DRAFT_A, to: DRAFT_A.to + orphanChip }), "gmailDraft", { ref: "e41" })).toBeNull();
    const twoInOne = `<input type="hidden" name="to" value="x@example.com, y@example.com">`;
    expect(runOp(gmail({ ...DRAFT_A, to: DRAFT_A.to + twoInOne }), "gmailDraft", { ref: "e41" })).toBeNull();
  });

  it("is null without a subject field", () => {
    expect(runOp(gmail({ ...DRAFT_A, subject: null }), "gmailDraft", { ref: "e41" })).toBeNull();
  });

  it("is null outside a compose, or for an unknown ref", () => {
    const win = gmail(DRAFT_A, DRAFT_B);
    expect(runOp(win, "gmailDraft", { ref: "e3" })).toBeNull();
    expect(runOp(win, "gmailDraft", { ref: "e999" })).toBeNull();
    expect(runOp(win, "gmailDraft", {})).toBeNull();
  });

  it("is null when the element sits above both drafts", () => {
    const win = gmail(DRAFT_A, DRAFT_B);
    const dock = win.document.querySelector(".aJl");
    expect(dock).not.toBeNull();
    dock?.setAttribute("data-collabute-ref", "e90");
    expect(runOp(win, "gmailDraft", { ref: "e90" })).toBeNull();
  });

  it("reads chips alone when there are no hidden fields", () => {
    const newChip = (address: string, name: string) =>
      `<div class="afV" data-hovercard-id="${address}" data-name="${name}" role="option"><div class="akl">${name}</div></div>`;
    const win = gmail({ ...DRAFT_A, to: newChip("alice@example.com", "Alice Example"), cc: "" });
    const draft = readDraft(win, "e41");
    expect(draft.to).toEqual(["Alice Example <alice@example.com>"]);
    expect(draft.cc).toEqual([]);
  });
});
