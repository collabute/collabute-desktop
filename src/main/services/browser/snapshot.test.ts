import { describe, expect, it } from "bun:test";
import {
  analyzeElement,
  findForwardPagingButton,
  formatElementLine,
  formatSnapshot,
  isSensitiveField,
  isSubmitLike,
  parseCharLimit,
  parseWordLimit,
  resolveLabel,
  type RawElement,
} from "./snapshot";
import { collabutePageScript } from "./snapshot-script";
import { looksLikeSignIn } from "./sign-in";
import {
  classifyNavigation,
  isOAuthPopupUrl,
  isPrivateNetworkUrl,
  normalizeAddress,
  chromeUserAgent,
} from "./navigation-policy";

const el = (overrides: Partial<RawElement>): RawElement => ({
  ref: "e1",
  kind: "input",
  tag: "input",
  inputType: "text",
  labels: {},
  ...overrides,
});

const PAGE = "https://apply.ycombinator.com/app/edit";

describe("resolveLabel", () => {
  it("follows label for > wrap > labelledby > aria-label > legend > question > placeholder > name", () => {
    const labels = {
      labelFor: "For",
      labelWrap: "Wrap",
      labelledBy: "By",
      ariaLabel: "Aria",
      legend: "Legend",
      question: "Question",
      placeholder: "Placeholder",
      name: "name",
    };
    const order = ["labelFor", "labelWrap", "labelledBy", "ariaLabel", "legend", "question", "placeholder", "name"] as const;
    const current: Record<string, string> = { ...labels };
    for (const key of order) {
      expect(resolveLabel(el({ labels: current }))).toBe(labels[key]);
      current[key] = "  ";
    }
  });

  it("uses visible text for buttons", () => {
    expect(resolveLabel(el({ kind: "button", labels: { text: "Next", name: "btn" } }))).toBe("Next");
  });
});

describe("limits", () => {
  it("parses word limits from help text", () => {
    expect(parseWordLimit("Please answer in 50 words")).toBe(50);
    expect(parseWordLimit("Max 200 words.")).toBe(200);
    expect(parseWordLimit("Keep it under 150 words")).toBe(150);
    expect(parseWordLimit("(100-word limit)")).toBe(100);
    expect(parseWordLimit("300 words or less")).toBe(300);
    expect(parseWordLimit("Describe your company")).toBeUndefined();
  });

  it("parses character limits", () => {
    expect(parseCharLimit("Describe what your company does in 50 characters or less.")).toBe(50);
    expect(parseCharLimit("max 280 chars")).toBe(280);
    expect(parseCharLimit("Tell us more")).toBeUndefined();
  });

  it("prefers maxlength over text limits and only applies limits to text fields", () => {
    const withAttr = analyzeElement(el({ kind: "textarea", maxLength: 80, labels: { labelFor: "In 50 characters or less" } }));
    expect(withAttr.maxLength).toBe(80);
    const fromText = analyzeElement(el({ kind: "textarea", labels: { labelFor: "In 50 characters or less" } }));
    expect(fromText.maxLength).toBe(50);
    const select = analyzeElement(el({ kind: "select", labels: { labelFor: "Pick 3 words" } }));
    expect(select.wordLimit).toBeUndefined();
  });
});

