/**
 * Mac control's safety rails, enforced here rather than in prompts: what
 * needs the user's OK before Flow does it, and how screenshot pixels map to
 * the screen. Pure, so every rule is a unit test.
 */

/** A press that sends, posts, pays, deletes, installs or runs needs the user's OK first. */
export const COMMIT_LABEL =
  /\b(send|submit|post|publish|share|pay|buy|purchase|order|checkout|check out|delete|remove|erase|trash|bin|empty bin|discard|don['’]t save|replace|merge|run|install|allow|subscribe|upgrade|donate|clear history|transfer|withdraw|sell|book|reserve|confirm|sign|accept|approve|reply|forward|invite|unsubscribe|tweet)\b/i;

/** A price on a button ("Pay $20", "12,99 €") commits money. */
const CURRENCY = /[$€£¥₹₩]\s?\d|\d\s?[$€£¥₹₩]/;

/**
 * The same words in other languages (de, fr, es, it, pt, nl, sv, pl, tr, ru):
 * send, post, pay, buy, order, delete, remove, publish, transfer, submit,
 * confirm, run, install, allow, discard, don't save, replace, merge,
 * subscribe, donate, empty. Whole words only.
 */
const COMMIT_WORDS = [
  // de
  "senden",
  "absenden",
  "abschicken",
  "verschicken",
  "posten",
  "veröffentlichen",
  "bezahlen",
  "zahlen",
  "kaufen",
  "bestellen",
  "löschen",
  "entfernen",
  "überweisen",
  "übertragen",
  "einreichen",
  "bestätigen",
  "ausführen",
  "installieren",
  "erlauben",
  "zulassen",
  "verwerfen",
  "nicht sichern",
  "nicht speichern",
  "ersetzen",
  "zusammenführen",
  "abonnieren",
  "spenden",
  "entleeren",
  // fr
  "envoyer",
  "publier",
  "poster",
  "payer",
  "acheter",
  "commander",
  "supprimer",
  "effacer",
  "retirer",
  "transférer",
  "virement",
  "soumettre",
  "valider",
  "confirmer",
  "exécuter",
  "installer",
  "autoriser",
  "ne pas enregistrer",
  "remplacer",
  "fusionner",
  "abonner",
  "vider",
  // es
  "enviar",
  "publicar",
  "pagar",
  "comprar",
  "pedir",
  "ordenar",
  "eliminar",
  "borrar",
  "quitar",
  "transferir",
  "confirmar",
  "ejecutar",
  "instalar",
  "permitir",
  "descartar",
  "no guardar",
  "reemplazar",
  "fusionar",
  "suscribirse",
  "suscribir",
  "donar",
  "vaciar",
  // it
  "invia",
  "inviare",
  "pubblica",
  "pubblicare",
  "paga",
  "pagare",
  "acquista",
  "acquistare",
  "compra",
  "ordina",
  "elimina",
  "cancella",
  "rimuovi",
  "trasferisci",
  "conferma",
  "invio",
  "esegui",
  "eseguire",
  "installa",
  "installare",
  "consenti",
  "consentire",
  "scarta",
  "non salvare",
  "sostituisci",
  "unisci",
  "iscriviti",
  "abbonati",
  "dona",
  "svuota",
  // pt
  "postar",
  "encomendar",
  "excluir",
  "apagar",
  "remover",
  "submeter",
  "executar",
  "não salvar",
  "substituir",
  "mesclar",
  "assinar",
  "doar",
  "esvaziar",
  // nl
  "verzenden",
  "versturen",
  "verstuur",
  "verzend",
  "plaatsen",
  "publiceren",
  "betalen",
  "betaal",
  "kopen",
  "koop",
  "bestel",
  "verwijderen",
  "verwijder",
  "overmaken",
  "overboeken",
  "indienen",
  "bevestigen",
  "bevestig",
  "uitvoeren",
  "installeren",
  "toestaan",
  "verwerpen",
  "niet bewaren",
  "niet opslaan",
  "vervangen",
  "samenvoegen",
  "abonneren",
  "doneren",
  // sv
  "skicka",
  "publicera",
  "posta",
  "betala",
  "köp",
  "köpa",
  "beställ",
  "beställa",
  "radera",
  "ta bort",
  "överför",
  "överföra",
  "bekräfta",
  "kör",
  "köra",
  "installera",
  "tillåt",
  "kassera",
  "spara inte",
  "ersätt",
  "sammanfoga",
  "prenumerera",
  "donera",
  "töm",
  "rensa",
  // pl
  "wyślij",
  "wysłać",
  "opublikuj",
  "publikuj",
  "zapłać",
  "kup",
  "kupić",
  "zamów",
  "zamówić",
  "usuń",
  "usunąć",
  "przelej",
  "przelew",
  "prześlij",
  "potwierdź",
  "zatwierdź",
  "uruchom",
  "zainstaluj",
  "zezwól",
  "odrzuć",
  "nie zapisuj",
  "zastąp",
  "scal",
  "subskrybuj",
  "opróżnij",
  "wyczyść",
  // tr
  "gönder",
  "yayınla",
  "paylaş",
  "öde",
  "ödeme",
  "satın al",
  "sipariş",
  "sil",
  "kaldır",
  "aktar",
  "onayla",
  "çalıştır",
  "yükle",
  "izin ver",
  "kaydetme",
  "değiştir",
  "birleştir",
  "abone ol",
  "bağış",
  "boşalt",
  "temizle",
  // ru
  "отправить",
  "отправь",
  "опубликовать",
  "оплатить",
  "оплата",
  "купить",
  "заказать",
  "удалить",
  "перевести",
  "перевод",
  "подтвердить",
  "запустить",
  "выполнить",
  "установить",
  "разрешить",
  "не сохранять",
  "заменить",
  "объединить",
  "подписаться",
  "пожертвовать",
  "очистить",
];

/** Japanese, Chinese and Korean have no spaces between words: these match anywhere. */
const COMMIT_CJK = [
  // ja
  "送信",
  "投稿",
  "支払",
  "購入",
  "注文",
  "削除",
  "公開",
  "送金",
  "振込",
  "振り込",
  "確定",
  "確認",
  "実行",
  "インストール",
  "許可",
  "置換",
  "置き換え",
  "結合",
  "マージ",
  "購読",
  "寄付",
  "アップグレード",
  "破棄",
  "保存しない",
  "空にする",
  "消去",
  // zh
  "发送",
  "發送",
  "发布",
  "發布",
  "支付",
  "付款",
  "购买",
  "購買",
  "下单",
  "订购",
  "删除",
  "刪除",
  "移除",
  "转账",
  "轉帳",
  "提交",
  "确认",
  "运行",
  "運行",
  "执行",
  "執行",
  "安装",
  "安裝",
  "允许",
  "允許",
  "替换",
  "取代",
  "合并",
  "合併",
  "订阅",
  "訂閱",
  "升级",
  "升級",
  "捐赠",
  "捐贈",
  "捐款",
  "放弃",
  "放棄",
  "丢弃",
  "不保存",
  "清空",
  "清除",
  // ko
  "보내기",
  "전송",
  "게시",
  "결제",
  "구매",
  "주문",
  "삭제",
  "제거",
  "송금",
  "이체",
  "제출",
  "확인",
  "실행",
  "설치",
  "허용",
  "바꾸기",
  "병합",
  "구독",
  "업그레이드",
  "기부",
  "버리기",
  "저장 안 함",
  "비우기",
  "지우기",
];

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const COMMIT_OTHER = new RegExp(
  `(?<![\\p{L}\\p{N}])(${COMMIT_WORDS.map(escape).join("|")})(?![\\p{L}\\p{N}])`,
  "iu"
);

/** A label that would send, pay, delete or run, in English or another common language. */
export function isCommitText(text: string): boolean {
  return (
    COMMIT_LABEL.test(text) ||
    CURRENCY.test(text) ||
    COMMIT_OTHER.test(text) ||
    COMMIT_CJK.some((word) => text.includes(word))
  );
}

/** In an app that runs code, starting something runs it. */
const RUN_LABEL = new RegExp(
  `(?<![\\p{L}\\p{N}])(run|execute|start|play|ausführen|starten|exécuter|démarrer|ejecutar|iniciar|esegui|avvia|executar|uitvoeren|kör|starta|uruchom|çalıştır|başlat|запустить|выполнить)(?![\\p{L}\\p{N}])|実行|运行|運行|执行|執行|실행|▶`,
  "iu"
);

/** The first label that would run something in an app that runs code, or null. */
export function runLabel(labels: readonly unknown[]): string | null {
  for (const label of labels) {
    if (typeof label === "string" && RUN_LABEL.test(label))
      return label.trim().slice(0, 120);
  }
  return null;
}

/** The first label that would commit something, or null. */
export function commitLabel(labels: readonly unknown[]): string | null {
  for (const label of labels) {
    if (typeof label !== "string") continue;
    const text = label.trim();
    if (text && isCommitText(text)) return text.slice(0, 120);
  }
  return null;
}

/** A drop onto the Trash (or Bin) deletes. */
const TRASH = new RegExp(
  `(?<![\\p{L}\\p{N}])(trash|bin|recycle bin|papierkorb|corbeille|papelera|cestino|lixo|lixeira|prullenbak|papperskorg|kosz|çöp|корзина)(?![\\p{L}\\p{N}])|ゴミ箱|废纸篓|廢紙簍|垃圾桶|휴지통`,
  "iu"
);

export function trashLabel(labels: readonly unknown[]): string | null {
  for (const label of labels) {
    if (typeof label === "string" && TRASH.test(label))
      return label.slice(0, 120);
  }
  return null;
}

export type FrontWindow = {
  app: string;
  bundleId?: string;
  windowTitle?: string;
};

/**
 * Apps where Return, a typed line break or a submit is free: it goes to a
 * model or the user's own document. Matched by bundle id only, so an app
 * that merely calls itself "Notes" isn't on it. Everywhere else (mail,
 * chat, browsers, anything unknown) those wait for the user's OK.
 */
const FREE_BUNDLES = new Set([
  // AI apps: the user wants prompts sent to them right away
  "com.conductor.app",
  "com.anthropic.claudefordesktop",
  "com.openai.chat",
  "com.openai.codex",
  "com.todesktop.230313mzl4w4u92",
  "com.exafunction.windsurf",
  "com.google.antigravity",
  "ai.perplexity.mac",
  // editors and IDEs
  "com.microsoft.vscode",
  "com.microsoft.vscodeinsiders",
  "com.apple.dt.xcode",
  "dev.zed.zed",
  "com.sublimetext.4",
  "com.sublimetext.3",
  "com.panic.nova",
  "com.barebones.bbedit",
  // the user's own documents
  "com.apple.notes",
  "com.apple.textedit",
  "com.apple.iwork.pages",
  "com.apple.iwork.numbers",
  "com.apple.iwork.keynote",
]);

/**
 * Apps where Return (and the like) runs code: terminals, and the script
 * runners. Matched by bundle id, and by name too, which only makes it stricter.
 */
const RUNS_CODE_BUNDLES = new Set([
  "com.apple.terminal",
  "com.googlecode.iterm2",
  "com.mitchellh.ghostty",
  "org.alacritty",
  "net.kovidgoyal.kitty",
  "com.github.wez.wezterm",
  "co.zeit.hyper",
  "org.tabby",
  "com.apple.scripteditor2",
  "com.apple.automator",
  "com.apple.shortcuts",
]);
const RUNS_CODE_PREFIXES = ["dev.warp."];
const RUNS_CODE_NAMES = new Set([
  "terminal",
  "iterm",
  "iterm2",
  "warp",
  "ghostty",
  "alacritty",
  "kitty",
  "wezterm",
  "hyper",
  "tabby",
  "script editor",
  "automator",
  "shortcuts",
]);

/** Password managers: Flow never reads, types into or clicks in them. */
const PASSWORD_MANAGER_BUNDLES = [
  "com.1password.",
  "com.agilebits.",
  "com.bitwarden.",
  "com.dashlane.",
  "com.keepersecurity.",
  "com.lastpass.",
  "com.apple.passwords",
  "com.apple.keychainaccess",
];
const PASSWORD_MANAGER_NAMES = new Set([
  "1password",
  "1password 7",
  "1password 8",
  "bitwarden",
  "dashlane",
  "keeper",
  "keeper password manager",
  "lastpass",
  "passwords",
  "keychain access",
]);

const normalize = (value: string | undefined) =>
  (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\.app$/, "");
/** Bundle ids keep their ".app" ("com.conductor.app"). */
const bundleOf = (front: { bundleId?: string }) =>
  (front.bundleId ?? "").trim().toLowerCase();

type AppIdentity = Pick<FrontWindow, "app" | "bundleId">;

/** The app is on the free list, by its bundle id. */
export function isFreeApp(front: AppIdentity): boolean {
  const bundle = bundleOf(front);
  return bundle !== "" && FREE_BUNDLES.has(bundle);
}

/** A terminal or script runner, by bundle id or name. */
export function isRunsCodeApp(front: AppIdentity): boolean {
  const bundle = bundleOf(front);
  return (
    (bundle !== "" &&
      (RUNS_CODE_BUNDLES.has(bundle) ||
        RUNS_CODE_PREFIXES.some((prefix) => bundle.startsWith(prefix)))) ||
    RUNS_CODE_NAMES.has(normalize(front.app))
  );
}

/** A password manager, by bundle id or name. */
export function isPasswordManager(front: AppIdentity): boolean {
  const bundle = bundleOf(front);
  return (
    (bundle !== "" &&
      PASSWORD_MANAGER_BUNDLES.some(
        (prefix) => bundle === prefix || bundle.startsWith(prefix)
      )) ||
    PASSWORD_MANAGER_NAMES.has(normalize(front.app))
  );
}

/** The focused element, as the helper describes it. */
export type FocusedElement = {
  role?: string;
  subrole?: string;
  label?: string;
  description?: string;
  /** Inside editable web content (contenteditable). */
  editableAncestor?: boolean;
};

const EDITABLE_ROLES = new Set([
  "AXTextField",
  "AXTextArea",
  "AXComboBox",
  "AXSearchField",
]);

/** Text goes into it: a text field or area, combo, search field, or editable web content. */
export function isEditable(focus: FocusedElement): boolean {
  return (
    EDITABLE_ROLES.has(focus.role ?? "") ||
    focus.subrole === "AXSearchField" ||
    focus.editableAncestor === true
  );
}

/** A terminal view inside another app (VS Code's, JetBrains'), as far as Accessibility says. */
export function isTerminalFocus(focus: FocusedElement | undefined): boolean {
  if (!focus) return false;
  return [focus.label, focus.description].some(
    (text) => typeof text === "string" && /\bterminal\b/i.test(text)
  );
}

/**
 * What Return and its kin do where keys go: "runsCode" (a terminal or
 * script runner: they run code, always held), "free" (an AI app, editor
 * or the user's document: they're free), or "other" (they can send: held).
 */
export type KeyContext = "free" | "runsCode" | "other";

export function keyContext(
  front: AppIdentity,
  focus?: FocusedElement
): KeyContext {
  if (isRunsCodeApp(front) || isTerminalFocus(focus)) return "runsCode";
  return isFreeApp(front) ? "free" : "other";
}

/** Dialogs where a click lets something run (Gatekeeper's "Open", password prompts). */
const GUARDED_CLICK_BUNDLES = new Set([
  "com.apple.coreservices.uiagent",
  "com.apple.securityagent",
]);

export function isGuardedDialog(owner: AppIdentity): boolean {
  return GUARDED_CLICK_BUNDLES.has(bundleOf(owner));
}

export const FINDER_BUNDLE = "com.apple.finder";

/** Files a double-click in Finder runs or installs. */
const RUNNABLE_FILE =
  /\.(app|command|pkg|mpkg|sh|zsh|bash|tool|terminal|workflow|scpt|scptd|applescript|action|shortcut|dmg|jar)\/?$/i;

/**
 * A Finder double-click on this item could run something: an app, script or
 * installer, or an item whose file can't be told (no file URL, and Finder
 * may hide the extension).
 */
export function opensRunnable(url: string, labels: readonly string[]): boolean {
  if (labels.some((label) => RUNNABLE_FILE.test(label.trim()))) return true;
  if (!url) return true;
  return RUNNABLE_FILE.test(url);
}

/** A link whose query and fragment are this long could carry the user's data out. */
export const LONG_URL_TAIL = 100;

export function longUrlTail(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.search.length + url.hash.length > LONG_URL_TAIL;
  } catch {
    return true;
  }
}

/** Where the last screenshot was taken, to map its pixels to the screen. */
export type ScreenshotFrame = {
  /** Screen points of the image's top-left corner. */
  originX: number;
  originY: number;
  /** Image pixels per screen point. */
  scale: number;
  width: number;
  height: number;
};

/**
 * A point in the last screenshot's pixels, as screen points for a click.
 * Null when it falls outside the image.
 */
export function screenPoint(
  frame: ScreenshotFrame,
  x: number,
  y: number
): { x: number; y: number } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || frame.scale <= 0)
    return null;
  if (x < 0 || y < 0 || x > frame.width || y > frame.height) return null;
  return {
    x: Math.round((frame.originX + x / frame.scale) * 100) / 100,
    y: Math.round((frame.originY + y / frame.scale) * 100) / 100,
  };
}
