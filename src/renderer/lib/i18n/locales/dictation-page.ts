import { defineTranslations } from "@shared/i18n/translate";

/** The Dictation page: history, stats and dictionary. */
export default defineTranslations({
  // Header and how to dictate
  "Dictation.": { fa: "دیکته.", ar: "الإملاء الصوتي." },
  "Talk, and it types.": {
    fa: "حرف بزنید، تایپ می‌شود.",
    ar: "تحدّث، فيُكتب كلامك.",
  },
  "Speak into whatever field your cursor is in, in any app. Collabute writes it down and pastes it.":
    {
      fa: "در هر برنامه‌ای، در همان فیلدی که مکان‌نما در آن است حرف بزنید. Collabute آن را می‌نویسد و می‌چسباند.",
      ar: "تحدّث في أي حقل يوجد فيه المؤشر، في أي تطبيق. يكتب Collabute كلامك ويلصقه.",
    },
  "Double-tap {key} and talk. Tap it once to paste.": {
    fa: "دو بار {key} را بزنید و حرف بزنید. برای چسباندن یک بار بزنید.",
    ar: "اضغط {key} مرتين وتحدّث. اضغطه مرة واحدة للّصق.",
  },
  "Press {key} and talk. Press it again to paste.": {
    fa: "{key} را بزنید و حرف بزنید. برای چسباندن دوباره بزنید.",
    ar: "اضغط {key} وتحدّث. اضغطه مرة أخرى للّصق.",
  },
  "Double-tap ⌘ to talk to Flow.": {
    fa: "برای حرف زدن با Flow دو بار ⌘ را بزنید.",
    ar: "اضغط ⌘ مرتين للتحدث إلى Flow.",
  },
  "Dictation history couldn't load": {
    fa: "تاریخچه دیکته بارگذاری نشد",
    ar: "تعذّر تحميل سجل الإملاء",
  },
  "Restart Collabute and try again.": {
    fa: "Collabute را دوباره باز کنید و دوباره امتحان کنید.",
    ar: "أعد تشغيل Collabute وحاول مرة أخرى.",
  },

  // Stats
  "Words dictated": { fa: "کلمات دیکته‌شده", ar: "الكلمات المُملاة" },
  "All time": { fa: "از ابتدا", ar: "منذ البداية" },
  "Time saved": { fa: "زمان صرفه‌جویی‌شده", ar: "الوقت الموفَّر" },
  "Under 1 min": { fa: "کمتر از ۱ دقیقه", ar: "أقل من دقيقة" },
  "Time saved compares typing at {typing} words a minute with speaking at about {speaking}.":
    {
      fa: "زمان صرفه‌جویی‌شده، تایپ با سرعت {typing} کلمه در دقیقه را با حرف زدن با سرعت حدود {speaking} کلمه مقایسه می‌کند.",
      ar: "يقارن الوقت الموفَّر بين الكتابة بسرعة {typing} كلمة في الدقيقة والتحدث بسرعة {speaking} كلمة تقريبًا.",
    },

  // History
  "Kept on this Mac, up to your last {limit} dictations.": {
    fa: "روی همین مک نگه داشته می‌شود، تا {limit} دیکته آخر.",
    ar: "محفوظ على هذا الـMac، حتى آخر {limit} عملية إملاء.",
  },
  "Search history": { fa: "جستجو در تاریخچه", ar: "ابحث في السجل" },
  "Clear history": { fa: "پاک کردن تاریخچه", ar: "مسح السجل" },
  "Clearing…": { fa: "در حال پاک کردن…", ar: "جارٍ المسح…" },
  "Show all": { fa: "نمایش کامل", ar: "عرض الكل" },
  "Everything you dictate lands here, grouped by day, so you can find it and copy it again.":
    {
      fa: "هر چه دیکته کنید، به تفکیک روز اینجا می‌آید تا بتوانید پیدایش کنید و دوباره کپی‌اش کنید.",
      ar: "كل ما تمليه يظهر هنا مرتبًا حسب اليوم، لتجده وتنسخه مجددًا.",
    },
  "No dictations match “{query}”.": {
    fa: "هیچ دیکته‌ای با «{query}» جور نیست.",
    ar: "لا يوجد إملاء يطابق «{query}».",
  },
  "History could not be cleared. Try again.": {
    fa: "تاریخچه پاک نشد. دوباره امتحان کنید.",
    ar: "تعذّر مسح السجل. حاول مرة أخرى.",
  },
  "Clear dictation history?": {
    fa: "تاریخچه دیکته پاک شود؟",
    ar: "هل تريد مسح سجل الإملاء؟",
  },
  "This deletes all {count} dictations from this Mac. Your word counts and time saved stay.":
    {
      fa: "همه {count} دیکته از این مک حذف می‌شود. شمار کلمات و زمان صرفه‌جویی‌شده باقی می‌ماند.",
      ar: "سيؤدي هذا إلى حذف كل عمليات الإملاء ({count}) من هذا الـMac. يبقى عدد الكلمات والوقت الموفَّر كما هو.",
    },

  // Dictionary
  Dictionary: { fa: "واژه‌نامه", ar: "القاموس" },
  "Names and terms dictation gets wrong. When it hears the first, it types the second. Case doesn't matter; whole words only.":
    {
      fa: "نام‌ها و اصطلاحاتی که دیکته اشتباه می‌نویسد. وقتی اولی را بشنود، دومی را تایپ می‌کند. بزرگی و کوچکی حروف مهم نیست؛ فقط کلمه کامل.",
      ar: "الأسماء والمصطلحات التي يخطئ فيها الإملاء. عندما يسمع الأولى يكتب الثانية. لا يهم حجم الأحرف، والمطابقة للكلمات الكاملة فقط.",
    },
  "When I say": { fa: "وقتی می‌گویم", ar: "عندما أقول" },
  "When I say… (collab ute)": {
    fa: "وقتی می‌گویم… (collab ute)",
    ar: "عندما أقول… (collab ute)",
  },
  "Write it as": { fa: "این‌طور بنویس", ar: "اكتبها هكذا" },
  "Write… (Collabute)": { fa: "بنویس… (Collabute)", ar: "اكتب… (Collabute)" },
  "Fill in both what you say and how to write it.": {
    fa: "هم آنچه می‌گویید و هم شکل نوشتنش را وارد کنید.",
    ar: "املأ ما تقوله وطريقة كتابته معًا.",
  },
  "That word is already in your dictionary.": {
    fa: "این کلمه از قبل در واژه‌نامه شماست.",
    ar: "هذه الكلمة موجودة في قاموسك بالفعل.",
  },
  "The dictionary could not be saved. Try again.": {
    fa: "واژه‌نامه ذخیره نشد. دوباره امتحان کنید.",
    ar: "تعذّر حفظ القاموس. حاول مرة أخرى.",
  },
  "The dictionary holds up to {limit} words.": {
    fa: "واژه‌نامه حداکثر {limit} کلمه را نگه می‌دارد.",
    ar: "يتسع القاموس لما يصل إلى {limit} كلمة.",
  },
  "No words yet. Add a name, a product, or a term you want spelled your way.": {
    fa: "هنوز کلمه‌ای نیست. نامی، محصولی یا اصطلاحی را اضافه کنید که می‌خواهید به شیوه خودتان نوشته شود.",
    ar: "لا توجد كلمات بعد. أضف اسمًا أو منتجًا أو مصطلحًا تريد أن يُكتب بطريقتك.",
  },
  "Edit {word}": { fa: "ویرایش {word}", ar: "تعديل {word}" },
  "Delete {word}": { fa: "حذف {word}", ar: "حذف {word}" },
  "Talking to Flow is off while dictation uses ⌘. Switch dictation back to ⌃ ⌃ in Settings.":
    {
      fa: "تا وقتی دیکته از ⌘ استفاده می‌کند، صحبت با Flow خاموش است. در تنظیمات، دیکته را به ⌃ ⌃ برگردانید.",
      ar: "التحدث إلى Flow متوقف ما دام الإملاء يستخدم ⌘. أعد الإملاء إلى ⌃ ⌃ من الإعدادات.",
    },
  "Dictation settings": {
    fa: "تنظیمات دیکته",
    ar: "إعدادات الإملاء",
  },
  "Loading your dictations…": {
    fa: "در حال بارگذاری دیکته‌های شما…",
    ar: "جارٍ تحميل إملاءاتك…",
  },
  // Windows voice
  "Kept on this PC, up to your last {limit} dictations.": {
    fa: "روی همین رایانه نگه داشته می‌شود، تا {limit} دیکته آخر.",
    ar: "محفوظ على هذا الحاسوب، حتى آخر {limit} عملية إملاء.",
  },
  "This deletes all {count} dictations from this PC. Your word counts and time saved stay.":
    {
      fa: "همه {count} دیکته از این رایانه پاک می‌شود. تعداد کلمه‌ها و زمان صرفه‌جویی‌شده می‌ماند.",
      ar: "سيحذف هذا كل الإملاءات ({count}) من هذا الحاسوب. يبقى عدد كلماتك والوقت الذي وفّرته.",
    },
  "Talking to Flow is off while dictation uses {keys}. Change the dictation shortcut in Settings.":
    {
      fa: "تا وقتی دیکته از {keys} استفاده می‌کند، صحبت با Flow خاموش است. میان‌بر دیکته را در تنظیمات عوض کنید.",
      ar: "التحدث إلى Flow متوقف ما دام الإملاء يستخدم {keys}. غيّر اختصار الإملاء من الإعدادات.",
    },
  "Press {keys} to talk to Flow.": {
    fa: "برای حرف زدن با Flow کلیدهای {keys} را بزنید.",
    ar: "اضغط {keys} للتحدث إلى Flow.",
  },
  "Tap {key} once to finish": {
    fa: "برای پایان، یک بار {key} را بزنید",
    ar: "انقر {key} مرة واحدة للإنهاء",
  },
  "Windows is blocking the microphone. Turn it on in Settings › Privacy & security › Microphone.":
    {
      fa: "ویندوز میکروفون را مسدود کرده است. آن را در Settings › Privacy & security › Microphone روشن کنید.",
      ar: "يحظر Windows الميكروفون. شغّله من Settings › Privacy & security › Microphone.",
    },
});
