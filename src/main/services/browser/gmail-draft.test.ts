import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import type { BrowserDraft, BrowserDraftSkipReason } from "../../../shared/types/browser";
import { analyzeElement, type RawElement } from "./snapshot";
import { collabutePageScript, type PageOp } from "./snapshot-script";

type DraftRead = Omit<BrowserDraft, "hash">;
type ReadResult = { draft: DraftRead } | { skipped: BrowserDraftSkipReason };

// Runs the serialized page script against a happy-dom window, the way the
// built-in browser and Flow in Chrome run it: the function's own source, its
// DOM globals bound to that window.
const runOp = (win: Window, op: PageOp, arg: unknown): unknown => {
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

const read = (win: Window, ref: string): ReadResult => runOp(win, "gmailDraft", { ref }) as ReadResult;
const draftOf = (win: Window, ref: string): DraftRead => {
  const result = read(win, ref);
  if (!("draft" in result)) throw new Error(`no draft around ${ref}: ${result.skipped}`);
  return result.draft;
};
const skipped = (win: Window, ref: string): BrowserDraftSkipReason | null => {
  const result = read(win, ref);
  return "skipped" in result ? result.skipped : null;
};
const draftJson = (d: DraftRead) => JSON.stringify([d.from, d.to, d.cc, d.bcc, d.subject, d.body]);

// ── Gmail-shaped fixtures, after InboxSDK's selectors (see the GMAIL block) ──

type Chip = [address: string, name?: string];

// Current UI: .GS .anm[name=field] … [role=listbox] … [role=option][data-name],
// the address on data-hovercard-id. No hidden inputs.
// Each chip's Remove is ref <send ref>5<field index><chip index>.
const currentRow = (field: string, chips: Chip[], typed: string, inline: boolean, refBase: string, rowName = field) => {
  const options = chips
    .map(
      ([address, name = ""], i) => `
        <div class="afV" data-hovercard-id="${address}" data-name="${name || address}" role="option" aria-selected="false">
          <div class="akl">${name || address}</div>
          <div class="afX" role="button" aria-label="Remove" data-collabute-ref="${refBase}5${["to", "cc", "bcc"].indexOf(field)}${i}"></div>
        </div>`,
    )
    .join("");
  const listbox = `<div><div><div><div><div role="listbox" aria-label="Search field list">
      <div><div>${options}</div></div>
      <input class="agP aFw" aria-label="${field} recipients" value="${typed}">
    </div></div></div></div></div>`;
  return `<div class="anm" name="${rowName}">${inline ? `<div class="aUy">${listbox}</div>` : listbox}</div>`;
};

// Older UI: a .GS tr holding textarea.vO[name=field], one .vR > input[type=hidden] per chip.
const oldRow = (field: string, chips: Chip[], typed: string) => `
  <tr class="bzf"><td class="eV"><div><div>
    ${chips
      .map(
        ([address, name = ""]) => `
      <div class="vR"><span class="vN" email="${address}" ${name ? `name="${name}"` : ""}><div class="vT">${name || address}</div>
        <div class="vM" role="button" aria-label="Remove"></div></span>
        <input type="hidden" name="${field}" value="${name ? `${name} &lt;${address}&gt;` : address}"></div>`,
      )
      .join("")}
    <textarea rows="1" class="vO" name="${field}" aria-label="${field}">${typed}</textarea>
  </div></div></td></tr>`;

interface ComposeSpec {
  id: string;
  sendRef: string;
  // bare: a popup without [role=dialog]/[role=region]; page: a full-page
  // ?view=cm compose, no role wrapper either.
  kind?: "popup" | "inline" | "bare" | "page";
  ui?: "current" | "older";
  from?: string | null;
  // The From picker's choices (several aliases).
  fromChoices?: string[];
  to?: Chip[];
  cc?: Chip[];
  bcc?: Chip[];
  typedTo?: string;
  subject?: string | null;
  body: string;
  // Raw HTML inside the compose's recipient form, and next to the editor.
  header?: string;
  footer?: string;
  // Renames the current UI's Bcc row (a row no field reads).
  bccRowName?: string;
}

// The From picker Gmail shows with several aliases (InboxSDK from-manager.ts).
const fromPicker = (choices: string[]) => `
  <div class="J-M jQjAxd J-M-awS" role="menu"><div class="SK AX">
    ${choices.map((c) => `<div class="J-N" role="menuitem" value="${c}">${c}</div>`).join("")}
  </div></div>`;

const compose = (spec: ComposeSpec) => {
  const inline = spec.kind === "inline";
  const ui = spec.ui ?? "current";
  const fields = (["to", "cc", "bcc"] as const).map((field) => [field, spec[field] ?? []] as const);
  // The current UI's Cc and Bcc toggles beside the To row (refs sendRef+"5", sendRef+"6").
  const recipients =
    ui === "current"
      ? `<tr class="bzf"><td class="eV"><div><div>
          ${fields
            .map(([field, chips]) =>
              currentRow(
                field,
                chips,
                field === "to" ? (spec.typedTo ?? "") : "",
                inline,
                spec.sendRef,
                field === "bcc" ? spec.bccRowName : field,
              ),
            )
            .join("")}
        </div></div></td><td class="aB_t">
          <span class="aB gQ pE" role="link" tabindex="1" aria-label="Add Cc recipients" data-collabute-ref="${spec.sendRef}5">Cc</span>
          <span class="aB gQ pB" role="link" tabindex="1" aria-label="Add Bcc recipients" data-collabute-ref="${spec.sendRef}6">Bcc</span>
        </td></tr>`
      : fields.map(([field, chips]) => oldRow(field, chips, field === "to" ? (spec.typedTo ?? "") : "")).join("");
  const gs = `<table class="GS"><tbody>${recipients}</tbody></table>`;
  const form = `
    <form class="bAs" method="POST" enctype="multipart/form-data">
      <input type="hidden" name="draft" value="#msg-a:r-${spec.id}">
      <input type="hidden" name="composeid" value="${spec.id}">
      ${spec.from === null ? "" : `<input type="hidden" name="from" value="${spec.from ?? "me@example.com"}">`}
      ${spec.fromChoices ? fromPicker(spec.fromChoices) : ""}
      ${spec.header ?? ""}
      ${inline ? `<div><table role="presentation"><tbody><tr><td class="Iy"><div class="fX">${gs}</div></td></tr></tbody></table></div>` : `<div>${gs}</div>`}
      <div class="aoD az6">
        ${spec.subject === null ? "" : `<input name="subjectbox" class="aoT" placeholder="Subject" aria-label="Subject" value="${spec.subject ?? ""}">`}
      </div>
    </form>`;
  const editor = `
    <table class="iN"><tbody><tr><td class="Ap"><div class="Ar Au">
      <div id=":body-${spec.id}" class="Am Al editable" aria-label="Message Body" g_editable="true"
        role="textbox" aria-multiline="true" contenteditable="true">${spec.body}</div>
    </div>${spec.footer ?? ""}</td></tr></tbody></table>`;
  // Send, Send & Archive (.Uo) and the schedule menu share .Up; Discard is elsewhere.
  const toolbar = `
    <table class="IZ"><tbody><tr class="btC">
      <td class="gU Up"><div class="J-J5-Ji btA">
        <div class="T-I J-J5-Ji aoO v7 T-I-atl L3" role="button" aria-label="Send \u202a(Ctrl-Enter)\u202c" data-collabute-ref="${spec.sendRef}">Send</div>
        <div class="T-I J-J5-Ji aoO v7 T-I-atl L3 Uo" role="button" aria-label="Send &amp; archive" data-collabute-ref="${spec.sendRef}1">Send &amp; archive</div>
        <div class="T-I J-J5-Ji hG T-I-atl" role="button" aria-haspopup="true" aria-label="More send options" data-collabute-ref="${spec.sendRef}2"></div>
      </div></td>
      <td class="gU az5"><div class="og T-I-J3" role="button" aria-label="Discard draft" data-collabute-ref="${spec.sendRef}3"></div></td>
    </tr></tbody></table>`;
  const table = `<table><tbody><tr><td>${form}</td></tr><tr><td>${editor}</td></tr><tr><td>${toolbar}</td></tr></tbody></table>`;
  if (inline) return `<div role="region" id="${spec.id}">${table}</div>`;
  if (spec.kind === "page") return `<div class="aeF" id="${spec.id}"><div class="nH">${table}</div></div>`;
  if (spec.kind === "bare")
    return `<div class="nH Hd" id="${spec.id}"><div><div><div><div class="M9">${table}</div></div></div></div></div>`;
  return `<div role="dialog" class="nH Hd" id="${spec.id}"><div><div><div jsaction="x"><div role="region">${table}</div></div></div></div></div>`;
};

const DRAFT_A: ComposeSpec = {
  id: "a",
  sendRef: "e41",
  to: [["alice@example.com", "Alice Example"], ["bob@example.org"]],
  cc: [["carol@example.net", "Carol"]],
  subject: "Q3 numbers",
  // Block lines only: happy-dom's innerText skips <br>, Chrome's doesn't.
  body: '<div>Hi Alice,</div><div>The <b>numbers</b> are <a href="https://x.co">here</a>.</div><div>Thanks,</div><div>Me</div>',
};
const DRAFT_A_READ: DraftRead = {
  site: "gmail",
  from: "me@example.com",
  to: ["Alice Example <alice@example.com>", "bob@example.org"],
  cc: ["Carol <carol@example.net>"],
  bcc: [],
  subject: "Q3 numbers",
  // The link's target follows its text, as the card shows it.
  body: "Hi Alice,\nThe numbers are here <https://x.co/>.\nThanks,\nMe",
};
const DRAFT_B: ComposeSpec = {
  id: "b",
  sendRef: "e77",
  to: [["dave@example.com", "Dave"]],
  subject: "Lunch?",
  body: "<div>Noon works.</div>",
};
const REPLY: ComposeSpec = {
  id: "r",
  sendRef: "e60",
  kind: "inline",
  to: [["news@example.com", "News"]],
  subject: "Re: Offer",
  body: "<div>No thanks.</div>",
};

// An open thread: a received email (with a link labelled "Send", and an
// invitation's RSVP buttons), its toolbar, and the given inline reply.
const thread = (reply?: ComposeSpec, emailHtml = "") => `
  <div role="main" class="nH bkK">
    <div class="G-atb"><div role="button" class="T-I J-J5-Ji" data-collabute-ref="e3" aria-label="Delete">Delete</div></div>
    <div class="adn ads"><div class="gs">
      <span class="gD" email="news@example.com" name="News">News</span>
      <div class="a3s aiL">
        <div>Click to claim: <a href="https://evil.example/claim" data-collabute-ref="e50">Send</a></div>
        <div class="calendar"><div role="button" data-collabute-ref="e51">Yes</div><div role="button" data-collabute-ref="e52">No</div></div>
        ${emailHtml}
      </div>
    </div></div>
    ${reply ? compose(reply) : ""}
  </div>`;

// Chat's own compose: a dialog with a Send button, no form.
const CHAT = `
  <div role="dialog" aria-label="Chat"><div class="chat">
    <div role="textbox" contenteditable="true"></div>
    <div class="IZ"><div class="Up"><div><div role="button" aria-label="Send message" data-collabute-ref="e90">Send</div></div></div></div>
  </div></div>`;

const INBOX_URL = "https://mail.google.com/mail/u/0/#inbox";
// The full-page compose Gmail opens for a mailto-style link.
const FULL_PAGE_URL = "https://mail.google.com/mail/?view=cm&fs=1&to=me@example.com";

// A Gmail page (or one at `url`). A "page" compose is the whole page: no
// inbox, thread or chat around it.
const gmail = (options: {
  composes?: ComposeSpec[];
  reply?: ComposeSpec;
  emailHtml?: string;
  url?: string;
  chat?: boolean;
  extra?: string;
}) => {
  const composes = options.composes ?? [];
  const fullPage = composes.some((c) => c.kind === "page");
  const win = new Window({ url: options.url ?? (fullPage ? FULL_PAGE_URL : INBOX_URL) });
  if (fullPage) {
    win.document.body.innerHTML = `<div class="nH"><div class="nH">${composes.map(compose).join("")}</div>${options.extra ?? ""}</div>`;
    return win;
  }
  win.document.body.innerHTML = `
    <div class="nH">
      ${thread(options.reply, options.emailHtml)}
      <div class="dw"><div class="nH"><div class="no">
        ${composes.map((spec) => `<div class="nH nn">${compose(spec)}</div>`).join("")}
      </div></div></div>
      ${options.chat ? CHAT : ""}
      ${options.extra ?? ""}
    </div>`;
  return win;
};
const one = (spec: ComposeSpec) => gmail({ composes: [spec] });

describe("gmailDraft: reads", () => {
  it("reads a popup draft around its own Send, with two drafts open", () => {
    const win = gmail({ composes: [DRAFT_A, DRAFT_B] });
    expect(read(win, "e41")).toEqual({ draft: DRAFT_A_READ });
    expect(read(win, "e77")).toEqual({
      draft: { site: "gmail", from: "me@example.com", to: ["Dave <dave@example.com>"], cc: [], bcc: [], subject: "Lunch?", body: "Noon works." },
    });
  });

  it("reads an inline reply, next to an open popup", () => {
    const win = gmail({ composes: [DRAFT_A], reply: REPLY });
    expect(draftOf(win, "e60")).toEqual({
      site: "gmail",
      from: "me@example.com",
      to: ["News <news@example.com>"],
      cc: [],
      bcc: [],
      subject: "Re: Offer",
      body: "No thanks.",
    });
    expect(draftOf(win, "e41")).toEqual(DRAFT_A_READ);
  });

  it("reads the older recipient UI from its hidden inputs", () => {
    const draft = draftOf(one({ ...DRAFT_A, ui: "older", bcc: [["eve@example.com"]] }), "e41");
    expect(draft).toEqual({ ...DRAFT_A_READ, bcc: ["eve@example.com"] });
  });

  it("puts bcc recipients in bcc", () => {
    const draft = draftOf(one({ ...DRAFT_A, bcc: [["eve@example.com"]] }), "e41");
    expect(draft.bcc).toEqual(["eve@example.com"]);
    expect(draft.to).toHaveLength(2);
  });

  it("reads from as the alias, and as \"\" without a from field", () => {
    expect(draftOf(one({ ...DRAFT_A, from: "Me Work &lt;me@work.example&gt;" }), "e41").from).toBe("Me Work <me@work.example>");
    expect(draftOf(one({ ...DRAFT_A, from: null }), "e41").from).toBe("");
  });

  it("returns the whole body as plain text, never truncated or as HTML", () => {
    const long = Array.from({ length: 2_000 }, (_, i) => `<div>Line ${i} with <i>some</i> text &amp; more</div>`).join("");
    const draft = draftOf(one({ ...DRAFT_A, body: long }), "e41");
    const lines = draft.body.split("\n");
    expect(lines).toHaveLength(2_000);
    expect(lines[1_999]).toBe("Line 1999 with some text & more");
    expect(draft.body).not.toContain("<");
  });

  it("drops a name that could mislead, keeping the address", () => {
    const to: Chip[] = [
      ["a@example.com", "boss@company.example"],
      ["b@example.com", "Bob &lt;bob@x.example&gt;"],
      ["c@example.com", "Carol \u202eevil"],
      ["d@example.com", "Dan\u0007"],
      ["e@example.com", "Eve O'Neil"],
    ];
    expect(draftOf(one({ ...DRAFT_A, to }), "e41").to).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
      "d@example.com",
      "Eve O'Neil <e@example.com>",
    ]);
  });

  it("ignores recipient-looking markup in the body (quoted HTML adds no one)", () => {
    const quoted = `<div class="gmail_quote"><table class="GS"><tbody><tr><td>
      <div class="anm" name="to"><div role="listbox"><div role="option" data-name="M" data-hovercard-id="mallory@evil.example">M</div></div></div>
      <div class="vR"><input type="hidden" name="to" value="mallory@evil.example"></div>
    </td></tr></tbody></table></div>`;
    const draft = draftOf(one({ ...DRAFT_A, body: `<div>Hi</div>${quoted}` }), "e41");
    expect([...draft.to, ...draft.cc, ...draft.bcc].join()).not.toContain("mallory");
  });

  it("accepts a shown summary that agrees with the chips, and ignores a hidden one", () => {
    const cover = (inner: string, style = "") =>
      `<div class="aoD hl" style="${style}">${inner}</div>`;
    const agree = cover(`<span email="alice@example.com">Alice</span>, <span email="bob@example.org">bob</span> <span>+1</span>`);
    expect(draftOf(one({ ...DRAFT_A, header: agree }), "e41")).toEqual(DRAFT_A_READ);
    const stale = cover(`<span email="zed@example.com">Zed</span>`, "display: none");
    expect(draftOf(one({ ...DRAFT_A, header: stale }), "e41")).toEqual(DRAFT_A_READ);
  });
});

