/**
 * Mac control's safety rails, enforced here rather than in prompts: what
 * needs the user's OK before Flow does it, and how screenshot pixels map to
 * the screen. Pure, so every rule is a unit test.
 */

export {
  PREVIEW_MAX,
  textSize,
  visibleText,
} from "../../../shared/visible-text";

/**
 * A press that sends, posts, pays, deletes, installs or runs needs the
 * user's OK first. Stems match any ending ("Pay", "Payment", "Purchased",
 * "Sending", "Deleted"); the rest are whole words, with a plural or past.
 */
const COMMIT_STEMS = [
  "pay",
  "purchas",
  "buy",
  "book",
  "order",
  "send",
  "post",
  "publish",
  "delet",
  "remov",
  "transfer",
  "submit",
  "confirm",
  "subscrib",
  "subscrip",
  "unsubscrib",
  "install",
  "uninstall",
];
const COMMIT_WHOLE = [
  "sent",
  "checkout",
  "check out",
  "erase",
  "trash",
  "bin",
  "empty bin",
  "discard",
  "don['’]t save",
  "replace",
  "run",
  "allow",
  "clear history",
  "sell",
  "reserve",
  "sign",
  "forward",
  "tweet",
  "authori[sz]e",
  "authori[sz]ation",
  "swap",
  "convert",
  "bid",
  "bet",
  "stake",
  "trial",
  "reset",
  "clear",
  "drop",
  "comment",
  "request",
  "reply",
  "replies",
  "share",
  "invite",
  "accept",
  "approve",
  "merge",
  "deploy",
  "release",
  "withdraw",
  "deposit",
  "donate",
  "donation",
  "tip",
  "upgrade",
  "call",
  "dial",
  "join",
  "facetime",
  "ring",
  "video[- ]call",
];
export const COMMIT_LABEL = new RegExp(
  `\\b(?:(?:${COMMIT_STEMS.join("|")})\\w*|(?:${COMMIT_WHOLE.join("|")})(?:s|d|ed|ing)?)\\b`,
  "i"
);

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
  "autorisieren",
  "tauschen",
  "konvertieren",
  "bieten",
  "wetten",
  "zurücksetzen",
  "kommentieren",
  "anfordern",
  "antworten",
  "teilen",
  "einladen",
  "akzeptieren",
  "annehmen",
  "genehmigen",
  "bereitstellen",
  "abheben",
  "einzahlen",
  "trinkgeld",
  "leeren",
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
  "échanger",
  "convertir",
  "enchérir",
  "parier",
  "réinitialiser",
  "commenter",
  "demander",
  "répondre",
  "partager",
  "inviter",
  "accepter",
  "approuver",
  "déployer",
  "déposer",
  "pourboire",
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
  "autorizar",
  "intercambiar",
  "pujar",
  "apostar",
  "restablecer",
  "comentar",
  "solicitar",
  "responder",
  "compartir",
  "invitar",
  "aceptar",
  "aprobar",
  "desplegar",
  "retirar",
  "depositar",
  "propina",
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
  "autorizza",
  "scambia",
  "converti",
  "scommetti",
  "ripristina",
  "commenta",
  "richiedi",
  "rispondi",
  "condividi",
  "invita",
  "accetta",
  "approva",
  "preleva",
  "deposita",
  "mancia",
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
  "trocar",
  "converter",
  "redefinir",
  "compartilhar",
  "convidar",
  "aceitar",
  "aprovar",
  "implantar",
  "sacar",
  "gorjeta",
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
  "autoriseren",
  "wisselen",
  "converteren",
  "wedden",
  "aanvragen",
  "beantwoorden",
  "delen",
  "uitnodigen",
  "accepteren",
  "goedkeuren",
  "implementeren",
  "opnemen",
  "storten",
  "fooi",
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
  "auktorisera",
  "byt",
  "konvertera",
  "satsa",
  "återställ",
  "kommentera",
  "begär",
  "svara",
  "dela",
  "bjud in",
  "acceptera",
  "godkänn",
  "distribuera",
  "ta ut",
  "sätt in",
  "dricks",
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
  "autoryzuj",
  "zamień",
  "konwertuj",
  "obstaw",
  "resetuj",
  "skomentuj",
  "poproś",
  "odpowiedz",
  "udostępnij",
  "zaproś",
  "akceptuj",
  "wdróż",
  "wypłać",
  "wpłać",
  "napiwek",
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
  "yetkilendir",
  "takas",
  "dönüştür",
  "sıfırla",
  "yanıtla",
  "davet et",
  "kabul et",
  "dağıt",
  "yatır",
  "bahşiş",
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
  "авторизовать",
  "обменять",
  "конвертировать",
  "сбросить",
  "комментировать",
  "запросить",
  "ответить",
  "поделиться",
  "пригласить",
  "принять",
  "одобрить",
  "развернуть",
  "вывести",
  "внести",
  "чаевые",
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
  "承認",
  "交換",
  "変換",
  "入札",
  "賭け",
  "リセット",
  "クリア",
  "コメント",
  "リクエスト",
  "返信",
  "共有",
  "招待",
  "承諾",
  "デプロイ",
  "リリース",
  "出金",
  "入金",
  "チップ",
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
  "授权",
  "授權",
  "兑换",
  "兌換",
  "转换",
  "出价",
  "下注",
  "质押",
  "试用",
  "重置",
  "评论",
  "評論",
  "请求",
  "回复",
  "回覆",
  "分享",
  "邀请",
  "邀請",
  "接受",
  "批准",
  "部署",
  "提现",
  "提現",
  "存款",
  "充值",
  "打赏",
  "小费",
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
  "승인",
  "교환",
  "변환",
  "입찰",
  "베팅",
  "초기화",
  "재설정",
  "댓글",
  "요청",
  "답장",
  "공유",
  "초대",
  "수락",
  "배포",
  "출금",
  "입금",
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

