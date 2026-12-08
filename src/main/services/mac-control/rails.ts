/**
 * Mac control's safety rails, enforced here rather than in prompts: what
 * needs the user's OK before Flow does it, and how screenshot pixels map to
 * the screen. Pure, so every rule is a unit test.
 */

/** A press that sends, posts, pays or deletes needs the user's OK first. */
export const COMMIT_LABEL =
  /\b(send|submit|post|publish|share|pay|buy|purchase|order|checkout|check out|delete|remove|erase|trash|transfer|withdraw|sell|book|reserve|confirm|sign|accept|approve|reply|forward|invite|unsubscribe|tweet)\b/i;

/**
 * The same words in other languages (de, fr, es, it, pt, nl, sv, pl, tr, ru):
 * send, post, pay, buy, order, delete, remove, publish, transfer, submit,
 * confirm. Whole words only.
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
  // pt
  "postar",
  "encomendar",
  "excluir",
  "apagar",
  "remover",
  "submeter",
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
];

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const COMMIT_OTHER = new RegExp(
  `(?<![\\p{L}\\p{N}])(${COMMIT_WORDS.map(escape).join("|")})(?![\\p{L}\\p{N}])`,
  "iu"
);

/** A label that would send, pay or delete, in English or another common language. */
export function isCommitText(text: string): boolean {
  return (
    COMMIT_LABEL.test(text) ||
    COMMIT_OTHER.test(text) ||
    COMMIT_CJK.some((word) => text.includes(word))
  );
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
 * model, a shell, or the user's own document. Everywhere else (mail, chat,
 * browsers, anything unknown) those wait for the user's OK.
 */
const FREE_APPS = [
  // AI apps
  "conductor",
  "claude",
  "chatgpt",
  "codex",
  "cursor",
  "windsurf",
  "antigravity",
  "perplexity",
  // terminals
  "terminal",
  "iterm2",
  "iterm",
  "warp",
  "ghostty",
  "alacritty",
  "kitty",
  // editors and IDEs
  "visual studio code",
  "code",
  "xcode",
  "zed",
  "sublime text",
  "nova",
  "bbedit",
  // the user's own documents
  "notes",
  "textedit",
  "pages",
  "numbers",
  "keynote",
];
const FREE_BUNDLES = [
  "com.conductor.app",
  "com.anthropic.claudefordesktop",
  "com.openai.chat",
  "com.openai.codex",
  "com.todesktop.230313mzl4w4u92",
  "com.exafunction.windsurf",
  "com.google.antigravity",
  "ai.perplexity.mac",
  "com.apple.terminal",
  "com.googlecode.iterm2",
  "dev.warp.warp-stable",
  "com.mitchellh.ghostty",
  "org.alacritty",
  "net.kovidgoyal.kitty",
  "com.microsoft.vscode",
  "com.apple.dt.xcode",
  "dev.zed.zed",
  "com.sublimetext.4",
  "com.sublimetext.3",
  "com.panic.nova",
  "com.barebones.bbedit",
  "com.apple.notes",
  "com.apple.textedit",
  "com.apple.iwork.pages",
  "com.apple.iwork.numbers",
  "com.apple.iwork.keynote",
];

const normalize = (value: string | undefined) =>
  (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\.app$/, "");

/** The app is on the free list, by its name or bundle id. */
export function isFreeApp(
  front: Pick<FrontWindow, "app" | "bundleId">
): boolean {
  const app = normalize(front.app);
  const bundle = normalize(front.bundleId);
  return (
    (app !== "" && FREE_APPS.includes(app)) ||
    (bundle !== "" && FREE_BUNDLES.includes(bundle))
  );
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