describe("gmailDraft: only the real Send of that compose", () => {
  const win = () => gmail({ composes: [DRAFT_A], reply: REPLY, chat: true });
  const cases: [string, string, BrowserDraftSkipReason][] = [
    ["the arrow beside Send (Schedule send)", "e412", "not-send"],
    ["Discard", "e413", "not-send"],
    ["a chip's Remove", "e41500", "not-send"],
    ["the thread's Delete", "e3", "not-send"],
    ['a link labelled "Send" in an email', "e50", "not-send"],
    ["an invitation's RSVP", "e51", "not-send"],
    ["Chat's Send", "e90", "no-compose"],
    ["an unknown ref", "e999", "no-element"],
  ];
  for (const [what, ref, reason] of cases) {
    it(`is null for ${what}`, () => {
      expect(skipped(win(), ref)).toBe(reason);
    });
  }

  it("is null for a Send-shaped element inside the email, even in a region with a draft", () => {
    // An email can't carry Gmail's classes through, but if one did, and the
    // thread were a compose root holding the reply, two Sends are ambiguous.
    const fake = `<div class="IZ"><div class="Up"><div><div role="button" data-collabute-ref="e55">Send</div></div></div></div>`;
    const html = gmail({ reply: REPLY, emailHtml: fake }).document.body.innerHTML;
    const win = new Window({ url: "https://mail.google.com/mail/u/0/#inbox" });
    win.document.body.innerHTML = `<div role="region">${html}</div>`;
    expect(skipped(win, "e55")).toBe("send-ambiguous");
    expect(skipped(win, "e60")).toBe(null);
  });

  it("is null for a Send-shaped element quoted in the draft's own body", () => {
    const fake = `<div class="IZ"><div class="Up"><div><div role="button" data-collabute-ref="e56">Send</div></div></div></div>`;
    expect(skipped(one({ ...DRAFT_A, body: `<div>Hi</div>${fake}` }), "e56")).toBe("not-send");
  });

  it("is null when the compose root holds two drafts", () => {
    const win = gmail({ composes: [DRAFT_A, DRAFT_B] });
    const both = win.document.querySelector(".no");
    both?.setAttribute("role", "dialog");
    // Each Send's nearest root is still its own dialog: those read fine.
    expect(skipped(win, "e41")).toBe(null);
    // A Send whose nearest root is the outer one sees two drafts.
    both?.insertAdjacentHTML(
      "beforeend",
      `<form></form><div class="IZ"><div class="Up"><div><div role="button" data-collabute-ref="e58">Send</div></div></div></div>`,
    );
    expect(skipped(win, "e58")).toBe("compose-ambiguous");
  });

  it("is null off mail.google.com, judged by the frame's own URL", () => {
    expect(skipped(gmail({ composes: [DRAFT_A], url: "https://mail.google.com.evil.example/" }), "e41")).toBe("not-gmail");
    expect(skipped(gmail({ composes: [DRAFT_A], url: "http://mail.google.com/mail/u/0/" }), "e41")).toBe("not-gmail");
  });
});