describe("isSensitiveField", () => {
  it("flags passwords, card/otp autocomplete, and sensitive labels", () => {
    expect(isSensitiveField(el({ inputType: "password" }), "Password")).toBe(true);
    expect(isSensitiveField(el({ autocomplete: "cc-number" }), "Number")).toBe(true);
    expect(isSensitiveField(el({ autocomplete: "one-time-code" }), "Code")).toBe(true);
    expect(isSensitiveField(el({ autocomplete: "section-x new-password" }), "New")).toBe(true);
    expect(isSensitiveField(el({}), "Social Security Number")).toBe(true);
    expect(isSensitiveField(el({}), "Bank account")).toBe(true);
    expect(isSensitiveField(el({}), "Routing number")).toBe(true);
    expect(isSensitiveField(el({}), "IBAN")).toBe(true);
    expect(isSensitiveField(el({}), "CVV")).toBe(true);
    expect(isSensitiveField(el({ name: "cardNumber" }), "Number")).toBe(true);
    expect(isSensitiveField(el({ name: "user_ssn" }), "ID")).toBe(true);
  });

  it("leaves ordinary fields alone", () => {
    expect(isSensitiveField(el({ autocomplete: "email" }), "Email")).toBe(false);
    expect(isSensitiveField(el({ name: "company_name" }), "Company name")).toBe(false);
    expect(isSensitiveField(el({ kind: "textarea" }), "Describe your business model")).toBe(false);
  });
});

describe("isSubmitLike", () => {
  const button = (text: string, extra: Partial<RawElement> = {}) =>
    el({ kind: "button", tag: "button", labels: { text }, buttonType: "button", ...extra });

  it("refuses submit vocabulary and type=submit", () => {
    for (const text of ["Submit application", "Apply now", "Pay $20", "Delete", "Confirm", "Place order", "Sign"]) {
      expect(isSubmitLike(button(text), text)).toBe(true);
    }
    expect(isSubmitLike(button("Go", { buttonType: "submit" }), "Go")).toBe(true);
    expect(isSubmitLike(button("Go", { isFormDefault: true }), "Go")).toBe(true);
  });

  it("refuses Gmail's send controls in any language", () => {
    for (const text of ["Senden", "ارسال", "送信"]) {
      expect(isSubmitLike(button(text), text)).toBe(false);
      expect(isSubmitLike(button(text, { gmailSend: true }), text)).toBe(true);
    }
  });

  it("counts a Gmail compose dialog's controls, which are also gmailSend; unknown compose buttons go to the click guard", () => {
    // The page reports a dialog's control as gmailSend and gmailDialog.
    const ok = button("OK", { gmailSend: true, gmailDialog: true });
    expect(isSubmitLike(ok, "OK")).toBe(true);
    // gmailUnknownControl alone isn't submit-like here (the vendored rule is
    // the extension's): the built-in browser's click guard hands it off.
    const unknown = button("Senden", { gmailUnknownControl: true });
    expect(isSubmitLike(unknown, "Senden")).toBe(false);
  });

  it("allows paging buttons even when they are type=submit", () => {
    for (const text of ["Next", "Continue", "Save draft", "Save and continue", "Back"]) {
      expect(isSubmitLike(button(text, { buttonType: "submit", isFormDefault: true }), text)).toBe(false);
    }
  });

  it("treats the broader commit vocabulary as submit-like", () => {
    for (const text of ["Place your order", "Checkout", "Finish", "Complete", "Publish", "Post", "Save", "Transfer", "Withdraw", "Book now", "Reserve", "Subscribe", "Upgrade", "Accept", "I agree", "Authorize", "Approve", "Continue to payment"]) {
      expect(isSubmitLike(button(text), text)).toBe(true);
    }
    for (const text of ["Save draft", "Save and continue", "Next step", "Add another"]) {
      expect(isSubmitLike(button(text), text)).toBe(false);
    }
  });

  it("checks visible text and aria-label, so a harmless aria-label can't hide a submit", () => {
    const hidden = button("Submit application", { labels: { text: "Submit application", ariaLabel: "Next" } });
    expect(isSubmitLike(hidden, resolveLabel(hidden))).toBe(true);
    const sneaky = button("Next", { buttonType: "submit", labels: { text: "Next", ariaLabel: "Go" } });
    expect(isSubmitLike(sneaky, resolveLabel(sneaky))).toBe(true);
    const iconOnly = button("", { buttonType: "submit", labels: {} });
    expect(isSubmitLike(iconOnly, "")).toBe(true);
  });

  it("checks link text but not link type", () => {
    const link = el({ kind: "link", tag: "a", labels: { text: "Back to dashboard" } });
    expect(isSubmitLike(link, "Back to dashboard")).toBe(false);
    expect(isSubmitLike(link, "Apply")).toBe(true);
  });
});