/** In an app that runs code (or an editor), starting, building or pasting something runs it. */
const RUN_LABEL = new RegExp(
  `(?<![\\p{L}\\p{N}])(run|execute|start|play|build|debug|paste|ausführen|starten|exécuter|démarrer|ejecutar|iniciar|esegui|avvia|executar|uitvoeren|kör|starta|uruchom|çalıştır|başlat|запустить|выполнить)(?![\\p{L}\\p{N}])|実行|运行|運行|执行|執行|실행|▶`,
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
 * Apps where Return, a typed line break or a submit is free: AI apps (the
 * user wants prompts sent to them right away; their own agents' permission
 * prompts are the check after that) and the user's own documents. Matched
 * by bundle id only, so an app that merely calls itself "Notes" isn't on it.
 */
/** AI apps: sending them a prompt is free; their own agents' permission prompts are not. */
const AI_BUNDLES = new Set([
  "com.conductor.app",
  "com.anthropic.claudefordesktop",
  "com.openai.chat",
  "com.openai.codex",
  "ai.perplexity.mac",
  "com.t3tools.t3code",
]);
const FREE_BUNDLES = new Set([
  ...AI_BUNDLES,
  "com.apple.notes",
  "com.apple.textedit",
  "com.apple.iwork.pages",
  "com.apple.iwork.numbers",
  "com.apple.iwork.keynote",
]);

/**
 * Code editors and IDEs: typing text is free, but Return, shortcuts and
 * function keys can run tasks, accept agent suggestions or open terminals.
 */
const EDITOR_BUNDLES = new Set([
  "com.microsoft.vscode",
  "com.microsoft.vscodeinsiders",
  "com.todesktop.230313mzl4w4u92",
  "com.exafunction.windsurf",
  "com.google.antigravity",
  "com.apple.dt.xcode",
  "dev.zed.zed",
  "dev.zed.zed-preview",
  "com.sublimetext.4",
  "com.sublimetext.3",
  "com.panic.nova",
  "com.barebones.bbedit",
  "com.google.android.studio",
]);
const EDITOR_PREFIXES = ["com.jetbrains."];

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
  // More terminals and SSH clients.
  "com.raphaelamorim.rio",
  "dev.commandline.waveterm",
  "com.termius-dmg.mac",
  "com.termius.mac",
  // Remote screens and virtual machines: keys there go to another computer.
  "com.apple.screensharing",
  "com.microsoft.rdc.macos",
  "com.utmapp.utm",
  "com.vmware.fusion",
  "com.philandro.anydesk",
  "com.realvnc.vncviewer",
  "tv.parsec.www",
  "com.microsoft.rdc.macos.beta",
  // Chrome Remote Desktop's app shim (its Chrome app id).
  "com.google.chrome.app.gbchcmhmhahfdphkhkmpfmihenigjmpp",
]);
const RUNS_CODE_PREFIXES = [
  "dev.warp.",
  "com.panic.prompt",
  "com.parallels.",
  "org.virtualbox.",
  "com.p5sys.jump",
  "com.teamviewer.",
  "com.edovia.screens",
  "com.splashtop.",
];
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
  "rio",
  "wave",
  "termius",
  "prompt",
  "screen sharing",
  "microsoft remote desktop",
  "windows app",
  "utm",
  "parallels desktop",
  "vmware fusion",
  "virtualbox",
  "jump desktop",
  "teamviewer",
  "anydesk",
  "screens",
  "screens 5",
  "vnc viewer",
  "realvnc viewer",
  "parsec",
  "splashtop business",
  "splashtop personal",
  "chrome remote desktop",
  "microsoft remote desktop beta",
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