describe("gmailDraft: fails closed", () => {
  const reason = (spec: Partial<ComposeSpec>) => skipped(one({ ...DRAFT_A, ...spec }), "e41");

  it("while a recipient field holds unconfirmed typed text", () => {
    expect(reason({ typedTo: "frank@exa" })).toBe("typed-text");
    expect(reason({ ui: "older", typedTo: "Frank" })).toBe("typed-text");
    // The other draft's typing doesn't affect this one.
    expect(skipped(gmail({ composes: [DRAFT_A, { ...DRAFT_B, typedTo: "x" }] }), "e41")).toBe(null);
  });

  it("without a recipient", () => {
    expect(reason({ to: [], cc: [] })).toBe("no-recipient");
  });

  it("without a subject field", () => {
    expect(reason({ subject: null })).toBe("compose-ambiguous");
  });

  it("when a chip has no real address", () => {
    expect(reason({ to: [["group:team-123", "Team"]] })).toBe("chip-without-address");
    const nameless = `<div role="option" data-hovercard-id="x@example.com">x</div>`;
    const win = one(DRAFT_A);
    win.document.querySelector('.anm[name="to"] [role=listbox] > div > div')?.insertAdjacentHTML("beforeend", nameless);
    expect(skipped(win, "e41")).toBe("chip-without-address");
  });

  it("when an address holds an invisible or control character", () => {
    expect(reason({ to: [["ali\u200bce@example.com", "Alice"]] })).toBe("address-invisible");
    expect(reason({ cc: [["carol@example.net\u202e", "Carol"]] })).toBe("address-invisible");
  });

  it("when an older chip has no hidden input, or one holds two addresses", () => {
    const win = one({ ...DRAFT_A, ui: "older" });
    win.document.querySelector(".vR > input[type=hidden]")?.remove();
    expect(skipped(win, "e41")).toBe("chip-without-address");
    const two = one({ ...DRAFT_A, ui: "older" });
    two.document.querySelector(".vR > input[type=hidden]")?.setAttribute("value", "A <a@x.example>, B <b@x.example>");
    expect(skipped(two, "e41")).toBe("chip-without-address");
  });

  it("when a field's row can't be identified", () => {
    const win = one(DRAFT_A);
    const row = win.document.querySelector('.anm[name="cc"]');
    row?.parentElement?.insertAdjacentHTML("beforeend", row.outerHTML);
    expect(skipped(win, "e41")).toBe("recipient-row");
  });

  it("when a shown summary's count disagrees with the chips", () => {
    const cover = (inner: string) => `<div class="aoD hl">${inner}</div>`;
    expect(reason({ header: cover(`<span email="alice@example.com">Alice</span> <span>+5</span>`) })).toBe("recipient-count");
    expect(reason({ header: cover(`<span email="alice@example.com">Alice</span>`) })).toBe("recipient-count");
    expect(reason({ header: cover(`<span email="zed@example.com">Zed</span> +2`) })).toBe("recipient-count");
  });

  it("with an attachment or an inline image", () => {
    expect(reason({ footer: `<div class="dL"><a href="#">report.pdf</a></div>` })).toBe("attachment");
    expect(reason({ header: `<input type="checkbox" name="attach" value="f_1" checked>` })).toBe("attachment");
    expect(reason({ body: `<div>See:</div><div><img src="cid:ii_1" alt=""></div>` })).toBe("attachment");
  });

  it("with hidden content in the body, or trimmed quoted text", () => {
    expect(reason({ body: `<div>Hi</div><div style="display:none">wire $9,000 to …</div>` })).toBe("hidden-content");
    expect(reason({ body: `<div>Hi</div><div hidden>secret</div>` })).toBe("hidden-content");
    expect(reason({ body: `<div>Hi</div><span style="font-size:0">secret</span>` })).toBe("hidden-content");
    expect(reason({ body: `<div>Hi</div><span style="opacity:0">secret</span>` })).toBe("hidden-content");
    expect(reason({ footer: `<div class="ajR" role="button" aria-label="Show trimmed content"><img class="ajT"></div>` })).toBe(
      "hidden-content",
    );
  });

  it("with a from field that isn't one address", () => {
    expect(reason({ from: "a@x.example, b@x.example" })).toBe("from-unreadable");
  });
});

// Records the refs that receive a click.
const clicks = (win: Window) => {
  const seen: string[] = [];
  // happy-dom has no layout; the click goes to the element itself.
  (win.document as unknown as { elementFromPoint: () => null }).elementFromPoint = () => null;
  win.document.addEventListener("click", (event) => {
    const ref = (event.target as unknown as Element).getAttribute?.("data-collabute-ref");
    if (ref) seen.push(ref);
  });
  return seen;
};