describe("formatSnapshot", () => {
  it("renders the contract format", () => {
    const elements: RawElement[] = [
      el({
        ref: "e3",
        kind: "textarea",
        tag: "textarea",
        inputType: undefined,
        section: "Company",
        required: true,
        maxLength: 50,
        value: "",
        labels: { labelFor: "Describe what your company does in 50 characters or less." },
      }),
      el({
        ref: "e4",
        kind: "select",
        tag: "select",
        inputType: undefined,
        section: "Company",
        options: ["Winter 2027", "Spring 2027"],
        value: "Winter 2027",
        labels: { labelFor: "Which batch?" },
      }),
      el({
        ref: "e5",
        kind: "radio",
        section: "Company",
        options: ["Yes", "No"],
        value: "",
        labels: { legend: "Have you incorporated?" },
      }),
      el({ ref: "e8", kind: "button", tag: "button", section: "Company", buttonType: "submit", labels: { text: "Next" } }),
      el({ ref: "e9", kind: "button", tag: "button", section: "Company", buttonType: "submit", labels: { text: "Submit application" } }),
      el({ ref: "e10", kind: "input", inputType: "password", section: "Company", value: "hunter2", labels: { labelFor: "Password" } }),
      el({ ref: "e11", kind: "link", tag: "a", section: "Company", href: "https://apply.ycombinator.com/dashboard", labels: { text: "Back to dashboard" } }),
    ];
    const result = formatSnapshot({
      title: "YC Application — Winter 2027",
      url: PAGE,
      elements,
      unreadableFrames: [],
      omittedLinks: 0,
    });
    expect(result.text).toBe(
      [
        `# Page: YC Application — Winter 2027 (${PAGE})`,
        "## Company",
        '[e3] textarea "Describe what your company does in 50 characters or less." required maxlength=50 value=""',
        '[e4] select "Which batch?" options=["Winter 2027","Spring 2027"] value="Winter 2027"',
        '[e5] radio "Have you incorporated?" options=["Yes","No"] value=""',
        '[e8] button "Next"',
        '[e9] button "Submit application" [submit: user only]',
        '[e10] password "Password" [sensitive: user only]',
        '[e11] link "Back to dashboard" href=/dashboard',
      ].join("\n")
    );
    expect(result.elementCount).toBe(7);
    expect(result.truncated).toBe(false);
    expect(result.text).not.toContain("hunter2");
  });

  it("redacts sensitive values and shows word limits and checkbox state", () => {
    const ssn = analyzeElement(el({ ref: "e2", value: "123-45-6789", labels: { labelFor: "SSN" } }));
    expect(formatElementLine(ssn, PAGE)).toBe('[e2] text "SSN" [sensitive: user only]');
    const essay = analyzeElement(el({ ref: "e6", kind: "editable", tag: "div", value: "", helpText: "Max 200 words", labels: { question: "Why now?" } }));
    expect(formatElementLine(essay, PAGE)).toBe('[e6] textarea "Why now?" wordlimit=200 value=""');
    const box = analyzeElement(el({ ref: "e7", kind: "checkbox", checked: true, labels: { labelWrap: "I agree" } }));
    expect(formatElementLine(box, PAGE)).toBe('[e7] checkbox "I agree" value="true"');
  });

  it("truncates long values and the whole snapshot", () => {
    const long = analyzeElement(el({ value: "x".repeat(500), labels: { labelFor: "Bio" } }));
    expect(formatElementLine(long, PAGE).length).toBeLessThan(260);

    const many = Array.from({ length: 500 }, (_, i) =>
      el({ ref: `e${i + 1}`, value: "y".repeat(100), labels: { labelFor: `Field ${i}` } })
    );
    const result = formatSnapshot({ title: "Big", url: PAGE, elements: many, unreadableFrames: [], omittedLinks: 0 }, 5_000);
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBeLessThan(5_200);
    expect(result.elementCount).toBeLessThan(500);
  });

  it("notes unreadable iframes and omitted links", () => {
    const result = formatSnapshot({ title: "T", url: PAGE, elements: [], unreadableFrames: ["https://js.stripe.com"], omittedLinks: 12 });
    expect(result.text).toContain("[iframe: not readable] https://js.stripe.com");
    expect(result.text).toContain("12 more links");
  });
});

