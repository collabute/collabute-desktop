import { defineTranslations } from "@shared/i18n/translate";

/** The Dictation page: history, stats, dictionary and snippets. */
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
  "Double-tap {keys} to talk to Obvee.": {
    fa: "برای حرف زدن با Obvee دو بار {keys} را بزنید.",
    ar: "اضغط {keys} مرتين للتحدث إلى Obvee.",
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
  Learned: { fa: "آموخته", ar: "مُتعلَّمة" },
  "Learned from a fix you made after dictating": {
    fa: "از اصلاحی که بعد از دیکته انجام دادید آموخته شد",
    ar: "تم تعلّمها من تصحيح أجريته بعد الإملاء",
  },

  // Snippets
  Snippets: { fa: "متن‌های آماده", ar: "المقتطفات" },
  "Text you type often, like a link or an intro. Say the cue and the full text is pasted in its place. Case and punctuation don't matter.":
    {
      fa: "متنی که زیاد تایپ می‌کنید، مثل یک لینک یا معرفی. عبارت کوتاهش را بگویید تا کل متن به جای آن چسبانده شود. بزرگی و کوچکی حروف و علائم نگارشی مهم نیست.",
      ar: "نص تكتبه كثيرًا، مثل رابط أو تعريف بنفسك. قل العبارة المختصرة فيُلصق النص كاملًا مكانها. لا يهم حجم الأحرف ولا علامات الترقيم.",
    },
  "When I say… (my calendar link)": {
    fa: "وقتی می‌گویم… (لینک تقویم من)",
    ar: "عندما أقول… (رابط تقويمي)",
  },
  "Paste this instead": { fa: "به جایش این را بچسبان", ar: "الصق هذا بدلًا منه" },
  "Paste… (https://cal.com/you)": {
    fa: "بچسبان… (https://cal.com/you)",
    ar: "الصق… (https://cal.com/you)",
  },
  "Fill in both what you say and the text to paste.": {
    fa: "هم آنچه می‌گویید و هم متنی که باید چسبانده شود را وارد کنید.",
    ar: "املأ ما تقوله والنص الذي سيُلصق معًا.",
  },
  "That cue is already a snippet.": {
    fa: "این عبارت از قبل یک متن آماده است.",
    ar: "هذه العبارة مستخدمة بالفعل في مقتطف.",
  },
  "Snippets could not be saved. Try again.": {
    fa: "متن‌های آماده ذخیره نشدند. دوباره امتحان کنید.",
    ar: "تعذّر حفظ المقتطفات. حاول مرة أخرى.",
  },
  "You can keep up to {limit} snippets.": {
    fa: "حداکثر {limit} متن آماده می‌توانید نگه دارید.",
    ar: "يمكنك الاحتفاظ بما يصل إلى {limit} مقتطف.",
  },
  "No snippets yet. Add a link, an address, or an intro you type often.": {
    fa: "هنوز متن آماده‌ای نیست. لینک، نشانی یا معرفی‌ای را اضافه کنید که زیاد تایپ می‌کنید.",
    ar: "لا توجد مقتطفات بعد. أضف رابطًا أو عنوانًا أو تعريفًا تكتبه كثيرًا.",
  },
  "Dictation settings": {
    fa: "تنظیمات دیکته",
    ar: "إعدادات الإملاء",
  },
  "Loading your dictations…": {
    fa: "در حال بارگذاری دیکته‌های شما…",
    ar: "جارٍ تحميل إملاءاتك…",
  },
});