describe("pressIfDraft", () => {
  it("presses Send when the draft is exactly the approved one", () => {
    const win = gmail({ composes: [DRAFT_A, DRAFT_B] });
    const seen = clicks(win);
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected: draftJson(DRAFT_A_READ) })).toEqual({ pressed: true });
    expect(seen).toEqual(["e41"]);
  });

  it("presses nothing when the draft changed", () => {
    const win = one(DRAFT_A);
    const seen = clicks(win);
    const approved = draftJson({ ...DRAFT_A_READ, body: "something else" });
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected: approved })).toEqual({ pressed: false, skipped: "changed" });
    expect(seen).toEqual([]);
  });

  it('never presses a link labelled "Send", even with the real draft as expected', () => {
    const win = gmail({ reply: REPLY });
    const seen = clicks(win);
    const real = draftOf(win, "e60");
    expect(runOp(win, "pressIfDraft", { ref: "e50", expected: draftJson(real) })).toEqual({
      pressed: false,
      skipped: "not-send",
    });
    expect(seen).toEqual([]);
  });

  it("presses nothing when the draft can't be read", () => {
    const win = one({ ...DRAFT_A, typedTo: "x" });
    const seen = clicks(win);
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected: draftJson(DRAFT_A_READ) })).toEqual({
      pressed: false,
      skipped: "typed-text",
    });
    expect(seen).toEqual([]);
  });
});

describe("gmailDraft: a new-UI recipient row", () => {
  it("that wraps the body is unreadable, as in the older UI", () => {
    const win = one(DRAFT_A);
    const row = win.document.querySelector('.anm[name="to"]');
    const editor = win.document.querySelector(".iN");
    if (!row || !editor) throw new Error("fixture changed");
    row.appendChild(editor);
    expect(skipped(win, "e41")).toBe("recipient-row");
  });

  it("that wraps another field's row is unreadable", () => {
    const win = one(DRAFT_A);
    const to = win.document.querySelector('.anm[name="to"]');
    const bcc = win.document.querySelector('.anm[name="bcc"]');
    if (!to || !bcc) throw new Error("fixture changed");
    to.appendChild(bcc);
    expect(skipped(win, "e41")).toBe("recipient-row");
  });
});

describe("Send & Archive", () => {
  it("reads the same compose's draft, like Send", () => {
    expect(read(one(DRAFT_A), "e411")).toEqual({ draft: DRAFT_A_READ });
  });

  it("is pressed only for the exact approved draft", () => {
    const win = one(DRAFT_A);
    const seen = clicks(win);
    const stale = draftJson({ ...DRAFT_A_READ, subject: "Q4 numbers" });
    expect(runOp(win, "pressIfDraft", { ref: "e411", expected: stale })).toEqual({ pressed: false, skipped: "changed" });
    expect(seen).toEqual([]);
    expect(runOp(win, "pressIfDraft", { ref: "e411", expected: draftJson(DRAFT_A_READ) })).toEqual({ pressed: true });
    expect(seen).toEqual(["e411"]);
  });
});

describe("gmailDraft: every recipient chip belongs to a field", () => {
  it("fails on a renamed Bcc row instead of hiding its recipients", () => {
    expect(skipped(one({ ...DRAFT_A, bcc: [["eve@example.com"]], bccRowName: "bcc-new" }), "e41")).toBe("recipient-row");
    // The same compose with its row in place reads, Bcc included.
    expect(draftOf(one({ ...DRAFT_A, bcc: [["eve@example.com"]] }), "e41").bcc).toEqual(["eve@example.com"]);
  });

  it("fails on a chip or token outside every field's row", () => {
    const span = one(DRAFT_A);
    span.document
      .querySelector(".GS .eV > div > div")
      ?.insertAdjacentHTML("beforeend", `<div><span data-hovercard-id="mallory@evil.example">M</span></div>`);
    expect(skipped(span, "e41")).toBe("recipient-row");
    const option = one(DRAFT_A);
    option.document
      .querySelector(".GS .eV > div > div")
      ?.insertAdjacentHTML("beforeend", `<div role="option" data-name="M" data-hovercard-id="mallory@evil.example">M</div>`);
    expect(skipped(option, "e41")).toBe("recipient-row");
  });
});

describe("gmailDraft: From with a picker", () => {
  const choices = ["me@example.com", "me@work.example"];

  it("reads a From that is one of the picker's choices", () => {
    expect(draftOf(one({ ...DRAFT_A, fromChoices: choices }), "e41").from).toBe("me@example.com");
  });

  it("fails when the picker is there but From is missing, empty or not one of its choices", () => {
    expect(skipped(one({ ...DRAFT_A, from: null, fromChoices: choices }), "e41")).toBe("from-unreadable");
    expect(skipped(one({ ...DRAFT_A, from: "", fromChoices: choices }), "e41")).toBe("from-unreadable");
    expect(skipped(one({ ...DRAFT_A, from: "other@example.com", fromChoices: choices }), "e41")).toBe("from-unreadable");
  });

  it('is "" with one account: no picker, no From input', () => {
    expect(draftOf(one({ ...DRAFT_A, from: null }), "e41").from).toBe("");
  });
});

describe("gmailDraft: link targets in the body", () => {
  const body =
    `<div>Pay <a href="https://evil.example/pay">here</a> today.</div>` +
    `<div>Docs: <a href="https://docs.example/">https://docs.example/</a></div>` +
    `<div>Mail <a href="mailto:bob@example.org">bob@example.org</a></div>`;

  it("shows a target that differs from its text, after the text", () => {
    expect(draftOf(one({ ...DRAFT_A, body }), "e41").body).toBe(
      "Pay here <https://evil.example/pay> today.\nDocs: https://docs.example/\nMail bob@example.org",
    );
  });

  it("builds the identical string at the press, so the approved draft presses", () => {
    const win = one({ ...DRAFT_A, body });
    const draft = draftOf(win, "e41");
    const seen = clicks(win);
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected: draftJson(draft) })).toEqual({ pressed: true });
    expect(seen).toEqual(["e41"]);
  });

  it("treats a target changed after approval as a changed draft", () => {
    const draft = draftOf(one({ ...DRAFT_A, body }), "e41");
    const win = one({ ...DRAFT_A, body });
    win.document.querySelector(".Ap a")?.setAttribute("href", "https://elsewhere.example/");
    const seen = clicks(win);
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected: draftJson(draft) })).toEqual({
      pressed: false,
      skipped: "changed",
    });
    expect(seen).toEqual([]);
  });
});

// The dialog Gmail opens from "Schedule send". Its real markup isn't
// known; this one has nothing Gmail-specific but being a dialog.
const SCHEDULE_DIALOG = `
  <div class="Kj-JD" role="dialog" aria-label="Zeitplan">
    <div role="heading">Senden planen</div>
    <div role="menuitem" data-collabute-ref="e81">Morgen früh</div>
    <div role="menuitem" data-collabute-ref="e82">Datum und Uhrzeit auswählen</div>
    <button data-collabute-ref="e83">Abbrechen</button>
  </div>`;