describe("page script", () => {
  it("serializes without bundler helpers", () => {
    const source = collabutePageScript.toString();
    expect(source).not.toContain("__name");
    expect(source).not.toMatch(/\brequire\(/);
  });
});

describe("navigation policy", () => {
  it("classifies schemes", () => {
    expect(classifyNavigation("https://example.com")).toBe("allow");
    expect(classifyNavigation("http://localhost:3000")).toBe("allow");
    expect(classifyNavigation("about:blank")).toBe("allow");
    expect(classifyNavigation("mailto:a@b.com")).toBe("external");
    expect(classifyNavigation("file:///etc/passwd")).toBe("block");
    expect(classifyNavigation("javascript:alert(1)")).toBe("block");
    expect(classifyNavigation("zoommtg://join")).toBe("block");
  });

  it("normalizes address bar input", () => {
    expect(normalizeAddress("ycombinator.com")).toBe("https://ycombinator.com/");
    expect(normalizeAddress("localhost:3000/x")).toBe("http://localhost:3000/x");
    expect(normalizeAddress("https://a.com/b?c=1")).toBe("https://a.com/b?c=1");
    expect(normalizeAddress("yc application deadline")).toBe(
      "https://www.google.com/search?q=yc%20application%20deadline"
    );
    expect(normalizeAddress("file:///tmp/x")).toBeNull();
    expect(normalizeAddress("   ")).toBeNull();
  });

  it("recognizes sign-in popups", () => {
    expect(isOAuthPopupUrl("https://accounts.google.com/o/oauth2/v2/auth")).toBe(true);
    expect(isOAuthPopupUrl("https://appleid.apple.com/auth/authorize")).toBe(true);
    expect(isOAuthPopupUrl("https://login.microsoftonline.com/common")).toBe(true);
    expect(isOAuthPopupUrl("https://github.com/login/oauth/authorize")).toBe(true);
    expect(isOAuthPopupUrl("https://github.com/anthropics")).toBe(false);
    expect(isOAuthPopupUrl("https://ads.example.com")).toBe(false);
  });

  it("flags local and private network hosts", () => {
    for (const url of [
      "http://localhost:3000",
      "http://app.localhost",
      "http://printer.local",
      "http://127.0.0.1",
      "http://127.8.9.10",
      "http://2130706433/",
      "http://10.1.2.3",
      "http://172.16.0.1",
      "http://172.31.255.255",
      "http://192.168.0.10",
      "http://169.254.169.254/latest/meta-data",
      "http://0.0.0.0",
      "http://[::1]:8080",
      "http://[fd00::1]",
      "http://[fe80::1]",
      "http://[::ffff:127.0.0.1]",
    ]) {
      expect(isPrivateNetworkUrl(url)).toBe(true);
    }
    for (const url of ["https://example.com", "http://172.32.0.1", "http://8.8.8.8", "https://local.example.com", "http://[2001:db8::1]"]) {
      expect(isPrivateNetworkUrl(url)).toBe(false);
    }
  });

  it("builds a Chrome UA without Electron tokens", () => {
    const ua = chromeUserAgent("146.0.7000.12", "darwin");
    expect(ua).toContain("Chrome/146.0.0.0");
    expect(ua).not.toMatch(/Electron|Collabute/);
  });
});

describe("sign-in detection", () => {
  const base = { hasVisiblePasswordField: false, pageText: "" };
  it("treats a visible password field on a short form as sign-in", () => {
    expect(looksLikeSignIn({ ...base, url: "https://app.example.com/", hasVisiblePasswordField: true })).toBe(true);
    expect(looksLikeSignIn({ ...base, url: "https://app.example.com/", hasVisiblePasswordField: true, visibleFieldCount: 3 })).toBe(true);
    // An application form that asks you to create a password isn't a sign-in wall.
    expect(looksLikeSignIn({ ...base, url: "https://apply.example.com/app", hasVisiblePasswordField: true, visibleFieldCount: 14 })).toBe(false);
  });

  it("needs both a sign-in URL and sign-in text otherwise", () => {
    expect(looksLikeSignIn({ ...base, url: "https://accounts.google.com/v3/signin/identifier", pageText: "Sign in. Email or phone" })).toBe(true);
    expect(looksLikeSignIn({ ...base, url: "https://apply.ycombinator.com/login", pageText: "Continue with Google" })).toBe(true);
    expect(looksLikeSignIn({ ...base, url: "https://app.example.com/auth/magic", pageText: "We sent a magic link" })).toBe(true);
    expect(looksLikeSignIn({ ...base, url: "https://apply.ycombinator.com/login", pageText: "Your applications" })).toBe(false);
    expect(looksLikeSignIn({ ...base, url: "https://apply.ycombinator.com/app/edit", pageText: "Sign in to see more" })).toBe(false);
    expect(looksLikeSignIn({ ...base, url: "https://author.example.com/", pageText: "log in" })).toBe(false);
  });
});

describe("radio groups and selects", () => {
  it("lists options for the accelerator form's role select and Yes/No radios", () => {
    const result = formatSnapshot({
      title: "Startup Accelerator Application — Winter 2027",
      url: "http://localhost:8765/",
      unreadableFrames: [],
      omittedLinks: 0,
      elements: [
        el({ ref: "e8", kind: "select", tag: "select", inputType: undefined, section: "Founders", options: ["CEO", "CTO", "Other"], value: "", labels: { labelFor: "Your role", question: "Your role" }, helpText: "" }),
        el({ ref: "e10", kind: "radio", section: "Progress", options: ["Yes", "No"], value: "", labels: { legend: "Are people using your product?", question: "Max 150 words.", name: "using" } }),
        el({ ref: "e11", kind: "radio", section: "Progress", options: ["Yes", "No"], value: "Yes", labels: { legend: "Have you incorporated?", name: "inc" } }),
      ],
    });
    expect(result.text.split("\n").slice(1)).toEqual([
      "## Founders",
      '[e8] select "Your role" options=["CEO","CTO","Other"] value=""',
      "## Progress",
      '[e10] radio "Are people using your product?" options=["Yes","No"] value=""',
      '[e11] radio "Have you incorporated?" options=["Yes","No"] value="Yes"',
    ]);
  });
});

describe("findForwardPagingButton", () => {
  const button = (ref: string, text: string, extra: Record<string, unknown> = {}) =>
    ({
      ref,
      kind: "button",
      labels: { text },
      ...extra,
    }) as unknown as Parameters<typeof findForwardPagingButton>[0][number];

  it("finds Next and Continue, never Submit or Back", () => {
    expect(findForwardPagingButton([button("e1", "Back"), button("e2", "Next")])).toEqual({ ref: "e2", label: "Next" });
    expect(findForwardPagingButton([button("e3", "Save and continue")])?.ref).toBe("e3");
    expect(findForwardPagingButton([button("e4", "Submit application", { buttonType: "submit" })])).toBeNull();
    expect(findForwardPagingButton([button("e5", "Continue to payment")])).toBeNull();
  });
});