/** An AI app (Conductor, Claude, ChatGPT, Codex, Perplexity), by bundle id. */
export function isAiApp(front: AppIdentity): boolean {
  return AI_BUNDLES.has(bundleOf(front));
}

const YES_WORDS = String.raw`yes|proceed|continue|ok|okay|accept|allow|approve|always allow|always approve|allow always|don['’]t ask again|full access|trust|run|execute|bypass`;
const YES_QUALIFIER = String.raw`(?:once|always|anyway|all|everything|permissions|access|for (?:this|the) (?:session|chat|conversation|project|workspace|folder)|this (?:time|session|chat|conversation|project|workspace|folder|command|tool))`;
const YES_LONG_FORM = String.raw`, (?:allow|and don['’]t ask again|don['’]t ask again|always|for this session|proceed)(?![\p{L}\p{N}_])`;
/** The yes words, and "Open" too in a dialog or sheet. */
const yesWords = (dialog: boolean) =>
  `(?:${dialog ? "open|" : ""}${YES_WORDS})`;

export type PermissionSource = {
  /**
   * A button-role element's label, or a click that reached one: the button
   * rule. Otherwise (a clickable group or link) the strict rule.
   */
  button?: boolean;
  /** In a dialog or sheet, where "Open" is a yes too. */
  dialog?: boolean;
};

/**
 * A yes to an agent's permission prompt. Leading numbers, bullets and
 * symbols ("1. Yes", "❯ Yes", "[Run]") are trimmed first. "Open" is a yes
 * only in a dialog or sheet.
 * - Button rule: starts with a yes word followed by the end, a comma, a
 *   space or "(", at most 300 characters ("Yes, allow all edits during
 *   this session (shift+tab)", "Continue generating"), or anything the
 *   strict rule takes ("Allow…", "[Run]").
 * - Strict rule: a yes word alone or with a qualifier ("Allow once"), or
 *   "<yes word>, <at most 4 words>", within 40 characters; or a long form
 *   within 300: "<yes word>, allow…", "…, and don't ask again…", "…, don't
 *   ask again…", "…, always…", "…, for this session…", "…, proceed…".
 * In AI apps, editors and terminals these are the user's to press. The
 * notch helper's isPermissionLabel is the same.
 */
export function isPermissionLabel(
  text: string,
  { button = false, dialog = false }: PermissionSource = {}
): boolean {
  const yes = yesWords(dialog);
  let core = text.trim().replace(/^[^\p{L}]{0,8}/u, "");
  if (!/^\p{L}/u.test(core)) return false;
  if (
    button &&
    core.length <= 300 &&
    new RegExp(String.raw`^${yes}(?:$|[,\s(])`, "iu").test(core)
  )
    return true;
  core = core
    .replace(/[^\p{L}\p{N}]+$/u, "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    core.length <= 40 &&
    new RegExp(`^${yes}(?: ${YES_QUALIFIER})?$`, "iu").test(core)
  )
    return true;
  if (!new RegExp(String.raw`^${yes}, \S`, "iu").test(core)) return false;
  const rest = core
    .slice(core.indexOf(",") + 1)
    .trim()
    .split(" ");
  if (core.length <= 40 && rest.length <= 4) return true;
  return (
    core.length <= 300 && new RegExp(`^${yes}${YES_LONG_FORM}`, "iu").test(core)
  );
}

/**
 * Elements a click presses as a button: their own title, description or
 * label can be a yes. The helper's pressLabels add the static texts of the
 * pressable element a click lands in, never a text field's or document's
 * contents (like "// OK" in code). The notch helper keeps the same list.
 */
export const BUTTON_ROLES: ReadonlySet<string> = new Set([
  "AXButton",
  "AXMenuItem",
  "AXMenuButton",
  "AXPopUpButton",
  "AXCheckBox",
  "AXRadioButton",
  "AXLink",
]);

/**
 * Button roles whose labels are read under the button rule. The notch
 * helper keeps the same list.
 */
export const YES_BUTTON_ROLES: ReadonlySet<string> = new Set([
  "AXButton",
  "AXMenuItem",
  "AXRadioButton",
  "AXCheckBox",
  "AXPopUpButton",
  "AXMenuButton",
]);

export function permissionLabel(
  labels: readonly unknown[],
  source: PermissionSource = {}
): string | null {
  for (const label of labels) {
    if (typeof label === "string" && isPermissionLabel(label, source))
      return label.trim().slice(0, 120);
  }
  return null;
}