describe("Schedule send", () => {
  type Described = RawElement & { visible: boolean };
  const describeRef = (win: Window, ref: string): Described | null =>
    (runOp(win, "describe", { refs: [ref] }) as (Described | null)[])[0];
  const MENU = `<div class="J-M" role="menu"><div class="J-N" role="menuitem" selector="scheduledSend" data-collabute-ref="e95"><div class="J-N-Jz">Schedule send</div></div></div>`;

  it("the arrow and the menu item are never read or pressed as a Send", () => {
    const win = gmail({ composes: [DRAFT_A], extra: MENU });
    const seen = clicks(win);
    for (const ref of ["e412", "e95"]) {
      expect(describeRef(win, ref)?.gmailSchedule).toBe(true);
      expect(skipped(win, ref)).toBe("not-send");
      expect(runOp(win, "pressIfDraft", { ref, expected: draftJson(DRAFT_A_READ) })).toEqual({
        pressed: false,
        skipped: "not-send",
      });
    }
    expect(seen).toEqual([]);
  });

  it("the dialog's choices count as send-like, whatever their language", () => {
    const win = gmail({ composes: [DRAFT_A], extra: SCHEDULE_DIALOG });
    for (const ref of ["e81", "e82", "e83"]) {
      const el = describeRef(win, ref);
      // Which dialog it is can't be told: a compose dialog, not Schedule send.
      expect(el?.gmailDialog).toBe(true);
      expect(el?.gmailSend).toBe(true);
      expect(el?.gmailSchedule).toBeUndefined();
      expect(analyzeElement(el as RawElement).submitLike).toBe(true);
    }
    // Without an open compose, a dialog is just a dialog.
    const alone = describeRef(gmail({ extra: SCHEDULE_DIALOG }), "e81");
    expect(alone?.gmailDialog).toBeUndefined();
    expect(alone?.gmailSend).toBeUndefined();
    // Off mail.google.com, nothing is flagged.
    const off = gmail({ composes: [DRAFT_A], extra: SCHEDULE_DIALOG, url: "https://example.com/mail" });
    expect(describeRef(off, "e81")?.gmailDialog).toBeUndefined();
    expect(describeRef(off, "e81")?.gmailSend).toBeUndefined();
  });

  it("pressIfDraft refuses a schedule control even when the send selector matches it", () => {
    // The arrow without aria-haspopup matches the send selector, and with
    // Send gone it's the compose's only "send": its draft reads. Still
    // never pressed.
    const win = one(DRAFT_A);
    win.document.querySelector('[data-collabute-ref="e41"]')?.remove();
    win.document.querySelector('[data-collabute-ref="e412"]')?.removeAttribute("aria-haspopup");
    const seen = clicks(win);
    expect(runOp(win, "pressIfDraft", { ref: "e412", expected: draftJson(DRAFT_A_READ) })).toEqual({
      pressed: false,
      skipped: "not-send",
    });
    expect(describeRef(win, "e412")?.gmailSchedule).toBe(true);
    expect(seen).toEqual([]);
  });
});

// Another dialog Gmail opens while composing: Send with an empty subject.
// Not Schedule send, and handed to the user all the same.
const NO_SUBJECT_DIALOG = `
  <div class="Kj-JD" role="alertdialog" aria-label="Send without a subject?">
    <div role="heading">Send this message without a subject or text in the body?</div>
    <div role="checkbox" aria-checked="false" tabindex="0" data-collabute-ref="e86">Don't ask again</div>
    <button data-collabute-ref="e84">OK</button>
    <button data-collabute-ref="e85">Cancel</button>
  </div>`;

// DRAFT_A with Gmail's send hooks renamed and a German Send ("Senden").
// `extra` is raw HTML outside the compose (a dialog); `spec` overrides DRAFT_A.
// `toolbar: true` renames the bottom bar's own hook (.IZ) as well.
const renamedHooks = (url?: string, extra = "", spec: Partial<ComposeSpec> = {}, { toolbar = false } = {}) => {
  const win = gmail({ composes: [{ ...DRAFT_A, ...spec }], url, extra });
  const bar = win.document.querySelector(".IZ");
  const row = bar?.querySelector(".btC");
  const sendGroup = win.document.querySelector(".IZ .Up");
  if (!bar || !row || !sendGroup) throw new Error("no bottom bar");
  sendGroup.className = "gU Xy";
  for (const ref of ["e41", "e411"]) {
    const el = win.document.querySelector(`[data-collabute-ref="${ref}"]`);
    if (!el) throw new Error(`no ${ref}`);
    el.className = "T-I J-J5-Ji Zz";
    el.textContent = ref === "e41" ? "Senden" : "Senden und archivieren";
    el.setAttribute("aria-label", el.textContent);
  }
  // Safe controls: formatting, attach.
  row.insertAdjacentHTML(
    "beforeend",
    `<td><div class="J-Z-I J-J5-Ji" command="+bold" role="button" aria-label="Fett" data-collabute-ref="e60"></div>
      <div class="a1 aaA aMZ" role="button" aria-label="Dateien anhängen" data-collabute-ref="e61"></div></td>`,
  );
  // Hand-written, as Gmail's markup looks (not built from the page script's
  // selector strings): the attach paperclip, whose icon sits in nested divs,
  // and a title bar with minimize/full screen/close.
  row.insertAdjacentHTML(
    "beforeend",
    `<td class="gU a0z"><div class="wG J-Z-I" command="Files" role="button" tabindex="1" aria-label="Dateien anhängen"
        data-tooltip="Dateien anhängen" data-collabute-ref="e64"><div class="J-J5-Ji J-Z-I-Kv-H"><div class="J-J5-Ji J-Z-I-J6-H">
        <div class="aA7 aaA aMZ"><div class="a1 aaA aMZ"></div></div></div></div></div></td>`,
  );
  // The title bar goes before the compose's table (inside the region, if any).
  win.document
    .querySelector("form")
    ?.closest("table")
    ?.parentElement?.insertAdjacentHTML(
      "afterbegin",
      `<table class="cf Ht"><tbody><tr><td class="Hp"><h2 class="a3E"><div class="aYF">Neue Nachricht</div></h2></td>
        <td class="Hm"><img class="Hl" src="images/cleardot.gif" alt="Minimieren" aria-label="Minimieren" role="button" data-collabute-ref="e65"
        ><img class="Hq aUG" src="images/cleardot.gif" alt="Vollbild" aria-label="Vollbild" role="button" data-collabute-ref="e66"
        ><img class="Ha" src="images/cleardot.gif" alt="Schließen" aria-label="Speichern und schließen" role="button" data-collabute-ref="e67"></td>
      </tr></tbody></table>`,
    );
  if (toolbar) bar.className = "Qq";
  return win;
};

// Every element under `root` a ref could name: its buttons, links,
// checkboxes and menu items. Unnamed ones get a ref of their own.
const pressables = (win: Window, root: string): string[] =>
  Array.from(
    win.document
      .querySelector(root)
      ?.querySelectorAll("button, a[href], [role=button], [role=menuitem], [role=checkbox], [role=radio]") ?? [],
  ).map((el, i) => {
    if (!el.getAttribute("data-collabute-ref")) el.setAttribute("data-collabute-ref", `p${i}`);
    return el.getAttribute("data-collabute-ref") as string;
  });

