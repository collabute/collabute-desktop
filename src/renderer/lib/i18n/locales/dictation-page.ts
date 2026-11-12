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

  // Insights and leaderboard
  Insights: { fa: "آمار و بینش", ar: "الإحصاءات" },
  "Your stats": { fa: "آمار شما", ar: "إحصاءاتك" },
  Leaderboard: { fa: "جدول رده‌بندی", ar: "لوحة المتصدرين" },
  "Loading your insights…": { fa: "در حال بارگذاری آمار شما…", ar: "جارٍ تحميل إحصاءاتك…" },
  "You're offline. Showing what this Mac counted.": {
    fa: "آفلاین هستید. آماری که همین مک شمرده نشان داده می‌شود.",
    ar: "أنت غير متصل. نعرض ما أحصاه هذا الـ Mac.",
  },
  "Sign in to see your insights. Showing what this Mac counted.": {
    fa: "برای دیدن آمارتان وارد شوید. آماری که همین مک شمرده نشان داده می‌شود.",
    ar: "سجّل الدخول لترى إحصاءاتك. نعرض ما أحصاه هذا الـ Mac.",
  },
  "Insights couldn't load. Showing what this Mac counted.": {
    fa: "آمار بارگذاری نشد. آماری که همین مک شمرده نشان داده می‌شود.",
    ar: "تعذّر تحميل الإحصاءات. نعرض ما أحصاه هذا الـ Mac.",
  },
  "Your insights start with your first dictation": {
    fa: "آمار شما با اولین دیکته شروع می‌شود",
    ar: "تبدأ إحصاءاتك مع أول إملاء لك",
  },
  "Dictate into any app and your speed, streak and top apps show up here.": {
    fa: "در هر برنامه‌ای دیکته کنید تا سرعت، روزهای پیاپی و برنامه‌های پرکاربردتان اینجا نشان داده شود.",
    ar: "أملِ في أي تطبيق وستظهر هنا سرعتك وسلسلة أيامك وأكثر تطبيقاتك استخدامًا.",
  },
  "Words per minute": { fa: "کلمه در دقیقه", ar: "كلمة في الدقيقة" },
  "Faster than {percent}% of Flow users": {
    fa: "سریع‌تر از {percent}٪ کاربران Flow",
    ar: "أسرع من {percent}٪ من مستخدمي Flow",
  },
  "Dictate 200 words to see it": {
    fa: "برای دیدنش ۲۰۰ کلمه دیکته کنید",
    ar: "أملِ ٢٠٠ كلمة لتراها",
  },
  "Total words": { fa: "مجموع کلمات", ar: "إجمالي الكلمات" },
  "Fixes made": { fa: "اصلاح‌های انجام‌شده", ar: "التصحيحات المُجراة" },
  "Words per week": { fa: "کلمات در هفته", ar: "الكلمات في الأسبوع" },
  "Week of {date}: {words} words": {
    fa: "هفته {date}: {words} کلمه",
    ar: "أسبوع {date}: {words} كلمة",
  },
  Streak: { fa: "روزهای پیاپی", ar: "سلسلة الأيام" },
  "1 day": { fa: "۱ روز", ar: "يوم واحد" },
  "2 days": { fa: "۲ روز", ar: "يومان" },
  "{count} days": { fa: "{count} روز", ar: "{count} أيام" },
  "{count} days (0 or 11+)": { fa: "{count} روز", ar: "{count} يومًا" },
  "Your leaderboard setting couldn't be saved. Try again.": {
    fa: "تنظیم جدول رده‌بندی شما ذخیره نشد. دوباره امتحان کنید.",
    ar: "تعذّر حفظ إعداد لوحة المتصدرين. حاول مرة أخرى.",
  },
  "1 word": { fa: "۱ کلمه", ar: "كلمة واحدة" },
  "{count} words": { fa: "{count} کلمه", ar: "{count} كلمة" },
  "Current {current} · Longest {longest}": {
    fa: "فعلی {current} · بیشترین {longest}",
    ar: "الحالية {current} · الأطول {longest}",
  },
  "Dictate today to keep your streak going.": {
    fa: "امروز دیکته کنید تا روزهای پیاپی‌تان قطع نشود.",
    ar: "أملِ اليوم لتحافظ على سلسلة أيامك.",
  },
  "Words per day, last 26 weeks": {
    fa: "کلمات در روز، ۲۶ هفته اخیر",
    ar: "الكلمات يوميًا، آخر ٢٦ أسبوعًا",
  },
  "{date}: {words} words in {apps} apps": {
    fa: "{date}: {words} کلمه در {apps} برنامه",
    ar: "{date}: {words} كلمة في {apps} تطبيقات",
  },
  Less: { fa: "کمتر", ar: "أقل" },
  More: { fa: "بیشتر", ar: "أكثر" },
  "This week": { fa: "این هفته", ar: "هذا الأسبوع" },
  "Top apps": { fa: "برنامه‌های پرکاربرد", ar: "أكثر التطبيقات استخدامًا" },
  "What you dictate": { fa: "چه چیزی دیکته می‌کنید", ar: "ما الذي تُمليه" },
  "Nothing in the last 30 days yet.": {
    fa: "هنوز چیزی در ۳۰ روز اخیر نیست.",
    ar: "لا شيء في آخر ٣٠ يومًا بعد.",
  },
  "Personal messages": { fa: "پیام‌های شخصی", ar: "رسائل شخصية" },
  "Work messages": { fa: "پیام‌های کاری", ar: "رسائل العمل" },
  Email: { fa: "ایمیل", ar: "البريد الإلكتروني" },
  "AI prompts": { fa: "پرامپت‌های هوش مصنوعی", ar: "أوامر الذكاء الاصطناعي" },
  Documents: { fa: "سندها", ar: "المستندات" },
  Code: { fa: "کد", ar: "الكود" },
  Other: { fa: "سایر", ar: "أخرى" },
  Share: { fa: "اشتراک‌گذاری", ar: "مشاركة" },
  "Save image": { fa: "ذخیره تصویر", ar: "حفظ الصورة" },
  "Image copied": { fa: "تصویر کپی شد", ar: "نُسخت الصورة" },
  "Image saved": { fa: "تصویر ذخیره شد", ar: "حُفظت الصورة" },
  "Couldn't make the image": { fa: "تصویر ساخته نشد", ar: "تعذّر إنشاء الصورة" },
  "My week with Flow dictation": {
    fa: "هفته من با دیکته Flow",
    ar: "أسبوعي مع إملاء Flow",
  },
  "Words this week": { fa: "کلمات این هفته", ar: "كلمات هذا الأسبوع" },
  "Day streak": { fa: "روز پیاپی", ar: "أيام متتالية" },
  "Talk, and it types. collabute.ai": {
    fa: "حرف بزنید، تایپ می‌شود. collabute.ai",
    ar: "تحدّث، فيُكتب كلامك. collabute.ai",
  },
  Teammate: { fa: "هم‌تیمی", ar: "زميل في الفريق" },
  "{name} (you)": { fa: "{name} (شما)", ar: "{name} (أنت)" },
  "Leaderboard period": { fa: "بازه جدول رده‌بندی", ar: "فترة لوحة المتصدرين" },
  "Show me on my team's leaderboard": {
    fa: "من را در جدول رده‌بندی تیمم نشان بده",
    ar: "أظهرني في لوحة متصدري فريقي",
  },
  "Loading the leaderboard…": {
    fa: "در حال بارگذاری جدول رده‌بندی…",
    ar: "جارٍ تحميل لوحة المتصدرين…",
  },
  "You're offline.": { fa: "آفلاین هستید.", ar: "أنت غير متصل." },
  "The leaderboard couldn't load.": {
    fa: "جدول رده‌بندی بارگذاری نشد.",
    ar: "تعذّر تحميل لوحة المتصدرين.",
  },
  "Join or create a team to see a leaderboard": {
    fa: "برای دیدن جدول رده‌بندی به یک تیم بپیوندید یا تیم بسازید",
    ar: "انضم إلى فريق أو أنشئ فريقًا لترى لوحة المتصدرين",
  },
  "You're hidden from your team's leaderboard": {
    fa: "شما در جدول رده‌بندی تیمتان پنهان هستید",
    ar: "أنت مخفي من لوحة متصدري فريقك",
  },
  "No one on your team has dictated yet": {
    fa: "هنوز کسی در تیم شما دیکته نکرده است",
    ar: "لم يُملِ أحد في فريقك بعد",
  },
  "Turn on the switch above to see the board and appear on it.": {
    fa: "کلید بالا را روشن کنید تا جدول را ببینید و در آن نشان داده شوید.",
    ar: "فعّل المفتاح أعلاه لترى اللوحة وتظهر فيها.",
  },
  "Words dictated with Flow show up here.": {
    fa: "کلماتی که با Flow دیکته می‌شوند اینجا نشان داده می‌شوند.",
    ar: "تظهر هنا الكلمات المُملاة باستخدام Flow.",
  },
  "The week starts on Monday.": {
    fa: "هفته از دوشنبه شروع می‌شود.",
    ar: "يبدأ الأسبوع يوم الاثنين.",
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
  "Write it as": { fa: "این‌طور بنویس", ar: "اكتبها هكذا" },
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
  "Paste this instead": { fa: "به جایش این را بچسبان", ar: "الصق هذا بدلًا منه" },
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
  // Transforms
  Transforms: { fa: "بازنویسی‌ها", ar: "التحويلات" },
  "Rewrite selection": { fa: "بازنویسی متن انتخاب‌شده", ar: "إعادة صياغة التحديد" },
  "Select text in any app and press it. Pick the transform it runs on the Dictation page.":
    {
      fa: "در هر برنامه‌ای متنی را انتخاب کنید و آن را بزنید. بازنویسی‌ای که اجرا می‌شود را در صفحه دیکته انتخاب کنید.",
      ar: "حدّد نصًا في أي تطبيق واضغطه. اختر التحويل الذي يُشغّله من صفحة الإملاء.",
    },
  "Rewrite selection already uses that shortcut. Pick another one.": {
    fa: "بازنویسی متن انتخاب‌شده از این میان‌بر استفاده می‌کند. میان‌بر دیگری انتخاب کنید.",
    ar: "إعادة صياغة التحديد تستخدم هذا الاختصار بالفعل. اختر اختصارًا آخر.",
  },
  "Rewrite selection needs a key combination, like ⌥⇧R.": {
    fa: "بازنویسی متن انتخاب‌شده به ترکیب کلید نیاز دارد، مثل ⌥⇧R.",
    ar: "إعادة صياغة التحديد تحتاج إلى مجموعة مفاتيح، مثل ⌥⇧R.",
  },
  "Another app uses this shortcut, so Rewrite selection is off. Pick another one.": {
    fa: "برنامه دیگری از این میان‌بر استفاده می‌کند، پس بازنویسی متن انتخاب‌شده خاموش است. میان‌بر دیگری انتخاب کنید.",
    ar: "يستخدم تطبيق آخر هذا الاختصار، لذا إعادة صياغة التحديد متوقفة. اختر اختصارًا آخر.",
  },
  Polish: { fa: "صیقل", ar: "تحسين" },
  "Prompt engineer": { fa: "پرامپت‌نویس", ar: "صياغة الأوامر" },
  "Fixes grammar and punctuation and cuts filler, in your own voice.": {
    fa: "دستور زبان و نشانه‌گذاری را درست می‌کند و حشو را حذف می‌کند، با لحن خودتان.",
    ar: "يصحّح القواعد وعلامات الترقيم ويحذف الحشو، بأسلوبك أنت.",
  },
  "Turns a rough request into a clear prompt for an AI assistant.": {
    fa: "یک درخواست خام را به پرامپتی روشن برای دستیار هوش مصنوعی تبدیل می‌کند.",
    ar: "يحوّل طلبًا مبدئيًا إلى أمر واضح لمساعد ذكاء اصطناعي.",
  },
  "Give the transform a name and an instruction.": {
    fa: "برای بازنویسی یک نام و یک دستورالعمل وارد کنید.",
    ar: "أدخل اسمًا وتعليمات للتحويل.",
  },
  "A transform with that name already exists.": {
    fa: "بازنویسی‌ای با این نام از قبل وجود دارد.",
    ar: "يوجد تحويل بهذا الاسم بالفعل.",
  },
  Instruction: { fa: "دستورالعمل", ar: "التعليمات" },
  "Transforms could not be saved. Try again.": {
    fa: "بازنویسی‌ها ذخیره نشدند. دوباره امتحان کنید.",
    ar: "تعذّر حفظ التحويلات. حاول مرة أخرى.",
  },
  "Select text in any app and press {keys}. It's rewritten in place. Change the shortcut in Settings › Dictation.":
    {
      fa: "در هر برنامه‌ای متنی را انتخاب کنید و {keys} را بزنید. همان‌جا بازنویسی می‌شود. میان‌بر را در تنظیمات › دیکته تغییر دهید.",
      ar: "حدّد نصًا في أي تطبيق واضغط {keys}. تُعاد صياغته في مكانه. غيّر الاختصار من الإعدادات › الإملاء.",
    },
  "{keys} runs": { fa: "{keys} اجرا می‌کند", ar: "{keys} يُشغّل" },
  "Run after every dictation": {
    fa: "اجرا پس از هر دیکته",
    ar: "التشغيل بعد كل إملاء",
  },
  "Rewrites each dictation before it's pasted, before snippets. If it takes more than 4 seconds, the dictation pastes as it is.":
    {
      fa: "هر دیکته را پیش از چسباندن و پیش از متن‌های آماده بازنویسی می‌کند. اگر بیش از ۴ ثانیه طول بکشد، دیکته همان‌طور که هست چسبانده می‌شود.",
      ar: "يعيد صياغة كل إملاء قبل لصقه وقبل المقتطفات. إذا استغرق أكثر من 4 ثوانٍ، يُلصق الإملاء كما هو.",
    },
  "Built in": { fa: "داخلی", ar: "مدمج" },
  "You can keep up to {limit} custom transforms.": {
    fa: "حداکثر {limit} بازنویسی سفارشی می‌توانید نگه دارید.",
    ar: "يمكنك الاحتفاظ بما يصل إلى {limit} تحويل مخصص.",
  },
  // Saved audio and failed takes
  "Keep audio of my dictations for 14 days": {
    fa: "صدای دیکته‌هایم را ۱۴ روز نگه دار",
    ar: "احتفظ بصوت إملاءاتي لمدة 14 يومًا",
  },
  "Saved on this Mac only, up to 200 MB, so you can play your dictations back. Turning this off deletes that audio. Even when it's off, dictations that couldn't be transcribed or were cut off by a crash keep their audio until you retry or delete them. While you talk, your voice is also saved to a temporary file so a crash can't lose it. That file is deleted once the dictation is transcribed.":
    {
      fa: "فقط روی همین مک و تا ۲۰۰ مگابایت ذخیره می‌شود تا بتوانید دیکته‌هایتان را دوباره گوش دهید. خاموش کردن آن، این صداها را حذف می‌کند. حتی وقتی خاموش است، دیکته‌هایی که متنی نشدند یا با بسته شدن ناگهانی برنامه نیمه‌کاره ماندند صدایشان را نگه می‌دارند تا وقتی دوباره امتحان یا حذفشان کنید. وقتی حرف می‌زنید، صدایتان در یک فایل موقت هم ذخیره می‌شود تا بسته شدن ناگهانی برنامه آن را از بین نبرد. این فایل بعد از اینکه دیکته به متن تبدیل شد حذف می‌شود.",
      ar: "يُحفظ على هذا الـ Mac فقط، حتى 200 ميغابايت، لتتمكن من إعادة الاستماع إلى إملاءاتك. إيقاف هذا الخيار يحذف ذلك الصوت. حتى عند إيقافه، تحتفظ الإملاءات التي تعذّر تحويلها إلى نص أو التي انقطعت بسبب تعطّل التطبيق بصوتها إلى أن تعيد المحاولة أو تحذفها. أثناء حديثك، يُحفظ صوتك أيضًا في ملف مؤقت حتى لا يضيع إذا تعطّل التطبيق. يُحذف هذا الملف بعد تحويل الإملاء إلى نص.",
    },
  "Couldn't transcribe — saved to your history": {
    fa: "متنی نشد — در تاریخچه ذخیره شد",
    ar: "تعذّر التحويل إلى نص — حُفظ في السجل",
  },
  "Recovered after Collabute closed mid-dictation": {
    fa: "بعد از بسته شدن Collabute وسط دیکته بازیابی شد",
    ar: "استُعيد بعد إغلاق Collabute أثناء الإملاء",
  },
  "Couldn't transcribe this dictation": {
    fa: "این دیکته متنی نشد",
    ar: "تعذّر تحويل هذا الإملاء إلى نص",
  },
  "Transcribing…": { fa: "در حال تبدیل به متن…", ar: "جارٍ التحويل إلى نص…" },
  "Retry your {length} dictation": {
    fa: "دوباره امتحان کردن دیکتهٔ {length}",
    ar: "أعد محاولة إملائك ذي المدة {length}",
  },
  "Still couldn't transcribe. Check your connection and try again.": {
    fa: "باز هم متنی نشد. اتصال خود را بررسی کنید و دوباره امتحان کنید.",
    ar: "ما زال التحويل إلى نص متعذرًا. تحقّق من اتصالك وحاول مرة أخرى.",
  },
  Play: { fa: "پخش", ar: "تشغيل" },
  "Copied. Press ⌘V where you want it.": {
    fa: "کپی شد. هر جا خواستید ⌘V را بزنید.",
    ar: "تم النسخ. اضغط ⌘V حيث تريد.",
  },
  "Transcribed and saved to your history.": {
    fa: "به متن تبدیل و در تاریخچه ذخیره شد.",
    ar: "حُوّل إلى نص وحُفظ في السجل.",
  },

  // Your Voice
  "Your Voice": { fa: "صدای شما", ar: "صوتك" },
  "Loading Your Voice…": { fa: "در حال بارگذاری صدای شما…", ar: "جارٍ تحميل صوتك…" },
  "Dictate {count} more words to unlock a profile of how you communicate.": {
    fa: "{count} کلمه دیگر دیکته کنید تا نیم‌رخی از شیوه ارتباط شما باز شود.",
    ar: "أملِ {count} كلمة أخرى لتفتح ملفًا عن طريقة تواصلك.",
  },
  "Progress to unlock Your Voice": {
    fa: "پیشرفت تا باز شدن صدای شما",
    ar: "التقدّم نحو فتح صوتك",
  },
  "{count} of {goal} words": { fa: "{count} از {goal} کلمه", ar: "{count} من {goal} كلمة" },
  "You're offline. Your Voice loads when you're back online.": {
    fa: "آفلاین هستید. صدای شما وقتی دوباره آنلاین شوید بارگذاری می‌شود.",
    ar: "أنت غير متصل. سيُحمَّل صوتك عند عودتك إلى الاتصال.",
  },
  "Sign in to see Your Voice.": {
    fa: "برای دیدن صدای شما وارد شوید.",
    ar: "سجّل الدخول لترى صوتك.",
  },
  "Your Voice couldn't load.": {
    fa: "صدای شما بارگذاری نشد.",
    ar: "تعذّر تحميل صوتك.",
  },
  "Your Voice couldn't update. Showing the last one.": {
    fa: "صدای شما به‌روز نشد. نسخه قبلی نشان داده می‌شود.",
    ar: "تعذّر تحديث صوتك. نعرض النسخة السابقة.",
  },
  Catchphrase: { fa: "تکیه‌کلام", ar: "العبارة المميزة" },
  "Most corrected word": { fa: "پرتصحیح‌ترین کلمه", ar: "الكلمة الأكثر تصحيحًا" },
  "{from} → {to}": { fa: "{from} ← {to}", ar: "{from} ← {to}" },
  "Most productive": { fa: "پربارترین زمان", ar: "الوقت الأكثر إنتاجية" },
  "{day} mornings": { fa: "صبح‌های {day}", ar: "صباح {day}" },
  "{day} afternoons": { fa: "بعدازظهرهای {day}", ar: "ظهر {day}" },
  "{day} evenings": { fa: "عصرهای {day}", ar: "مساء {day}" },
  "{day} nights": { fa: "شب‌های {day}", ar: "ليلة {day}" },
  "Busiest around {time}": { fa: "پرکارترین ساعت حدود {time}", ar: "الأكثر نشاطًا نحو {time}" },
  Tips: { fa: "پیشنهادها", ar: "نصائح" },
  "Updates at {count} words.": {
    fa: "در {count} کلمه به‌روز می‌شود.",
    ar: "يُحدَّث عند {count} كلمة.",
  },
  "Made from this Mac's dictation history.": {
    fa: "از تاریخچه دیکته همین مک ساخته شده.",
    ar: "مأخوذ من سجل الإملاء على هذا الـ Mac.",
  },
  "My voice with Flow dictation": {
    fa: "صدای من با دیکته Flow",
    ar: "صوتي مع إملاء Flow",
  },

  // Team usage (owners and admins)
  "Team usage": { fa: "مصرف تیم", ar: "استخدام الفريق" },
  "Usage period": { fa: "بازهٔ مصرف", ar: "فترة الاستخدام" },
  "7 days": { fa: "۷ روز", ar: "7 أيام" },
  "30 days": { fa: "۳۰ روز", ar: "30 يومًا" },
  "90 days": { fa: "۹۰ روز", ar: "90 يومًا" },
  "Filter by app": { fa: "فیلتر بر اساس برنامه", ar: "التصفية حسب التطبيق" },
  "All apps": { fa: "همهٔ برنامه‌ها", ar: "كل التطبيقات" },
  "Loading team usage…": { fa: "در حال بارگذاری مصرف تیم…", ar: "جارٍ تحميل استخدام الفريق…" },
  "Sign in to see team usage.": { fa: "برای دیدن مصرف تیم وارد شوید.", ar: "سجّل الدخول لعرض استخدام الفريق." },
  "Team usage couldn't load.": { fa: "مصرف تیم بارگذاری نشد.", ar: "تعذّر تحميل استخدام الفريق." },
  "Join or create a team to see its usage": {
    fa: "برای دیدن مصرف تیم، به یک تیم بپیوندید یا تیمی بسازید",
    ar: "انضم إلى فريق أو أنشئ فريقًا لعرض استخدامه",
  },
  "No one on your team has dictated in this period": {
    fa: "در این بازه کسی در تیم شما دیکته نکرده است",
    ar: "لم يُملِ أحد في فريقك خلال هذه الفترة",
  },
  "Words your team dictates with Flow show up here.": {
    fa: "کلماتی که تیم شما با Flow دیکته می‌کند اینجا نشان داده می‌شود.",
    ar: "تظهر هنا الكلمات التي يمليها فريقك باستخدام Flow.",
  },
  Words: { fa: "کلمات", ar: "الكلمات" },
  Takes: { fa: "دیکته‌ها", ar: "الإملاءات" },
  Never: { fa: "هرگز", ar: "أبدًا" },
  "{change} vs the previous period": { fa: "{change} نسبت به بازهٔ قبل", ar: "{change} مقارنةً بالفترة السابقة" },
  Desktop: { fa: "دسکتاپ", ar: "سطح المكتب" },
  Mobile: { fa: "موبایل", ar: "الجوال" },
  "Week of {date}: {desktop} desktop words, {mobile} mobile words": {
    fa: "هفتهٔ {date}: {desktop} کلمه در دسکتاپ، {mobile} کلمه در موبایل",
    ar: "أسبوع {date}: {desktop} كلمة على سطح المكتب، {mobile} كلمة على الجوال",
  },
  "Active users": { fa: "کاربران فعال", ar: "المستخدمون النشطون" },
  Daily: { fa: "روزانه", ar: "يومي" },
  Weekly: { fa: "هفتگی", ar: "أسبوعي" },
  "No activity in this period yet.": { fa: "هنوز فعالیتی در این بازه نیست.", ar: "لا يوجد نشاط في هذه الفترة بعد." },
  "{date}: {users} active users": { fa: "{date}: {users} کاربر فعال", ar: "{date}: {users} مستخدم نشط" },
  "{count} apps in total": { fa: "در مجموع {count} برنامه", ar: "{count} تطبيق إجمالًا" },
  "Search members": { fa: "جستجوی اعضا", ar: "البحث في الأعضاء" },
  "No members match your search.": { fa: "هیچ عضوی با جستجوی شما مطابقت ندارد.", ar: "لا يوجد أعضاء يطابقون بحثك." },
  Role: { fa: "نقش", ar: "الدور" },
  "Last active": { fa: "آخرین فعالیت", ar: "آخر نشاط" },
  "Export CSV": { fa: "خروجی CSV", ar: "تصدير CSV" },
  "Columns (each row is one day)": { fa: "ستون‌ها (هر ردیف یک روز است)", ar: "الأعمدة (كل صف يمثّل يومًا واحدًا)" },
  "Exporting…": { fa: "در حال گرفتن خروجی…", ar: "جارٍ التصدير…" },
  Export: { fa: "خروجی گرفتن", ar: "تصدير" },
  "Saved {file}.": { fa: "{file} ذخیره شد.", ar: "حُفظ {file}." },
  "Saved {file}. It has only the first 100,000 rows; export a shorter range for the rest.": {
    fa: "{file} ذخیره شد. فقط ۱۰۰٬۰۰۰ ردیف اول را دارد؛ برای بقیه، بازهٔ کوتاه‌تری را خروجی بگیرید.",
    ar: "حُفظ {file}. يحتوي على أول 100,000 صف فقط؛ صدّر فترة أقصر للباقي.",
  },
  "The CSV couldn't be exported. Try again.": {
    fa: "خروجی CSV گرفته نشد. دوباره امتحان کنید.",
    ar: "تعذّر تصدير ملف CSV. حاول مرة أخرى.",
  },
  "Show in Finder": { fa: "نمایش در Finder", ar: "إظهار في Finder" },

  // Dictionary, Snippets and Transforms sheets
  "+ Add word": { fa: "+ افزودن کلمه", ar: "+ إضافة كلمة" },
  "New word": { fa: "کلمهٔ تازه", ar: "كلمة جديدة" },
  "Edit word": { fa: "ویرایش کلمه", ar: "تعديل الكلمة" },
  "collab ute": { fa: "collab ute", ar: "collab ute" },
  Collabute: { fa: "Collabute", ar: "Collabute" },
  "+ New snippet": { fa: "+ متن آمادهٔ تازه", ar: "+ مقتطف جديد" },
  "New snippet": { fa: "متن آمادهٔ تازه", ar: "مقتطف جديد" },
  "Edit snippet": { fa: "ویرایش متن آماده", ar: "تعديل المقتطف" },
  "my calendar link": { fa: "لینک تقویم من", ar: "رابط تقويمي" },
  "https://cal.com/you": { fa: "https://cal.com/you", ar: "https://cal.com/you" },
  "+ New transform": { fa: "+ بازنویسی تازه", ar: "+ تحويل جديد" },
  "New transform": { fa: "بازنویسی تازه", ar: "تحويل جديد" },
  "Edit transform": { fa: "ویرایش بازنویسی", ar: "تعديل التحويل" },
  Name: { fa: "نام", ar: "الاسم" },
  "Formal email": { fa: "ایمیل رسمی", ar: "بريد رسمي" },
  "Rewrite it as a short, friendly, formal email.": {
    fa: "آن را به یک ایمیل کوتاه، دوستانه و رسمی بازنویسی کن.",
    ar: "أعد صياغته كبريد إلكتروني قصير وودود ورسمي.",
  },
});