/** Typed text that answers a prompt rather than asks something: "y", "no", "2". */
export function isShortAnswer(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length <= 3 || /^(y|yes|n|no|\d)$/i.test(trimmed);
}

/** A code editor or IDE, by bundle id. */
export function isCodeEditor(front: AppIdentity): boolean {
  const bundle = bundleOf(front);
  return (
    bundle !== "" &&
    (EDITOR_BUNDLES.has(bundle) ||
      EDITOR_PREFIXES.some((prefix) => bundle.startsWith(prefix)))
  );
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
    (text) =>
      typeof text === "string" &&
      /\b(terminal|console|virtual machine|remote desktop|vnc)\b/i.test(text)
  );
}

/**
 * Where keys go, and so what's held:
 * - "runsCode": a terminal or script runner (or an editor's terminal):
 *   every keystroke, typed text and paste can run something, so all are held;
 * - "codeEditor": typing text is free; Return, submit, shortcuts and
 *   function keys are held;
 * - "free": an AI app or the user's document: Return and submit are free;
 * - "other": Return, Space, submit and ⌘⇧/⌘⌥ shortcuts can send: held.
 */
export type KeyContext = "free" | "codeEditor" | "runsCode" | "other";

export function keyContext(
  front: AppIdentity,
  focus?: FocusedElement
): KeyContext {
  if (isRunsCodeApp(front) || isTerminalFocus(focus)) return "runsCode";
  if (isCodeEditor(front)) return "codeEditor";
  return isFreeApp(front) ? "free" : "other";
}

/** Items that build, test, profile or launch code in an editor or terminal. */
const EXEC_ITEMS = /^(test|profile|analy[sz]e|archive|launch)\b/i;

/** Menus whose items run, build or debug something in an editor or terminal. */
const EXEC_MENUS = /^(run|debug|product|build|terminal|tasks|shell|script)$/i;