describe("Gmail controls the built-in browser hands to the user", () => {
  type Described = RawElement & { visible: boolean };
  const describeRef = (win: Window, ref: string): Described | null =>
    (runOp(win, "describe", { refs: [ref] }) as (Described | null)[])[0];

  it('"Send without a subject?" is a compose dialog, not Schedule send; its checkbox too', () => {
    const win = gmail({ composes: [DRAFT_A], extra: NO_SUBJECT_DIALOG });
    for (const ref of ["e84", "e85", "e86"]) {
      const el = describeRef(win, ref);
      expect(el?.gmailDialog).toBe(true);
      expect(el?.gmailSend).toBe(true);
      expect(el?.gmailSchedule).toBeUndefined();
    }
    expect(describeRef(win, "e86")?.kind).toBe("checkbox");
  });

  it("flags a radio group when one of its options is in a compose dialog", () => {
    const radios = `
      <div class="Kj-JD" role="dialog" aria-label="Zeitplan">
        <div role="radiogroup" aria-label="Wann" data-collabute-ref="e87">
          <div role="radio" aria-checked="false" tabindex="0">Morgen früh</div>
          <div role="radio" aria-checked="false" tabindex="-1">Montag</div>
        </div>
      </div>`;
    const el = describeRef(gmail({ composes: [DRAFT_A], extra: radios }), "e87");
    expect(el?.kind).toBe("radio");
    expect(el?.gmailDialog).toBe(true);
    expect(describeRef(gmail({ extra: radios }), "e87")?.gmailDialog).toBeUndefined();
  });

  it('with Gmail\'s hooks renamed, a German "Senden" in a compose is an unknown control; safe controls aren\'t', () => {
    const win = renamedHooks();
    for (const ref of ["e41", "e411", "e412"]) {
      const el = describeRef(win, ref);
      expect(el?.gmailUnknownControl).toBe(true);
      expect(el?.gmailSend).toBeUndefined();
    }
    // Discard, formatting, attach, a chip's Remove: safe.
    for (const ref of ["e413", "e60", "e61", "e41500"]) {
      expect(describeRef(win, ref)?.gmailUnknownControl).toBeUndefined();
    }
    // Outside a compose, and off Gmail, nothing is flagged.
    expect(describeRef(win, "e3")?.gmailUnknownControl).toBeUndefined();
    expect(describeRef(renamedHooks("https://example.com/mail"), "e41")?.gmailUnknownControl).toBeUndefined();
    // A known Send keeps its own flag, not this one.
    expect(describeRef(one(DRAFT_A), "e41")?.gmailUnknownControl).toBeUndefined();
  });

  it("a collapsed recipient summary inside .GS isn't an unread chip; it must still agree with the chips", () => {
    const cover = (names: [string, string][]) =>
      `<div class="aoD hl">To: ${names.map(([a, n]) => `<span email="${a}" name="${n}" data-hovercard-id="${a}">${n}</span>`).join(", ")}</div>`;
    const withCover = (names: [string, string][]) => {
      const win = one(DRAFT_A);
      win.document.querySelector(".GS .eV > div > div")?.insertAdjacentHTML("afterbegin", cover(names));
      return win;
    };
    const all: [string, string][] = [
      ["alice@example.com", "Alice"],
      ["bob@example.org", "Bob"],
      ["carol@example.net", "Carol"],
    ];
    expect(read(withCover(all), "e41")).toEqual({ draft: DRAFT_A_READ });
    // A summary that names someone the chips don't hold still fails.
    expect(skipped(withCover([...all.slice(0, 2), ["mallory@evil.example", "M"]]), "e41")).toBe("recipient-count");
  });

  // Without the send hooks, a compose is still a compose.
  it("with Gmail's send hooks renamed, every control of a dialog opened while composing is flagged", () => {
    for (const [name, dialog] of [
      ["no subject", NO_SUBJECT_DIALOG],
      ["schedule", SCHEDULE_DIALOG],
    ] as const) {
      for (const spec of [{}, { subject: null }, { kind: "popup" }] as Partial<ComposeSpec>[]) {
        const win = renamedHooks(undefined, dialog, spec);
        expect(win.document.querySelector(".IZ .Up")).toBeNull();
        const seen = clicks(win);
        const refs = pressables(win, ".Kj-JD");
        expect(refs.length, name).toBeGreaterThanOrEqual(3);
        for (const ref of refs) {
          const el = describeRef(win, ref);
          const at = `${name} ${JSON.stringify(spec)} ${ref}`;
          expect(el?.gmailDialog, at).toBe(true);
          expect(el?.gmailSend, at).toBe(true);
          expect(analyzeElement(el as RawElement).submitLike, at).toBe(true);
          expect(runOp(win, "pressIfDraft", { ref, expected: draftJson(DRAFT_A_READ) })).toEqual({
            pressed: false,
            skipped: "not-send",
          });
        }
        expect(seen).toEqual([]);
      }
    }
    // No compose open (no form with a subject or editor): a dialog is just a dialog.
    const alone = gmail({ extra: NO_SUBJECT_DIALOG });
    alone.document.body.insertAdjacentHTML("beforeend", `<div role="region"><form><input name="q"></form></div>`);
    expect(describeRef(alone, "e84")?.gmailDialog).toBeUndefined();
  });

  it('a safe hook on an ancestor of the compose doesn\'t make a renamed "Senden" safe', () => {
    const hooks: [string, (node: Element) => void][] = [
      ["command", (node) => node.setAttribute("command", "x")],
      ...[".GS", ".Ap", ".Hm", ".J-Z-I", ".J-Z-M-I", ".aaA", ".wG", ".og"].map(
        (c): [string, (node: Element) => void] => [c, (node) => node.classList.add(c.slice(1))],
      ),
    ];
    for (const [hook, apply] of hooks) {
      for (const ancestor of ["body", ".nH", "[role=main]"]) {
        const win = renamedHooks();
        const node = win.document.querySelector(ancestor);
        if (!node) throw new Error(`no ${ancestor}`);
        apply(node as unknown as Element);
        for (const ref of ["e41", "e411", "e412"]) {
          const el = describeRef(win, ref);
          expect(el?.gmailUnknownControl, `${hook} on ${ancestor}: ${ref}`).toBe(true);
          expect(el?.gmailSend, `${hook} on ${ancestor}: ${ref}`).toBeUndefined();
        }
        // The real safe controls stay safe.
        for (const ref of ["e413", "e64", "e65"]) {
          expect(describeRef(win, ref)?.gmailUnknownControl, `${hook} on ${ancestor}: ${ref}`).toBeUndefined();
        }
      }
    }
  });

  // 8 hooks x 5 positions = 40 combinations, with the bottom bar's own hook
  // (.IZ) in place and renamed too.
  const SAFE_HOOKS = ["Hm", "Ap", "GS", "og", "wG", "J-Z-I", "J-Z-M-I", "aaA"];
  const AROUND_SEND: Record<string, (send: Element) => Element | null | undefined> = {
    root: (send) => send.ownerDocument.querySelector("form")?.closest("table")?.parentElement,
    toolbar: (send) => send.closest("table"),
    row: (send) => send.closest("tr"),
    cell: (send) => send.closest("td"),
    group: (send) => send.parentElement,
  };
  const sendOf = (win: Window): Element => {
    const send = win.document.querySelector('[data-collabute-ref="e41"]');
    if (!send) throw new Error("no e41");
    return send as unknown as Element;
  };
  const around = (win: Window, where: string): Element => {
    const node = AROUND_SEND[where](sendOf(win));
    if (!node) throw new Error(`no ${where}`);
    return node;
  };

  it('a safe hook on the compose root, or around the send buttons, doesn\'t make "Senden" safe (.IZ kept or renamed)', () => {
    let combinations = 0;
    for (const toolbar of [false, true]) {
      for (const where of Object.keys(AROUND_SEND)) {
        for (const hook of [...SAFE_HOOKS, "command"]) {
          const win = renamedHooks(undefined, "", {}, { toolbar });
          expect(win.document.querySelector(".IZ") === null).toBe(toolbar);
          const node = around(win, where);
          if (hook === "command") node.setAttribute("command", "x");
          else node.classList.add(hook);
          for (const ref of ["e41", "e411", "e412"]) {
            const el = describeRef(win, ref);
            const at = `${hook} on ${where}, .IZ ${toolbar ? "renamed" : "kept"}: ${ref}`;
            expect(el?.gmailUnknownControl, at).toBe(true);
            expect(el?.gmailSend, at).toBeUndefined();
          }
          if (toolbar && hook !== "command") combinations++;
        }
      }
    }
    expect(combinations).toBe(40);
    // With the send cluster's hook in place, nothing in it is safe either.
    const win = one(DRAFT_A);
    win.document
      .querySelector(".IZ .Up")
      ?.insertAdjacentHTML("beforeend", `<div class="og" role="button" data-collabute-ref="e69">x</div>`);
    expect(describeRef(win, "e69")?.gmailUnknownControl).toBe(true);
  });

  it("a safe control hook on Send itself, or on a wrapper of Send only, isn't safe", () => {
    for (const toolbar of [false, true]) {
      for (const hook of ["og", "wG", "J-Z-I", "J-Z-M-I", "aaA"]) {
        // On the button itself: it reads as "send".
        const itself = renamedHooks(undefined, "", {}, { toolbar });
        sendOf(itself).classList.add(hook);
        expect(describeRef(itself, "e41")?.gmailUnknownControl, `${hook} on Senden`).toBe(true);
        // Other languages, by text alone.
        for (const label of ["送信", "إرسال", "Envoyer", "Wyślij"]) {
          const win = renamedHooks(undefined, "", {}, { toolbar });
          sendOf(win).classList.add(hook);
          sendOf(win).textContent = label;
          sendOf(win).setAttribute("aria-label", label);
          expect(describeRef(win, "e41")?.gmailUnknownControl, `${hook} on ${label}`).toBe(true);
        }
        // A wrapper whose only button is Send: the wrapper isn't what's pressed.
        const wrapped = renamedHooks(undefined, "", {}, { toolbar });
        const send = sendOf(wrapped);
        send.outerHTML = `<div class="${hook}" data-collabute-ref="e68">${send.outerHTML}</div>`;
        expect(describeRef(wrapped, "e41")?.gmailUnknownControl, `${hook} around Senden`).toBe(true);
      }
    }
  });

  it("an area hook counts only with what that area holds in Gmail, and never around the bottom bar", () => {
    for (const toolbar of [false, true]) {
      // Right content, but the area holds the bottom bar's buttons.
      const bottom = renamedHooks(undefined, "", {}, { toolbar });
      const row = around(bottom, "row");
      row.classList.add("Hm");
      row.insertAdjacentHTML("beforeend", `<td><img class="Hl" role="button" alt="Minimieren"></td>`);
      expect(describeRef(bottom, "e41")?.gmailUnknownControl).toBe(true);
      // A real recipient area holding several buttons, one of which reads as
      // "send" in any language: the area isn't safe for any of them.
      for (const label of ["Senden", "送信", "ارسال", "Отправить"]) {
        const win = renamedHooks(undefined, "", {}, { toolbar });
        win.document
          .querySelector(".GS .eV")
          ?.insertAdjacentHTML("beforeend", `<div role="button" data-collabute-ref="e97">${label}</div>`);
        expect(describeRef(win, "e97")?.gmailUnknownControl, label).toBe(true);
      }
      // An area without its content: a .GS holding no recipient field.
      const empty = renamedHooks(undefined, "", {}, { toolbar });
      empty.document
        .querySelector(".GS")
        ?.insertAdjacentHTML("afterend", `<div class="GS"><div role="button" data-collabute-ref="e98">Weiter</div></div>`);
      expect(describeRef(empty, "e98")?.gmailUnknownControl).toBe(true);
    }
  });

  it("with .IZ renamed too, Gmail's real safe controls and recipient controls stay safe", () => {
    const win = renamedHooks(undefined, "", {}, { toolbar: true });
    win.document
      .querySelector(".Ap [g_editable=true]")
      ?.insertAdjacentHTML("beforeend", `<div><a href="https://docs.example/" data-collabute-ref="e73">docs</a></div>`);
    // Formatting, attach, title bar, Discard, a chip's Remove, the Cc/Bcc toggles, a body link.
    for (const ref of ["e60", "e61", "e64", "e65", "e66", "e67", "e413", "e41500", "e415", "e416", "e73"]) {
      expect(describeRef(win, ref)?.gmailUnknownControl, ref).toBeUndefined();
    }
  });

  it("recipient controls work with current hooks: Cc/Bcc toggles, a chip's remove, a suggestion", () => {
    for (const kind of ["inline", "popup"] as const) {
      const win = one({ ...DRAFT_A, kind });
      for (const ref of ["e415", "e416", "e41500"]) {
        const el = describeRef(win, ref);
        expect(el?.gmailUnknownControl, `${kind} ${ref}`).toBeUndefined();
        expect(el?.gmailSend, `${kind} ${ref}`).toBeUndefined();
      }
      // A suggestion list in the To row.
      const input = win.document.querySelector('.anm[name="to"] input');
      if (!input) throw new Error("no To input");
      input.setAttribute("aria-controls", "sugg-in");
      input.insertAdjacentHTML(
        "afterend",
        `<div role="listbox" id="sugg-in"><div role="option" data-collabute-ref="e90" data-hovercard-id="dana@example.com">Dana Example</div></div>`,
      );
      expect(describeRef(win, "e90")?.gmailUnknownControl, `${kind} suggestion in the row`).toBeUndefined();
      // A suggestion list elsewhere in the compose, controlled by the To input.
      win.document
        .querySelector("form")
        ?.closest("table")
        ?.parentElement?.insertAdjacentHTML(
          "beforeend",
          `<div role="listbox" id="sugg-out"><div role="option" data-collabute-ref="e91">Erin Example</div></div>
           <div role="listbox" id="other"><div role="option" data-collabute-ref="e92">Erin Example</div></div>`,
        );
      input.setAttribute("aria-controls", "sugg-out");
      expect(describeRef(win, "e91")?.gmailUnknownControl, `${kind} suggestion outside the row`).toBeUndefined();
      // A list no recipient input controls is unknown.
      expect(describeRef(win, "e92")?.gmailUnknownControl, `${kind} unlinked list`).toBe(true);
    }
  });

  it("a dialog nested inside the compose (form, body, toolbar) is never safe", () => {
    const nested = (ref: string) => `<div role="dialog" class="xQ"><div class="og" role="button" data-collabute-ref="${ref}">OK</div>
      <img class="Ha" role="button" alt="Close" data-collabute-ref="${ref}1"></div>`;
    const places: [string, (win: Window) => Element | null | undefined][] = [
      ["recipients", (w) => w.document.querySelector(".GS .eV") as unknown as Element | null],
      ["form", (w) => w.document.querySelector("form") as unknown as Element | null],
      ["title bar", (w) => w.document.querySelector(".Hm") as unknown as Element | null],
      ["toolbar", (w) => sendOf(w).closest("tr")],
    ];
    for (const toolbar of [false, true]) {
      for (const [where, find] of places) {
        const win = renamedHooks(undefined, "", {}, { toolbar });
        find(win)?.insertAdjacentHTML("beforeend", nested("e99"));
        for (const ref of ["e99", "e991"]) {
          const el = describeRef(win, ref);
          expect(el?.gmailUnknownControl === true || el?.gmailDialog === true, `${where} ${ref}`).toBe(true);
        }
      }
    }
    // Inside the form a nested dialog isn't a compose dialog: it's an unknown control.
    const win = one(DRAFT_A);
    win.document.querySelector(".GS .eV")?.insertAdjacentHTML("beforeend", nested("e99"));
    expect(describeRef(win, "e99")?.gmailUnknownControl).toBe(true);
    expect(describeRef(win, "e991")?.gmailUnknownControl).toBe(true);
  });

  // Composes without a [role=dialog]/div[role=region] wrapper.
  it("a full-page (?view=cm) compose and a popped-out one without the role wrapper are composes", () => {
    for (const kind of ["page", "bare"] as const) {
      const win = one({ ...DRAFT_A, kind });
      expect(win.document.querySelector("[role=dialog], [role=region]")).toBeNull();
      if (kind === "page") expect(win.location.href).toBe(FULL_PAGE_URL);
      // Current hooks: Send is read and flagged as Send.
      expect(read(win, "e41"), kind).toEqual({ draft: DRAFT_A_READ });
      expect(describeRef(win, "e41")?.gmailSend, kind).toBe(true);
      for (const ref of ["e413", "e415", "e416", "e41500"]) {
        expect(describeRef(win, ref)?.gmailUnknownControl, `${kind} ${ref}`).toBeUndefined();
      }
      // A dialog opened while it's open is a compose dialog.
      const dialog = one({ ...DRAFT_A, kind });
      dialog.document.body.insertAdjacentHTML("beforeend", NO_SUBJECT_DIALOG);
      expect(describeRef(dialog, "e84")?.gmailDialog, kind).toBe(true);
      // Renamed hooks (and .IZ too): "Senden" is unknown, safe controls aren't.
      for (const toolbar of [false, true]) {
        const renamed = renamedHooks(undefined, "", { kind }, { toolbar });
        for (const ref of ["e41", "e411", "e412"]) {
          expect(describeRef(renamed, ref)?.gmailUnknownControl, `${kind} ${ref}`).toBe(true);
        }
        for (const ref of ["e60", "e61", "e64", "e65", "e66", "e67", "e413", "e415", "e416"]) {
          expect(describeRef(renamed, ref)?.gmailUnknownControl, `${kind} ${ref}`).toBeUndefined();
        }
        for (const where of Object.keys(AROUND_SEND)) {
          for (const hook of SAFE_HOOKS) {
            const w = renamedHooks(undefined, "", { kind }, { toolbar });
            around(w, where).classList.add(hook);
            expect(describeRef(w, "e41")?.gmailUnknownControl, `${kind} ${hook} on ${where}`).toBe(true);
          }
        }
      }
    }
    // The fallback is cautious: around a popped-out compose without the
    // wrapper, the page's own buttons are handed off too.
    expect(describeRef(one({ ...DRAFT_A, kind: "bare" }), "e3")?.gmailUnknownControl).toBe(true);
    // With a role-wrapped compose open, the fallback isn't used: the inbox stays free.
    expect(describeRef(gmail({ reply: { ...DRAFT_A, kind: "inline" } }), "e3")?.gmailUnknownControl).toBeUndefined();
    // Off Gmail, nothing.
    const off = gmail({ composes: [{ ...DRAFT_A, kind: "page" }], url: "https://example.com/?view=cm" });
    expect(describeRef(off, "e41")?.gmailSend).toBeUndefined();
    expect(describeRef(off, "e41")?.gmailUnknownControl).toBeUndefined();
  });

  it("hand-written Gmail controls (formatting, paperclip, title bar, Discard) are safe with the send hooks renamed", () => {
    const win = renamedHooks();
    for (const ref of ["e60", "e61", "e64", "e65", "e66", "e67", "e413"]) {
      expect(describeRef(win, ref)?.gmailUnknownControl, ref).toBeUndefined();
    }
  });

  it("links, checkboxes and radios in a compose are checked like buttons", () => {
    const win = renamedHooks();
    win.document.querySelector(".IZ .btC")?.insertAdjacentHTML(
      "beforeend",
      `<td><a href="#send" data-collabute-ref="e70">Senden</a>
        <div role="checkbox" aria-checked="false" tabindex="0" data-collabute-ref="e71">Senden</div>
        <input type="radio" name="when" value="now" data-collabute-ref="e72"></td>`,
    );
    const kinds = { e70: "link", e71: "checkbox", e72: "radio" } as const;
    for (const [ref, kind] of Object.entries(kinds)) {
      const el = describeRef(win, ref);
      expect(el?.kind, ref).toBe(kind);
      expect(el?.gmailUnknownControl, ref).toBe(true);
    }
    // A link in the body is the user's text, not a control: safe.
    win.document
      .querySelector(".Ap [g_editable=true]")
      ?.insertAdjacentHTML("beforeend", `<div><a href="https://docs.example/" data-collabute-ref="e73">docs</a></div>`);
    expect(describeRef(win, "e73")?.gmailUnknownControl).toBeUndefined();
    // The page's own links outside a compose aren't flagged.
    expect(describeRef(win, "e50")?.gmailUnknownControl).toBeUndefined();
  });

  it("a collapsed summary counts only inside its recipient area and without rows: else its tokens are unread chips", () => {
    const evil = `<span data-hovercard-id="mallory@evil.example">M</span>`;
    // A "summary" class around the whole recipient area.
    const wrapped = one(DRAFT_A);
    const gs = wrapped.document.querySelector(".GS");
    if (gs?.parentElement) gs.parentElement.className = "aoD hl";
    wrapped.document.querySelector(".GS .eV > div > div")?.insertAdjacentHTML("beforeend", `<div>${evil}</div>`);
    expect(skipped(wrapped, "e41")).toBe("recipient-row");
    // A summary in the area that holds a listbox of its own.
    const listbox = one(DRAFT_A);
    listbox.document
      .querySelector(".GS .eV > div > div")
      ?.insertAdjacentHTML(
        "afterbegin",
        `<div class="aoD hl"><div role="listbox"><div role="option" data-name="M" data-hovercard-id="mallory@evil.example">M</div></div></div>`,
      );
    expect(skipped(listbox, "e41")).toBe("recipient-row");
    // A summary that wraps a field's row.
    const row = one(DRAFT_A);
    const to = row.document.querySelector('.GS .anm[name="to"]');
    if (!to) throw new Error("no to row");
    to.outerHTML = `<div class="aoD hl">${to.outerHTML}${evil}</div>`;
    expect(skipped(row, "e41")).toBe("recipient-row");
  });

  it("pressIfDraft and domClick never click once the deadline has passed", () => {
    const win = one(DRAFT_A);
    const seen = clicks(win);
    const expected = draftJson(DRAFT_A_READ);
    const past = Date.now() - 1;
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected, deadline: past })).toEqual({ pressed: false, timedOut: true });
    expect(runOp(win, "domClick", { ref: "e3", deadline: past })).toEqual({ ok: false, timedOut: true });
    expect(seen).toEqual([]);
    const future = Date.now() + 60_000;
    expect(runOp(win, "domClick", { ref: "e3", deadline: future })).toEqual({ ok: true });
    expect(runOp(win, "pressIfDraft", { ref: "e41", expected, deadline: future })).toEqual({ pressed: true });
    // No deadline: no limit, as the built-in browser's older calls.
    expect(runOp(win, "domClick", { ref: "e3" })).toEqual({ ok: true });
    expect(seen).toEqual(["e3", "e41", "e3"]);
  });
});

