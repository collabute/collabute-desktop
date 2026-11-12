import {
  defineTranslations,
  type TranslationTable,
} from "../../shared/i18n/translate";
import shared from "../../shared/i18n/shared-translations";

/** Main-process phrases: tray, menus, notifications, native dialogs. */
const main = defineTranslations({
  // Obvee share links
  "You're offline. Try again when you're back online.": {
    fa: "آفلاین هستید. وقتی دوباره آنلاین شدید امتحان کنید.",
    ar: "أنت غير متصل. حاول مرة أخرى عند عودة الاتصال.",
  },
  "This task has no result to share.": {
    fa: "این کار نتیجه‌ای برای اشتراک‌گذاری ندارد.",
    ar: "لا توجد نتيجة لهذه المهمة لمشاركتها.",
  },
  "That isn't saved yet. Try again in a moment.": {
    fa: "هنوز ذخیره نشده است. چند لحظهٔ دیگر امتحان کنید.",
    ar: "لم يُحفظ بعد. حاول مرة أخرى بعد قليل.",
  },
  // Dictation microphone (notch)
  "Your mic isn't picking up any sound": {
    fa: "میکروفون شما هیچ صدایی دریافت نمی‌کند",
    ar: "الميكروفون لا يلتقط أي صوت",
  },
  "Change mic": { fa: "تغییر میکروفون", ar: "تغيير الميكروفون" },
  // Dictation that couldn't be transcribed (notch)
  "Couldn't transcribe — saved to your history": {
    fa: "متنی نشد — در تاریخچه ذخیره شد",
    ar: "تعذّر التحويل إلى نص — حُفظ في السجل",
  },
  Retry: { fa: "دوباره امتحان کنید", ar: "إعادة المحاولة" },
  "Transcribing your dictation…": {
    fa: "در حال تبدیل دیکتهٔ شما به متن…",
    ar: "جارٍ تحويل إملائك إلى نص…",
  },
  "Still couldn't transcribe. It's saved in your history.": {
    fa: "باز هم متنی نشد. در تاریخچه ذخیره شده است.",
    ar: "ما زال التحويل إلى نص متعذرًا. إنه محفوظ في السجل.",
  },
  Transcribed: { fa: "به متن تبدیل شد", ar: "تم التحويل إلى نص" },
  // Tray
  "Open Collabute": { fa: "باز کردن Collabute", ar: "فتح Collabute" },
  Quit: { fa: "خروج", ar: "إنهاء" },
  "Quit Collabute": { fa: "خروج از Collabute", ar: "إنهاء Collabute" },
  "Checking for Updates…": {
    fa: "در حال بررسی به‌روزرسانی…",
    ar: "جارٍ التحقق من التحديثات…",
  },
  "Install Update {version}": {
    fa: "نصب به‌روزرسانی {version}",
    ar: "تثبيت التحديث {version}",
  },
  "Install Update": { fa: "نصب به‌روزرسانی", ar: "تثبيت التحديث" },
  "Downloading Update…": {
    fa: "در حال دریافت به‌روزرسانی…",
    ar: "جارٍ تنزيل التحديث…",
  },
  "Restart to Install Update": {
    fa: "راه‌اندازی دوباره برای نصب",
    ar: "أعد التشغيل لتثبيت التحديث",
  },
  "Check for Updates…": { fa: "بررسی به‌روزرسانی…", ar: "التحقق من التحديثات…" },
  "Starting {name}…": { fa: "در حال شروع {name}…", ar: "جارٍ بدء {name}…" },
  "● {name} — {elapsed}": {
    fa: "● {name} — {elapsed}",
    ar: "● {name} — {elapsed}",
  },
  "Paused · {name} — {elapsed}": {
    fa: "متوقف · {name} — {elapsed}",
    ar: "متوقف مؤقتًا · {name} — {elapsed}",
  },
  "Stopping {name}…": { fa: "در حال توقف {name}…", ar: "جارٍ إيقاف {name}…" },
  "Pause Recording": { fa: "توقف موقت ضبط", ar: "إيقاف التسجيل مؤقتًا" },
  "Resume Recording": { fa: "ادامه ضبط", ar: "استئناف التسجيل" },
  "Stop Recording": { fa: "توقف ضبط", ar: "إيقاف التسجيل" },
  "Record Meeting": { fa: "ضبط جلسه", ar: "تسجيل اجتماع" },
  "Upcoming Meetings": { fa: "جلسه‌های پیش‌رو", ar: "الاجتماعات القادمة" },
  "{title} — {time}": { fa: "{title} — {time}", ar: "{title} — {time}" },
  "Settings…": { fa: "تنظیمات…", ar: "الإعدادات…" },
  "Hide to Tray on Close": {
    fa: "پنهان شدن در نوار منو هنگام بستن",
    ar: "الإخفاء في شريط القوائم عند الإغلاق",
  },
  "Recording • {name}": { fa: "در حال ضبط • {name}", ar: "يسجّل • {name}" },
  "Meeting soon • {title}": {
    fa: "جلسه به‌زودی • {title}",
    ar: "اجتماع قريبًا • {title}",
  },
  Meeting: { fa: "جلسه", ar: "اجتماع" },
  "Untitled meeting": { fa: "جلسه بدون عنوان", ar: "اجتماع بلا عنوان" },
  "Booked via {source}": {
    fa: "رزروشده با {source}",
    ar: "محجوز عبر {source}",
  },
  "Booked via {source} · {name}": {
    fa: "رزروشده با {source} · {name}",
    ar: "محجوز عبر {source} · {name}",
  },

  // Recording notifications
  "Recording already in progress": {
    fa: "ضبط در جریان است",
    ar: "التسجيل جارٍ بالفعل",
  },
  "Stop the current recording before starting another meeting.": {
    fa: "پیش از شروع جلسه دیگر، ضبط فعلی را متوقف کنید.",
    ar: "أوقف التسجيل الحالي قبل بدء اجتماع آخر.",
  },
  "Couldn't start recording": { fa: "ضبط شروع نشد", ar: "تعذّر بدء التسجيل" },
  "Collabute needs access to record": {
    fa: "Collabute برای ضبط به دسترسی نیاز دارد",
    ar: "يحتاج Collabute إلى إذن للتسجيل",
  },
  "Allow microphone and screen recording access, then start the recording again.":
    {
      fa: "دسترسی میکروفون و ضبط صفحه را بدهید، سپس ضبط را دوباره شروع کنید.",
      ar: "اسمح بالوصول إلى الميكروفون وتسجيل الشاشة، ثم ابدأ التسجيل مرة أخرى.",
    },
  "Recording isn't reaching Collabute": {
    fa: "صدای ضبط‌شده به Collabute نمی‌رسد",
    ar: "التسجيل لا يصل إلى Collabute",
  },
  "Collabute lost its connection and stopped retrying. Stop this recording and start a new one.":
    {
      fa: "Collabute اتصالش را از دست داد و دیگر تلاش نمی‌کند. این ضبط را متوقف کنید و یک ضبط تازه شروع کنید.",
      ar: "فقد Collabute الاتصال وتوقف عن المحاولة. أوقف هذا التسجيل وابدأ تسجيلًا جديدًا.",
    },
  "Recording stopped": { fa: "ضبط متوقف شد", ar: "توقف التسجيل" },
  "The microphone or system audio stopped working. What reached Collabute is saved.":
    {
      fa: "میکروفون یا صدای سیستم از کار افتاد. آنچه به Collabute رسیده ذخیره شده است.",
      ar: "توقف الميكروفون أو صوت النظام عن العمل. تم حفظ ما وصل إلى Collabute.",
    },
  "Open Collabute and start recording manually.": {
    fa: "Collabute را باز کنید و ضبط را دستی شروع کنید.",
    ar: "افتح Collabute وابدأ التسجيل يدويًا.",
  },
  "Not now": { fa: "الان نه", ar: "ليس الآن" },

  // Vercel linking
  "Vercel link requires sign-in": {
    fa: "اتصال Vercel نیاز به ورود دارد",
    ar: "ربط Vercel يتطلب تسجيل الدخول",
  },
  "Please sign in to Collabute, then retry linking your Vercel installation.": {
    fa: "وارد Collabute شوید و دوباره اتصال Vercel را امتحان کنید.",
    ar: "سجّل الدخول إلى Collabute، ثم أعد محاولة ربط Vercel.",
  },
  "Vercel link failed": { fa: "اتصال Vercel انجام نشد", ar: "فشل ربط Vercel" },
  "We could not link this Vercel installation. Open settings and try again.": {
    fa: "نتوانستیم این نصب Vercel را وصل کنیم. تنظیمات را باز کنید و دوباره امتحان کنید.",
    ar: "تعذّر ربط Vercel. افتح الإعدادات وحاول مرة أخرى.",
  },
  "Vercel linked": { fa: "Vercel وصل شد", ar: "تم ربط Vercel" },
  "Your Vercel installation is now connected to Collabute.": {
    fa: "Vercel شما اکنون به Collabute وصل است.",
    ar: "أصبح Vercel متصلًا الآن بـ Collabute.",
  },
  "Network error while linking Vercel. Please try again.": {
    fa: "خطای شبکه هنگام اتصال Vercel. دوباره امتحان کنید.",
    ar: "خطأ في الشبكة أثناء ربط Vercel. يُرجى المحاولة مرة أخرى.",
  },

  // Application menu
  "About {appName}": { fa: "درباره {appName}", ar: "حول {appName}" },
  Services: { fa: "سرویس‌ها", ar: "الخدمات" },
  "Hide {appName}": { fa: "پنهان کردن {appName}", ar: "إخفاء {appName}" },
  "Hide Others": { fa: "پنهان کردن بقیه", ar: "إخفاء الآخرين" },
  "Show All": { fa: "نمایش همه", ar: "إظهار الكل" },
  "Quit {appName}": { fa: "خروج از {appName}", ar: "إنهاء {appName}" },
  Edit: { fa: "ویرایش", ar: "تحرير" },
  Undo: { fa: "واگرد", ar: "تراجع" },
  Redo: { fa: "انجام دوباره", ar: "إعادة" },
  Cut: { fa: "برش", ar: "قص" },
  Copy: { fa: "کپی", ar: "نسخ" },
  Paste: { fa: "چسباندن", ar: "لصق" },
  "Paste and Match Style": {
    fa: "چسباندن و هماهنگ کردن سبک",
    ar: "لصق ومطابقة النمط",
  },
  Delete: { fa: "حذف", ar: "حذف" },
  "Select All": { fa: "انتخاب همه", ar: "تحديد الكل" },
  View: { fa: "نما", ar: "عرض" },
  Reload: { fa: "بارگذاری دوباره", ar: "إعادة التحميل" },
  "Force Reload": { fa: "بارگذاری دوباره اجباری", ar: "فرض إعادة التحميل" },
  "Toggle Developer Tools": { fa: "ابزارهای توسعه‌دهنده", ar: "أدوات المطوّر" },
  "Actual Size": { fa: "اندازه واقعی", ar: "الحجم الفعلي" },
  "Zoom In": { fa: "بزرگ‌نمایی", ar: "تكبير" },
  "Zoom Out": { fa: "کوچک‌نمایی", ar: "تصغير" },
  "Toggle Full Screen": { fa: "تمام‌صفحه", ar: "ملء الشاشة" },
  Window: { fa: "پنجره", ar: "نافذة" },
  Minimize: { fa: "کوچک کردن", ar: "تصغير النافذة" },
  Zoom: { fa: "بزرگ کردن", ar: "تكبير النافذة" },
  Close: { fa: "بستن", ar: "إغلاق" },
  "Bring All to Front": {
    fa: "آوردن همه به جلو",
    ar: "إحضار الكل إلى المقدمة",
  },
  Help: { fa: "راهنما", ar: "مساعدة" },
  "Learn More": { fa: "بیشتر بدانید", ar: "اعرف المزيد" },

  // Dictation
  "Dictation pauses while a meeting is recording.": {
    fa: "هنگام ضبط جلسه، دیکته متوقف می‌شود.",
    ar: "يتوقف الإملاء أثناء تسجيل اجتماع.",
  },
  "Dictation is paused until billing is updated.": {
    fa: "دیکته تا به‌روزرسانی صورت‌حساب متوقف است.",
    ar: "الإملاء متوقف حتى يتم تحديث الفوترة.",
  },
  "Dictation stopped": { fa: "دیکته متوقف شد", ar: "توقف الإملاء" },
  "The microphone is in use for a meeting recording.": {
    fa: "میکروفون برای ضبط جلسه در حال استفاده است.",
    ar: "الميكروفون مستخدم لتسجيل اجتماع.",
  },
  "Dictate into any app": { fa: "دیکته در هر برنامه", ar: "أملِ في أي تطبيق" },
  "Double-tap {key} to turn speech into text.": {
    fa: "برای تبدیل گفتار به متن، دو بار {key} را بزنید.",
    ar: "انقر {key} مرتين لتحويل الكلام إلى نص.",
  },
  "Press {key} to turn speech into text.": {
    fa: "برای تبدیل گفتار به متن، {key} را بزنید.",
    ar: "اضغط {key} لتحويل الكلام إلى نص.",
  },
  "Collabute pastes the text into whichever app you are typing in. macOS needs Accessibility access to hear that shortcut and to paste.":
    {
      fa: "Collabute متن را در هر برنامه‌ای که در آن تایپ می‌کنید می‌چسباند. macOS برای شنیدن این میان‌بر و چسباندن، به دسترسی Accessibility نیاز دارد.",
      ar: "يلصق Collabute النص في أي تطبيق تكتب فيه. يحتاج macOS إلى إذن Accessibility لالتقاط هذا الاختصار واللصق.",
    },
  "Open Accessibility Settings": {
    fa: "باز کردن تنظیمات Accessibility",
    ar: "فتح إعدادات Accessibility",
  },
  "Tap {key} once to finish": {
    fa: "برای پایان یک بار {key} را بزنید",
    ar: "انقر {key} مرة للإنهاء",
  },
  "Let go of {key} to finish": {
    fa: "برای پایان {key} را رها کنید",
    ar: "اترك {key} للإنهاء",
  },
  "The agent pauses while a meeting is recording.": {
    fa: "دستیار در زمان ضبط جلسه متوقف می‌شود.",
    ar: "يتوقف المساعد أثناء تسجيل اجتماع.",
  },
  "Tap {key} to finish": {
    fa: "برای پایان {key} را بزنید",
    ar: "انقر {key} للإنهاء",
  },
  "Tap ⌘ to finish": {
    fa: "برای پایان ⌘ را بزنید",
    ar: "انقر ⌘ للإنهاء",
  },
  "Thinking…": {
    fa: "در حال فکر کردن…",
    ar: "جارٍ التفكير…",
  },
  "Couldn't reach Collabute. Try again.": {
    fa: "به Collabute دسترسی نشد. دوباره امتحان کنید.",
    ar: "تعذّر الوصول إلى Collabute. حاول مرة أخرى.",
  },
  "Doing it…": {
    fa: "در حال انجام…",
    ar: "جارٍ التنفيذ…",
  },
  "Cancelling…": {
    fa: "در حال لغو…",
    ar: "جارٍ الإلغاء…",
  },
  Done: {
    fa: "انجام شد",
    ar: "تم",
  },
  Cancelled: {
    fa: "لغو شد",
    ar: "أُلغي",
  },
  "Done.": {
    fa: "انجام شد.",
    ar: "تم.",
  },
  "Okay, I won't.": {
    fa: "باشه، انجامش نمی‌دهم.",
    ar: "حسنًا، لن أفعل.",
  },
  Send: {
    fa: "ارسال",
    ar: "إرسال",
  },
  "I couldn't confirm that went through. Check before trying again.": {
    fa: "نتوانستم مطمئن شوم انجام شد. قبل از تلاش دوباره بررسی کنید.",
    ar: "لم أتمكن من التأكد من إتمام ذلك. تحقق قبل المحاولة مرة أخرى.",
  },
  "This timed out. Ask Obvee again.": {
    fa: "زمانش تمام شد. دوباره از Obvee بخواهید.",
    ar: "انتهت المهلة. اطلب من Obvee مرة أخرى.",
  },
  "That's not the draft on screen. Ask Obvee again.": {
    fa: "این همان پیش‌نویسی نیست که روی صفحه است. دوباره از Obvee بخواهید.",
    ar: "هذه ليست المسودة المعروضة. اطلب من Obvee مرة أخرى.",
  },
  "I won't press Send on an email I couldn't show you. Press Send in Gmail yourself.": {
    fa: "ایمیلی را که نتوانستم نشانتان بدهم نمی‌فرستم. خودتان در جیمیل روی ارسال بزنید.",
    ar: "لن أضغط إرسال لبريد لم أتمكن من عرضه عليك. اضغط إرسال في Gmail بنفسك.",
  },
  "That didn't go through. Try again.": {
    fa: "انجام نشد. دوباره امتحان کنید.",
    ar: "لم يتم ذلك. حاول مرة أخرى.",
  },
  "On it.": {
    fa: "حتماً، الان.",
    ar: "على الفور.",
  },
  "Got it.": {
    fa: "فهمیدم.",
    ar: "فهمت.",
  },
  "On it": {
    fa: "انجامش می‌دهم",
    ar: "سأقوم بذلك",
  },
  Skipped: {
    fa: "رد شد",
    ar: "تم التخطي",
  },
  "Okay, I'll skip that.": {
    fa: "باشه، از آن می‌گذرم.",
    ar: "حسنًا، سأتخطى ذلك.",
  },
  Deny: {
    fa: "رد کردن",
    ar: "رفض",
  },
  Approve: {
    fa: "تأیید",
    ar: "موافقة",
  },
  "Hmm, one sec.": {
    fa: "اوم، یک لحظه.",
    ar: "امم، لحظة.",
  },
  "Mm, let me see.": {
    fa: "خب، بذار ببینم.",
    ar: "حسنًا، دعني أرى.",
  },
  "Okay, um, one moment.": {
    fa: "باشه، اِم، یک لحظه.",
    ar: "حسنًا، اممم، لحظة واحدة.",
  },
  "Hmm, still on it.": {
    fa: "اوم، هنوز دارم انجامش می‌دم.",
    ar: "امم، ما زلت أعمل عليه.",
  },
  "Bear with me a sec.": {
    fa: "یه لحظه صبر کن.",
    ar: "انتظرني لحظة.",
  },
  "Mm, almost there.": {
    fa: "خب، تقریباً تمومه.",
    ar: "حسنًا، اقتربت.",
  },
  Open: {
    fa: "باز کردن",
    ar: "فتح",
  },
  Stop: {
    fa: "توقف",
    ar: "إيقاف",
  },
  "Okay, on it.": {
    fa: "باشه، الان انجامش می‌دهم.",
    ar: "حسنًا، سأبدأ الآن.",
  },
  "Finish signing in to {name} in your browser": {
    fa: "ورود به {name} را در مرورگر تمام کنید",
    ar: "أكمل تسجيل الدخول إلى {name} في متصفحك",
  },
  "Opening your browser.": {
    fa: "مرورگرتان را باز می‌کنم.",
    ar: "سأفتح متصفحك.",
  },
  "Connect sites was closed.": {
    fa: "پنجرهٔ اتصال سایت‌ها بسته شد.",
    ar: "أُغلقت نافذة ربط المواقع.",
  },
  "Add Flow to Chrome, then press Let Flow work on websites": {
    fa: "Flow را به Chrome اضافه کنید، بعد «Let Flow work on websites» را بزنید",
    ar: "أضف Flow إلى Chrome، ثم اضغط «Let Flow work on websites»",
  },
  "Opening Chrome.": {
    fa: "Chrome را باز می‌کنم.",
    ar: "سأفتح Chrome.",
  },
  "Connect Chrome was closed.": {
    fa: "اتصال Chrome بسته شد.",
    ar: "أُغلق ربط Chrome.",
  },
  "Couldn't connect Chrome. Try again.": {
    fa: "اتصال Chrome انجام نشد. دوباره امتحان کنید.",
    ar: "تعذّر ربط Chrome. حاول مرة أخرى.",
  },
  "{name} connected": {
    fa: "{name} وصل شد",
    ar: "تم ربط {name}",
  },
  "Picking up where we left off": {
    fa: "از همان‌جا ادامه می‌دهم",
    ar: "نكمل من حيث توقفنا",
  },
  "{name} is connected. Picking up where we left off.": {
    fa: "{name} وصل شد. از همان‌جا ادامه می‌دهم.",
    ar: "تم ربط {name}. نكمل من حيث توقفنا.",
  },
  "Finish setting up {name} in Settings": {
    fa: "راه‌اندازی {name} را در تنظیمات تمام کنید",
    ar: "أكمل إعداد {name} في الإعدادات",
  },
  "Couldn't start the sign-in. Try again.": {
    fa: "ورود شروع نشد. دوباره امتحان کنید.",
    ar: "تعذّر بدء تسجيل الدخول. حاول مرة أخرى.",
  },
  "The sign-in took too long. Try again.": {
    fa: "ورود بیش از حد طول کشید. دوباره امتحان کنید.",
    ar: "استغرق تسجيل الدخول وقتًا طويلاً. حاول مرة أخرى.",
  },
  Okay: {
    fa: "باشه",
    ar: "حسنًا",
  },
  Reconnect: {
    fa: "اتصال دوباره",
    ar: "إعادة الربط",
  },
  Connect: {
    fa: "اتصال",
    ar: "ربط",
  },
  "Open Settings": {
    fa: "باز کردن تنظیمات",
    ar: "فتح الإعدادات",
  },
  Cancel: {
    fa: "لغو",
    ar: "إلغاء",
  },
  Confirm: {
    fa: "تأیید",
    ar: "تأكيد",
  },
  "Press {key} to finish": {
    fa: "برای پایان {key} را بزنید",
    ar: "اضغط {key} للإنهاء",
  },

  // Dialogs, notifications, and menus
  "A new version is available.": {
    fa: "نسخه جدیدی در دسترس است.",
    ar: "يتوفر إصدار جديد.",
  },
  "Allow Meeting Audio on Your Mac": {
    fa: "اجازه صدای جلسه روی مک",
    ar: "السماح بصوت الاجتماعات على Mac",
  },
  "Collabute needs Screen & System Audio Recording access to capture audio from Zoom, Meet, and Teams.":
    {
      fa: "Collabute برای ضبط صدای Zoom، Meet و Teams به دسترسی Screen & System Audio Recording نیاز دارد.",
      ar: "يحتاج Collabute إلى إذن Screen & System Audio Recording لالتقاط الصوت من Zoom وMeet وTeams.",
    },
  "Collabute notifications": {
    fa: "اعلان‌های Collabute",
    ar: "إشعارات Collabute",
  },
  Continue: { fa: "ادامه", ar: "متابعة" },
  "Could not start dictation. Please try again.": {
    fa: "دیکته شروع نشد. دوباره امتحان کنید.",
    ar: "تعذّر بدء الإملاء. يُرجى المحاولة مرة أخرى.",
  },
  "Could not start speech recognition. Please try again.": {
    fa: "تشخیص گفتار شروع نشد. دوباره امتحان کنید.",
    ar: "تعذّر بدء التعرّف على الكلام. يُرجى المحاولة مرة أخرى.",
  },
  "Couldn't paste": { fa: "چسباندن انجام نشد", ar: "تعذّر اللصق" },
  "Couldn't start dictation.": { fa: "دیکته شروع نشد.", ar: "تعذّر بدء الإملاء." },
  "Current version: {version}": {
    fa: "نسخه فعلی: {version}",
    ar: "الإصدار الحالي: {version}",
  },
  "Delete Folder…": { fa: "حذف پوشه…", ar: "حذف المجلد…" },
  "Dictation copied": { fa: "دیکته کپی شد", ar: "تم نسخ الإملاء" },
  // Transforms (Rewrite selection)
  "You've rewritten a lot this hour. Try again later.": {
    fa: "این ساعت زیاد بازنویسی کرده‌اید. بعداً دوباره امتحان کنید.",
    ar: "أعدت الصياغة كثيرًا هذه الساعة. حاول مرة أخرى لاحقًا.",
  },
  "You've rewritten a lot this hour. Try again in {minutes} min.": {
    fa: "این ساعت زیاد بازنویسی کرده‌اید. {minutes} دقیقه دیگر دوباره امتحان کنید.",
    ar: "أعدت الصياغة كثيرًا هذه الساعة. حاول مرة أخرى بعد {minutes} دقيقة.",
  },
  "That's too long to rewrite. Select up to {limit} characters.": {
    fa: "این متن برای بازنویسی خیلی بلند است. حداکثر {limit} نویسه انتخاب کنید.",
    ar: "النص أطول من أن تُعاد صياغته. حدّد حتى {limit} حرف.",
  },
  "Select some text to rewrite first.": {
    fa: "اول متنی را برای بازنویسی انتخاب کنید.",
    ar: "حدّد نصًا لإعادة صياغته أولًا.",
  },
  "Sign in to Collabute to rewrite text.": {
    fa: "برای بازنویسی متن وارد Collabute شوید.",
    ar: "سجّل الدخول إلى Collabute لإعادة صياغة النص.",
  },
  "Rewriting isn't available right now.": {
    fa: "بازنویسی الان در دسترس نیست.",
    ar: "إعادة الصياغة غير متاحة الآن.",
  },
  "Rewriting took too long. Try again.": {
    fa: "بازنویسی بیش از حد طول کشید. دوباره امتحان کنید.",
    ar: "استغرقت إعادة الصياغة وقتًا طويلًا. حاول مرة أخرى.",
  },
  "Rewrite cancelled": { fa: "بازنویسی لغو شد", ar: "أُلغيت إعادة الصياغة" },
  "Couldn't rewrite that. Try again.": {
    fa: "بازنویسی انجام نشد. دوباره امتحان کنید.",
    ar: "تعذّرت إعادة الصياغة. حاول مرة أخرى.",
  },
  "Allow Accessibility to rewrite text": {
    fa: "برای بازنویسی متن به Accessibility اجازه دهید",
    ar: "اسمح بإمكانية الوصول لإعادة صياغة النص",
  },
  "Collabute reads the selection and pastes the rewrite with it.": {
    fa: "Collabute با آن متن انتخاب‌شده را می‌خواند و بازنویسی را می‌چسباند.",
    ar: "يقرأ Collabute التحديد بها ويلصق النص المُعاد صياغته.",
  },
  "{keys} is used by another app": {
    fa: "برنامه دیگری از {keys} استفاده می‌کند",
    ar: "يستخدم تطبيق آخر {keys}",
  },
  "Rewrite selection is off. Change its shortcut in Settings › Dictation.": {
    fa: "بازنویسی متن انتخاب‌شده خاموش است. میان‌بر آن را در تنظیمات › دیکته تغییر دهید.",
    ar: "إعادة صياغة التحديد متوقفة. غيّر اختصارها من الإعدادات › الإملاء.",
  },
  "Rewriting…": { fa: "در حال بازنویسی…", ar: "جارٍ إعادة الصياغة…" },
  Rewritten: { fa: "بازنویسی شد", ar: "تمت إعادة الصياغة" },
  "Rewrite copied": { fa: "بازنویسی کپی شد", ar: "نُسخ النص المُعاد صياغته" },
  "Press ⌘V to paste it.": {
    fa: "برای چسباندن ⌘V را بزنید.",
    ar: "اضغط ⌘V للصقه.",
  },
  "The selection changed, so it wasn't pasted. Press ⌘V to paste it.": {
    fa: "انتخاب تغییر کرد، پس چسبانده نشد. برای چسباندن ⌘V را بزنید.",
    ar: "تغيّر التحديد، لذا لم يُلصق. اضغط ⌘V للصقه.",
  },
  "Rewritten, not pasted": {
    fa: "بازنویسی شد، چسبانده نشد",
    ar: "أُعيدت الصياغة ولم تُلصق",
  },
  "The selection changed while it was rewriting.": {
    fa: "انتخاب در حین بازنویسی تغییر کرد.",
    ar: "تغيّر التحديد أثناء إعادة الصياغة.",
  },
  Copied: { fa: "کپی شد", ar: "تم النسخ" },
  "Added to your dictionary": {
    fa: "به واژه‌نامه‌تان اضافه شد",
    ar: "أُضيفت إلى قاموسك",
  },
  "Dictation is unavailable for the current language.": {
    fa: "دیکته برای زبان فعلی در دسترس نیست.",
    ar: "الإملاء غير متاح للغة الحالية.",
  },
  "Dictation is unavailable on this Mac.": {
    fa: "دیکته روی این مک در دسترس نیست.",
    ar: "الإملاء غير متاح على جهاز Mac هذا.",
  },
  Dismiss: { fa: "بستن", ar: "تجاهل" },
  "Edit Folder…": { fa: "ویرایش پوشه…", ar: "تعديل المجلد…" },
  "Finish In System Settings": {
    fa: "در تنظیمات سیستم کامل کنید",
    ar: "أكمل في إعدادات النظام",
  },
  Later: { fa: "بعداً", ar: "لاحقًا" },
  "Meeting in {minutes} minutes": {
    fa: "جلسه تا {minutes} دقیقه دیگر",
    ar: "اجتماع بعد {minutes} دقائق",
  },
  "Meeting starting now": {
    fa: "جلسه همین حالا شروع می‌شود",
    ar: "يبدأ الاجتماع الآن",
  },
  "Microphone permission is required for dictation.": {
    fa: "برای دیکته مجوز میکروفون لازم است.",
    ar: "يلزم إذن الميكروفون للإملاء.",
  },
  "No Updates Available": { fa: "به‌روزرسانی‌ای نیست", ar: "لا توجد تحديثات" },
  "No microphone detected. Please connect a microphone and try again.": {
    fa: "میکروفونی پیدا نشد. یک میکروفون وصل کنید و دوباره امتحان کنید.",
    ar: "لم يتم اكتشاف ميكروفون. وصّل ميكروفونًا وحاول مرة أخرى.",
  },
  "Not Now": { fa: "الان نه", ar: "ليس الآن" },
  "Open System Settings": {
    fa: "باز کردن تنظیمات سیستم",
    ar: "فتح إعدادات النظام",
  },
  "Pin Folder": { fa: "سنجاق کردن پوشه", ar: "تثبيت المجلد" },
  "Unpin Folder": { fa: "برداشتن سنجاق پوشه", ar: "إلغاء تثبيت المجلد" },
  "Prep is ready": { fa: "آمادگی جلسه حاضر است", ar: "التحضير جاهز" },
  "Press ⌘V to paste it. Accessibility access lets Collabute paste for you.": {
    fa: "برای چسباندن ⌘V را بزنید. با دسترسی Accessibility، Collabute خودش می‌چسباند.",
    ar: "اضغط ⌘V للصقه. يتيح إذن Accessibility لـ Collabute اللصق نيابة عنك.",
  },
  "Press Ctrl+V to paste it.": {
    fa: "برای چسباندن Ctrl+V را بزنید.",
    ar: "اضغط Ctrl+V للصقه.",
  },
  "Restart Now": { fa: "راه‌اندازی دوباره", ar: "إعادة التشغيل الآن" },
  "Collabute couldn't paste into that window, so your words are on the clipboard. Press Ctrl+V to paste them.":
    {
      fa: "Collabute نتوانست در آن پنجره بچسباند، پس متن شما در کلیپ‌بورد است. برای چسباندن Ctrl+V را بزنید.",
      ar: "تعذّر على Collabute اللصق في تلك النافذة، لذا نصّك في الحافظة. اضغط Ctrl+V للصقه.",
    },
  "Dictation not pasted": {
    fa: "دیکته چسبانده نشد",
    ar: "لم يُلصق الإملاء",
  },
  "Another app was using the clipboard. Your words are saved in Collabute under Dictation, ready to copy.":
    {
      fa: "برنامه دیگری از کلیپ‌بورد استفاده می‌کرد. متن شما در Collabute، بخش دیکته، برای کپی ذخیره شده است.",
      ar: "كان تطبيق آخر يستخدم الحافظة. نصّك محفوظ في Collabute ضمن الإملاء، جاهز للنسخ.",
    },
  "Background jobs (1)": {
    fa: "کارهای پس‌زمینه (۱)",
    ar: "المهام في الخلفية (1)",
  },
  "Background jobs ({count})": {
    fa: "کارهای پس‌زمینه ({count})",
    ar: "المهام في الخلفية ({count})",
  },

  "Save document": { fa: "ذخیره سند", ar: "حفظ المستند" },
  "Save file": { fa: "ذخیره فایل", ar: "حفظ الملف" },
  "Speech recognition model is missing. Please restart the app.": {
    fa: "مدل تشخیص گفتار پیدا نشد. برنامه را دوباره راه‌اندازی کنید.",
    ar: "نموذج التعرّف على الكلام مفقود. يُرجى إعادة تشغيل التطبيق.",
  },
  "Speech recognition permission is required for dictation.": {
    fa: "برای دیکته مجوز تشخیص گفتار لازم است.",
    ar: "يلزم إذن التعرّف على الكلام للإملاء.",
  },
  "Take Notes": { fa: "یادداشت‌برداری", ar: "تدوين الملاحظات" },
  "The update will be installed when you restart Collabute.": {
    fa: "به‌روزرسانی هنگام راه‌اندازی دوباره Collabute نصب می‌شود.",
    ar: "سيُثبَّت التحديث عند إعادة تشغيل Collabute.",
  },
  "Turn on Screen & System Audio Recording for Collabute to continue.": {
    fa: "برای ادامه، Screen & System Audio Recording را برای Collabute روشن کنید.",
    ar: "فعّل Screen & System Audio Recording لـ Collabute للمتابعة.",
  },
  "Update Available": { fa: "به‌روزرسانی در دسترس است", ar: "يتوفر تحديث" },
  "Update Failed": { fa: "به‌روزرسانی انجام نشد", ar: "فشل التحديث" },
  "Update Now": { fa: "به‌روزرسانی کن", ar: "التحديث الآن" },
  "Update Ready": { fa: "به‌روزرسانی آماده است", ar: "التحديث جاهز" },
  "Version {version} has been downloaded.": {
    fa: "نسخه {version} دانلود شد.",
    ar: "تم تنزيل الإصدار {version}.",
  },
  "Version {version} is available.": {
    fa: "نسخه {version} در دسترس است.",
    ar: "الإصدار {version} متاح.",
  },
  "We'll open Privacy & Security to the right page.\n\nIf Collabute is not listed yet, click + and add it from your Applications folder. You may need to quit and reopen Collabute after enabling it.":
    {
      fa: "Privacy & Security را در صفحه درست باز می‌کنیم.\n\nاگر Collabute هنوز در فهرست نیست، روی + بزنید و آن را از پوشه Applications اضافه کنید. شاید لازم باشد پس از فعال کردن، Collabute را ببندید و دوباره باز کنید.",
      ar: "سنفتح Privacy & Security على الصفحة الصحيحة.\n\nإذا لم يظهر Collabute بعد، انقر + وأضفه من مجلد Applications. قد تحتاج إلى إغلاق Collabute وإعادة فتحه بعد التفعيل.",
    },
  "Would you like to download it now?": {
    fa: "می‌خواهید همین حالا دانلودش کنید؟",
    ar: "هل تريد تنزيله الآن؟",
  },
  "You'll get a heads-up before meetings start.": {
    fa: "پیش از شروع جلسه‌ها یادآوری دریافت می‌کنید.",
    ar: "ستتلقى تنبيهًا قبل بدء الاجتماعات.",
  },
  "Your dictation is in history.": {
    fa: "دیکته شما در تاریخچه هست.",
    ar: "الإملاء محفوظ في السجل.",
  },
  "You're running the latest version.": {
    fa: "آخرین نسخه را دارید.",
    ar: "أنت تستخدم أحدث إصدار.",
  },
  "macOS controls this permission. Continue and Collabute will ask macOS for access first.\n\nIf access is still off after that, we'll open System Settings to the right page.":
    {
      fa: "macOS این مجوز را کنترل می‌کند. ادامه دهید تا Collabute ابتدا از macOS دسترسی بخواهد.\n\nاگر پس از آن هنوز دسترسی خاموش بود، تنظیمات سیستم را در صفحه درست باز می‌کنیم.",
      ar: "يتحكم macOS في هذا الإذن. تابع وسيطلب Collabute الوصول من macOS أولًا.\n\nإذا بقي الوصول متوقفًا بعد ذلك، فسنفتح إعدادات النظام على الصفحة الصحيحة.",
    },
  "Your brief is ready": { fa: "گزارش شما آماده است", ar: "موجزك جاهز" },
  "Meeting detected": { fa: "جلسه شناسایی شد", ar: "تم اكتشاف اجتماع" },
  // Obvee billing gates (personal_v2)
  "Out of Obvee minutes": {
    fa: "دقیقه‌های Obvee تمام شد",
    ar: "نفدت دقائق Obvee",
  },
  "Obvee is on Pro": { fa: "Obvee در طرح Pro است", ar: "Obvee متاح في Pro" },
  "You're out of Obvee minutes this month. I've opened your plan.": {
    fa: "دقیقه‌های Obvee این ماه شما تمام شده است. طرح شما را باز کردم.",
    ar: "نفدت دقائق Obvee لهذا الشهر. فتحتُ لك خطتك.",
  },
  "Payment needed": { fa: "پرداخت لازم است", ar: "يلزم الدفع" },
  "Your last payment didn't go through. I've opened billing.": {
    fa: "آخرین پرداخت شما انجام نشد. صفحهٔ صورتحساب را باز کردم.",
    ar: "لم تكتمل آخر دفعة. فتحتُ لك صفحة الفوترة.",
  },
  "Obvee is on the Pro plan.": {
    fa: "Obvee در طرح Pro است.",
    ar: "Obvee متاح في خطة Pro.",
  },
  // Windows voice HUD (services/notch/windows-hud-model.ts)
  Dictating: { fa: "در حال دیکته", ar: "جارٍ الإملاء" },
  "Finishing dictation": {
    fa: "در حال پایان دیکته",
    ar: "جارٍ إنهاء الإملاء",
  },
  "Obvee is listening": { fa: "Obvee گوش می‌دهد", ar: "Obvee يستمع" },
  "Listening…": { fa: "در حال گوش دادن…", ar: "جارٍ الاستماع…" },
  Listening: { fa: "در حال گوش دادن", ar: "جارٍ الاستماع" },
  "Say what you need": {
    fa: "بگویید چه لازم دارید",
    ar: "قل ما تحتاج إليه",
  },
  end: { fa: "پایان", ar: "إنهاء" },
  "Working…": { fa: "در حال انجام…", ar: "جارٍ العمل…" },
  Jobs: { fa: "کارها", ar: "المهام" },
  "{count} running": { fa: "{count} در حال اجرا", ar: "{count} قيد التشغيل" },
  "{count} more in Collabute": {
    fa: "{count} مورد دیگر در Collabute",
    ar: "{count} أخرى في Collabute",
  },
  Watch: { fa: "تماشا", ar: "مشاهدة" },
  "Watch {title}": { fa: "تماشای {title}", ar: "مشاهدة {title}" },
  "Stop {title}": { fa: "توقف {title}", ar: "إيقاف {title}" },
  // Mac notch letter surfaces (services/notch/notch-strings.ts)
  To: { fa: "به", ar: "إلى" },
  Cc: { fa: "رونوشت", ar: "نسخة" },
  Bcc: { fa: "رونوشت مخفی", ar: "نسخة مخفية" },
});

export const MAIN_TRANSLATION_TABLES: readonly TranslationTable[] = [
  main,
  shared,
];