/** A menu item that runs code where code runs (an editor or terminal), or that pastes into a terminal. */
export function runsFromMenu(
  context: KeyContext,
  resolved: readonly string[]
): string | null {
  if (context !== "runsCode" && context !== "codeEditor") return null;
  const last = resolved.at(-1) ?? "";
  if (resolved.length > 1 && EXEC_MENUS.test((resolved[0] ?? "").trim()))
    return resolved.join(" > ");
  if (EXEC_ITEMS.test(last.trim())) return resolved.join(" > ");
  if (RUN_LABEL.test(last)) {
    // Pasting only runs in a terminal.
    if (/paste/i.test(last) && context !== "runsCode") return null;
    return resolved.join(" > ");
  }
  return null;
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

/** Files that run or install when opened. */
const RUNNABLE_FILE =
  /\.(app|command|pkg|mpkg|sh|zsh|bash|tool|terminal|workflow|scpt|scptd|applescript|action|shortcut|dmg|jar)\/?$/i;

/** Where a single click opens the item under it. */
const LAUNCHERS = new Set([
  "com.apple.dock",
  "com.apple.spotlight",
  "com.raycast.macos",
  "com.runningwithcrayons.alfred",
  "com.runningwithcrayons.alfred-2",
]);

export function isLauncher(owner: AppIdentity): boolean {
  return LAUNCHERS.has(bundleOf(owner));
}

/** A label or file under a click is an app, script or installer by its name. */
export function runnableName(
  url: string,
  labels: readonly string[]
): string | null {
  const label = labels.find((text) => RUNNABLE_FILE.test(text.trim()));
  if (label) return label.trim().slice(0, 120);
  if (url && RUNNABLE_FILE.test(url)) {
    const name = decodeURIComponent(
      url.replace(/\/$/, "").split("/").pop() ?? url
    );
    return name.slice(0, 120);
  }
  return null;
}

/**
 * A menu item that opens or runs something wherever it is: in Finder any
 * "Open…" item; anywhere "Open With…", a Services item, and anything that
 * opens a terminal ("New Terminal at Folder", "Show in Terminal").
 */
export function opensFromMenu(
  owner: AppIdentity,
  resolved: readonly string[]
): boolean {
  const items = resolved.map((item) => item.trim());
  if (
    bundleOf(owner) === FINDER_BUNDLE &&
    items.some((item) => /^open\b/i.test(item))
  )
    return true;
  if (items.some((item) => /^open with\b/i.test(item))) return true;
  // Services and Quick Actions run workflows and scripts, wherever they show.
  if (items.some((item) => /^(services|quick actions)$/i.test(item)))
    return true;
  return /\b(terminal|iterm2?)\b/i.test(items.at(-1) ?? "");
}

/**
 * Why choosing this menu item needs the user's OK, or null: it commits,
 * runs code where code runs, opens or runs something, or names an app or
 * script. The same for `mac_menu` and a click on a menu item.
 */
export function menuHold(
  owner: AppIdentity,
  resolved: readonly string[]
): string | null {
  return (
    commitLabel([resolved.at(-1)]) ??
    runsFromMenu(keyContext(owner), resolved) ??
    (opensFromMenu(owner, resolved) ? resolved.join(" > ") : null) ??
    runnableName("", resolved)
  );
}

/** A browser's "Open <App>" button: it hands a link to another app (zoom.us, Terminal…). */
export function opensExternalApp(
  owner: AppIdentity,
  labels: readonly string[]
): string | null {
  if (!BROWSER_BUNDLES.has(bundleOf(owner))) return null;
  const label = labels.find((text) => /^open\s+\S/i.test(text.trim()));
  return label ? label.trim().slice(0, 120) : null;
}

/** A drop target that hands the item to someone: AirDrop, a person or contact. */
const SHARE_TARGET = /\b(airdrop|contacts?|people|person|recipients?)\b/i;
const PEOPLE_BUNDLES = new Set([
  "com.apple.addressbook",
  "com.apple.mobilesms",
  "com.apple.facetime",
  "com.apple.sharingd",
]);

/**
 * Why a drag needs the user's OK, or null: what's dragged runs, or is text
 * across lines; or where it lands opens, runs or shares it.
 */
export function dragHold(
  source: { labels: readonly string[]; url: string; selectedText?: string },
  drop: {
    app: string;
    bundleId: string;
    role: string;
    labels: readonly string[];
    url: string;
  }
): string | null {
  const dragged = runnableName(source.url, [...source.labels]);
  if (dragged) return `it drags ${dragged}, which can run`;
  if (
    (source.selectedText ?? "").includes("\n") ||
    source.labels.some((label) => label.includes("\n"))
  )
    return "it drags text across lines, which can run where it lands";
  const owner = { app: drop.app, bundleId: drop.bundleId };
  if (isLauncher(owner) || drop.role === "AXDockItem")
    return "it drops onto the Dock or a launcher, which opens it";
  const app = runnableName(drop.url, [...drop.labels]);
  if (app) return `it drops onto ${app}, which opens it`;
  const context = keyContext(owner);
  if (context === "runsCode" || context === "codeEditor")
    return `it drops into ${drop.app || "an app"}, where it can run`;
  if (
    PEOPLE_BUNDLES.has(bundleOf(owner)) ||
    drop.labels.some((label) => SHARE_TARGET.test(label))
  )
    return "it drops onto AirDrop or a person, which shares it";
  const commit = commitLabel(drop.labels);
  if (commit) return `it drops onto "${commit}"`;
  return null;
}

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

/**
 * A link that could carry the user's data out: over 200 characters, a query
 * and fragment over 100, or one path or query part over 80 (an opaque blob).
 */
export function longUrlTail(raw: string): boolean {
  if (raw.length > 200) return true;
  try {
    const url = new URL(raw);
    if (url.search.length + url.hash.length > 100) return true;
    const parts = [
      ...url.pathname.split("/"),
      ...`${url.search.slice(1)}&${url.hash.slice(1)}`.split(/[&=]/),
    ];
    return parts.some((part) => part.length > 80);
  } catch {
    return true;
  }
}

/** Browsers, where a password manager's extension can show up in the page. */
const BROWSER_BUNDLES = new Set([
  "com.apple.safari",
  "com.google.chrome",
  "com.google.chrome.canary",
  "com.brave.browser",
  "com.microsoft.edgemac",
  "company.thebrowser.browser",
  "org.mozilla.firefox",
  "com.vivaldi.vivaldi",
  "com.operasoftware.opera",
  "org.chromium.chromium",
  "ai.perplexity.comet",
  "com.kagi.kagimacos",
  "app.zen-browser.zen",
]);
const PASSWORD_EXTENSION =
  /\b(bitwarden|1password|lastpass|dashlane|keeper|proton pass)\b/i;

/** A password manager's extension, in a browser: its name in what Flow would act on. */
export function passwordExtension(
  owner: AppIdentity,
  labels: readonly unknown[]
): string | null {
  if (!BROWSER_BUNDLES.has(bundleOf(owner))) return null;
  for (const label of labels) {
    if (typeof label === "string") {
      const match = PASSWORD_EXTENSION.exec(label);
      if (match) return match[1];
    }
  }
  return null;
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