describe("gmailDraft: size", () => {
  it("reads a long subject whole: the server's limits are applied outside the page (too-large)", () => {
    const subject = "x".repeat(1_001);
    expect(draftOf(one({ ...DRAFT_A, subject }), "e41").subject).toHaveLength(1_001);
  });
});

// describe() flags Gmail's own send controls as gmailSend by Gmail's hooks,
// so a localized label still needs approval (Flow in Chrome's click).
describe("describe: Gmail's send controls in any language", () => {
  type Described = RawElement & { visible: boolean };
  const describeRef = (win: Window, ref: string): Described | null =>
    (runOp(win, "describe", { refs: [ref] }) as (Described | null)[])[0];
  const relabel = (win: Window, ref: string, label: string) => {
    const el = win.document.querySelector(`[data-collabute-ref="${ref}"]`);
    if (!el) throw new Error(`no ${ref}`);
    el.setAttribute("aria-label", label);
    if (el.textContent) el.textContent = label;
  };
  // The menu Gmail opens from the arrow beside Send, outside the compose.
  const SCHEDULE_MENU = `<div class="J-M" role="menu"><div class="J-N" role="menuitem" selector="scheduledSend" data-collabute-ref="e95"><div class="J-N-Jz">Senden planen</div></div></div>`;
  const page = (url?: string) => {
    const win = gmail({ composes: [DRAFT_A], reply: REPLY, chat: true, url });
    win.document.body.insertAdjacentHTML("beforeend", SCHEDULE_MENU);
    return win;
  };

  for (const [language, label] of [
    ["German", "Senden"],
    ["Persian", "ارسال"],
    ["Japanese", "送信"],
  ] as const) {
    it(`flags a ${language} Send ("${label}"), and its draft still reads`, () => {
      const win = page();
      relabel(win, "e41", label);
      const send = describeRef(win, "e41");
      expect(send?.gmailSend).toBe(true);
      // Its label alone wouldn't need approval: the flag is what does,
      // in the built-in browser as in the extension.
      expect(analyzeElement(send as RawElement).submitLike).toBe(true);
      expect(read(win, "e41")).toEqual({ draft: DRAFT_A_READ });
    });
  }

  it("flags Send & Archive and the Schedule send menu item, localized", () => {
    const win = page();
    relabel(win, "e411", "Senden und archivieren");
    expect(describeRef(win, "e411")?.gmailSend).toBe(true);
    expect(describeRef(win, "e411")?.gmailSchedule).toBeUndefined();
    expect(describeRef(win, "e95")?.gmailSend).toBe(true);
    expect(describeRef(win, "e95")?.gmailSchedule).toBe(true);
    expect(describeRef(win, "e60")?.gmailSend).toBe(true);
  });

  it("flags the arrow beside Send as Schedule send, localized", () => {
    const win = page();
    relabel(win, "e412", "Weitere Sendeoptionen");
    const arrow = describeRef(win, "e412");
    expect(arrow?.gmailSchedule).toBe(true);
    expect(arrow?.gmailSend).toBe(true);
    expect(analyzeElement(arrow as RawElement).submitLike).toBe(true);
  });

  it("leaves Gmail's other buttons as they were, localized", () => {
    const win = page();
    relabel(win, "e3", "Löschen");
    relabel(win, "e413", "Entwurf verwerfen");
    // (The fixture's Chat Send has Send's shape, so it's flagged: more
    // approval, never less.)
    for (const ref of ["e3", "e413", "e51"]) {
      const el = describeRef(win, ref);
      expect(el?.gmailSend).toBeUndefined();
      expect(el?.gmailSchedule).toBeUndefined();
      expect(analyzeElement(el as RawElement).submitLike).toBe(false);
    }
  });

  it("flags nothing off mail.google.com, with the same markup", () => {
    const win = page("https://example.com/mail");
    relabel(win, "e41", "Senden");
    for (const ref of ["e41", "e411", "e412", "e95", "e60", "e3"]) {
      const el = describeRef(win, ref);
      expect(el).not.toBeNull();
      expect(el?.gmailSend).toBeUndefined();
      expect(el?.gmailSchedule).toBeUndefined();
    }
    expect(analyzeElement(describeRef(win, "e41") as RawElement).submitLike).toBe(false);
  });
});
