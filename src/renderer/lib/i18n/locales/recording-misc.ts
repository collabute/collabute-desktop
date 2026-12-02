import { defineTranslations } from "@shared/i18n/translate";

/** Recording overlays, dictation, Sidekick, and the feedback analyzer. */
export default defineTranslations({
  // Meeting ended overlay
  "No call audio for a while": {
    fa: "مدتی است صدای تماس نمی‌آید",
    ar: "لا يوجد صوت للمكالمة منذ فترة",
  },
  "Past calendar end": {
    fa: "از زمان پایان تقویم گذشته",
    ar: "تجاوز موعد الانتهاء في التقويم",
  },
  "Computer slept": {
    fa: "رایانه به خواب رفت",
    ar: "دخل الحاسوب في وضع السكون",
  },
  "Left the call": { fa: "تماس را ترک کردید", ar: "غادرت المكالمة" },
  "Call app closed": { fa: "برنامه تماس بسته شد", ar: "أُغلق تطبيق المكالمة" },
  "Meeting ended": { fa: "جلسه تمام شد", ar: "انتهى الاجتماع" },
  "Meeting ended — stopping recording": {
    fa: "جلسه تمام شد؛ ضبط متوقف می‌شود",
    ar: "انتهى الاجتماع — جارٍ إيقاف التسجيل",
  },
  "{seconds}s": { fa: "{seconds} ثانیه", ar: "{seconds} ث" },
  "Keep recording": { fa: "ادامه ضبط", ar: "مواصلة التسجيل" },

  // Meeting detected overlay
  "Couldn't start note taking for this meeting.": {
    fa: "یادداشت‌برداری برای این جلسه شروع نشد.",
    ar: "تعذّر بدء تدوين الملاحظات لهذا الاجتماع.",
  },
  "Meeting detected": { fa: "جلسه شناسایی شد", ar: "تم اكتشاف اجتماع" },
  "Not now": { fa: "الان نه", ar: "ليس الآن" },
  "Take notes": { fa: "یادداشت‌برداری", ar: "تدوين الملاحظات" },
  "More recording options": {
    fa: "گزینه‌های بیشتر ضبط",
    ar: "خيارات تسجيل إضافية",
  },

  // Recording pill
  "We only hear you": { fa: "فقط صدای شما می‌آید", ar: "نسمعك أنت فقط" },
  "We only hear them": { fa: "فقط صدای آن‌ها می‌آید", ar: "نسمعهم هم فقط" },
  "Meeting room — no speaker labels": {
    fa: "اتاق جلسه؛ بدون برچسب گوینده",
    ar: "قاعة اجتماع — بلا تسميات للمتحدثين",
  },
  "Calendar ends in 2 min": {
    fa: "تقویم تا ۲ دقیقه دیگر تمام می‌شود",
    ar: "ينتهي موعد التقويم بعد دقيقتين",
  },
  "What you missed": { fa: "آنچه از دست دادید", ar: "ما فاتك" },
  "Listening — nothing to recap yet": {
    fa: "در حال گوش دادن؛ هنوز چیزی برای مرور نیست",
    ar: "يستمع — لا شيء لتلخيصه بعد",
  },
  "Heard {names}": { fa: "صدای {names} شنیده شد", ar: "سُمع {names}" },
  "{name} — on this call": {
    fa: "{name} در این تماس",
    ar: "{name} — في هذه المكالمة",
  },
  Logged: { fa: "ثبت شد", ar: "مسجّل" },
  Started: { fa: "شروع شد", ar: "بدأ" },
  Capture: { fa: "ثبت", ar: "التقاط" },
  "Asked of you": { fa: "از شما خواسته شد", ar: "مطلوب منك" },
  "{state}: {name}, {time}": {
    fa: "{state}: {name}، {time}",
    ar: "{state}: {name}، {time}",
  },
  "Hide pill for this recording": {
    fa: "پنهان کردن نوار برای این ضبط",
    ar: "إخفاء الشريط لهذا التسجيل",
  },
  "Working…": { fa: "در حال انجام…", ar: "جارٍ العمل…" },
  "{name} is still active at {time}. Continue this meeting or stop it and start a new one.":
    {
      fa: "{name} ساعت {time} هنوز فعال است. همین جلسه را ادامه دهید یا متوقفش کنید و جلسه جدیدی شروع کنید.",
      ar: "لا يزال {name} نشطًا في {time}. تابع هذا الاجتماع أو أوقفه وابدأ اجتماعًا جديدًا.",
    },
  "A meeting is already being recorded": {
    fa: "یک جلسه در حال ضبط است",
    ar: "يجري تسجيل اجتماع بالفعل",
  },
  "Stop & start new": { fa: "توقف و شروع دوباره", ar: "إيقاف وبدء جديد" },
  "Continue current meeting": {
    fa: "ادامه جلسه جاری",
    ar: "متابعة الاجتماع الحالي",
  },
  "Saved to memory": { fa: "در حافظه ذخیره شد", ar: "تم الحفظ في الذاكرة" },

  // Dictation overlay
  "Tap ⌘ once to finish": {
    fa: "برای پایان یک بار ⌘ را بزنید",
    ar: "انقر ⌘ مرة للإنهاء",
  },
  Listening: { fa: "در حال گوش دادن", ar: "يستمع" },
  "Finishing…": { fa: "در حال پایان…", ar: "جارٍ الإنهاء…" },
  "Start speaking": { fa: "صحبت کنید", ar: "ابدأ الكلام" },
  Finish: { fa: "پایان", ar: "إنهاء" },
  "Finish dictation": { fa: "پایان دیکته", ar: "إنهاء الإملاء" },
  Discard: { fa: "دور انداختن", ar: "تجاهل" },
  "Discard dictation": { fa: "دور انداختن دیکته", ar: "تجاهل الإملاء" },
  "That didn't come through. Try again.": {
    fa: "صدایتان نرسید. دوباره امتحان کنید.",
    ar: "لم يصل كلامك. حاول مرة أخرى.",
  },

  // Sidekick
  "Sidekick over iMessage": {
    fa: "دستیار همراه در iMessage",
    ar: "المساعد الرفيق عبر iMessage",
  },
  "Turn off your sidekick": {
    fa: "خاموش کردن دستیار همراه",
    ar: "إيقاف مساعدك الرفيق",
  },
  "It stops texting right away. You can set it up again anytime.": {
    fa: "فوراً پیام دادن را متوقف می‌کند. هر وقت خواستید دوباره راه‌اندازی‌اش کنید.",
    ar: "سيتوقف عن المراسلة فورًا. يمكنك إعداده مجددًا في أي وقت.",
  },
  "Turning off…": { fa: "در حال خاموش کردن…", ar: "جارٍ الإيقاف…" },
  "Turn off": { fa: "خاموش کردن", ar: "إيقاف" },
  "Couldn't save — try again": {
    fa: "ذخیره نشد؛ دوباره امتحان کنید",
    ar: "تعذّر الحفظ — حاول مرة أخرى",
  },
  "Couldn't turn off your sidekick — try again": {
    fa: "دستیار همراه خاموش نشد؛ دوباره امتحان کنید",
    ar: "تعذّر إيقاف مساعدك الرفيق — حاول مرة أخرى",
  },
  "Your sidekick": { fa: "دستیار همراه شما", ar: "مساعدك الرفيق" },
  "Sidekick is on paid plans": {
    fa: "دستیار همراه در طرح‌های پولی است",
    ar: "المساعد الرفيق متاح في الخطط المدفوعة",
  },
  "Upgrade your workspace to text with your meeting sidekick over iMessage.": {
    fa: "فضای کاری را ارتقا دهید تا با دستیار همراه جلسه‌ها در iMessage پیام‌رسانی کنید.",
    ar: "قم بترقية مساحة عملك لمراسلة مساعد الاجتماعات الرفيق عبر iMessage.",
  },
  "View plans": { fa: "مشاهده طرح‌ها", ar: "عرض الخطط" },
  "Couldn’t check on your sidekick": {
    fa: "وضعیت دستیار همراه بررسی نشد",
    ar: "تعذّر التحقق من مساعدك الرفيق",
  },
  "It may still be running. Try again in a moment.": {
    fa: "ممکن است هنوز فعال باشد. کمی بعد دوباره امتحان کنید.",
    ar: "قد يكون لا يزال يعمل. حاول بعد لحظات.",
  },
  "Checking on your sidekick…": {
    fa: "در حال بررسی دستیار همراه…",
    ar: "جارٍ التحقق من مساعدك الرفيق…",
  },
  "What it sends": { fa: "چه می‌فرستد", ar: "ما يرسله" },
  "Meeting prep": { fa: "آمادگی جلسه", ar: "التحضير للاجتماع" },
  "A heads-up before each meeting with the context you’ll want.": {
    fa: "یک یادآوری پیش از هر جلسه با زمینه‌ای که لازم دارید.",
    ar: "تنبيه قبل كل اجتماع مع السياق الذي ستحتاجه.",
  },
  "Follow-up nudges": { fa: "یادآوری پیگیری", ar: "تنبيهات المتابعة" },
  "A gentle poke when an action item is waiting on someone.": {
    fa: "یک تلنگر ملایم وقتی اقدامی منتظر کسی مانده.",
    ar: "تذكير لطيف عندما ينتظر إجراءٌ أحدًا.",
  },
  "Meeting recaps": { fa: "مرور جلسه‌ها", ar: "ملخصات الاجتماعات" },
  "Decisions and action items, right after the meeting wraps.": {
    fa: "تصمیم‌ها و اقدام‌ها، درست پس از پایان جلسه.",
    ar: "القرارات والإجراءات فور انتهاء الاجتماع.",
  },
  Voice: { fa: "لحن", ar: "النبرة" },
  "How it sounds": { fa: "چطور صحبت می‌کند", ar: "كيف يبدو" },
  "Sidekick voice": { fa: "لحن دستیار همراه", ar: "نبرة المساعد الرفيق" },
  "Quiet hours": { fa: "ساعات سکوت", ar: "ساعات الهدوء" },
  "Hold texts overnight": {
    fa: "نگه داشتن پیام‌ها در شب",
    ar: "تأجيل الرسائل ليلًا",
  },
  "Non-urgent texts wait until morning instead of buzzing at night.": {
    fa: "پیام‌های غیرفوری به‌جای شب تا صبح صبر می‌کنند.",
    ar: "تنتظر الرسائل غير العاجلة حتى الصباح بدلًا من التنبيه ليلًا.",
  },
  From: { fa: "از", ar: "من" },
  "Your timezone: {timezone}": {
    fa: "منطقه زمانی شما: {timezone}",
    ar: "منطقتك الزمنية: {timezone}",
  },
  "Quiet hours start": { fa: "شروع ساعات سکوت", ar: "بداية ساعات الهدوء" },
  to: { fa: "تا", ar: "إلى" },
  "Quiet hours end": { fa: "پایان ساعات سکوت", ar: "نهاية ساعات الهدوء" },
  "Meet your sidekick": {
    fa: "با دستیار همراه آشنا شوید",
    ar: "تعرّف على مساعدك الرفيق",
  },
  "It preps you before meetings, chases follow-ups, and recaps what you missed — over iMessage, so it's with you wherever your phone is.":
    {
      fa: "پیش از جلسه آماده‌تان می‌کند، پیگیری‌ها را دنبال می‌کند و آنچه از دست دادید را مرور می‌کند؛ در iMessage، پس هر جا گوشی‌تان باشد همراهتان است.",
      ar: "يجهّزك قبل الاجتماعات، ويلاحق المتابعات، ويلخّص ما فاتك — عبر iMessage، فيرافقك أينما كان هاتفك.",
    },
  "Getting your code…": { fa: "در حال گرفتن کد…", ar: "جارٍ جلب الرمز…" },
  "Set it up — takes 2 minutes": {
    fa: "راه‌اندازی کنید؛ ۲ دقیقه طول می‌کشد",
    ar: "أعدّه — يستغرق دقيقتين",
  },
  "It texts only you, from a single number. Quiet hours keep your evenings to yourself.":
    {
      fa: "فقط به شما و از یک شماره پیام می‌دهد. ساعات سکوت عصرهایتان را آزاد نگه می‌دارد.",
      ar: "يراسلك أنت فقط من رقم واحد. ساعات الهدوء تحفظ أمسياتك لك.",
    },
  "Your sidekick just texted you back.": {
    fa: "دستیار همراه همین حالا جواب داد.",
    ar: "ردّ عليك مساعدك الرفيق للتو.",
  },
  "Check Messages and say hi. From here on it has you covered before, during, and after meetings.":
    {
      fa: "پیام‌ها را ببینید و سلام کنید. از این به بعد قبل، حین و بعد از جلسه‌ها کنارتان است.",
      ar: "افتح الرسائل وقل مرحبًا. من الآن سيتولى أمرك قبل الاجتماعات وأثناءها وبعدها.",
    },
  "Your sidekick is on the job": {
    fa: "دستیار همراه سر کار است",
    ar: "مساعدك الرفيق يعمل",
  },
  "Texting you at {phone}": { fa: "پیام به {phone}", ar: "يراسلك على {phone}" },
  "Connected over iMessage": {
    fa: "از طریق iMessage وصل است",
    ar: "متصل عبر iMessage",
  },
  "Last seen {time}": { fa: "آخرین بازدید {time}", ar: "آخر ظهور {time}" },
  "Your sidekick hit a snag": {
    fa: "دستیار همراه به مشکل خورد",
    ar: "واجه مساعدك الرفيق مشكلة",
  },
  "It lost its connection to iMessage. Reconnect with a fresh code and you're back.":
    {
      fa: "اتصالش با iMessage قطع شد. با یک کد تازه دوباره وصل شوید.",
      ar: "فقد اتصاله بـ iMessage. أعد الربط برمز جديد وستعود.",
    },

  // Feedback upload
  "User Interview": { fa: "مصاحبه کاربر", ar: "مقابلة مستخدم" },
  "Survey Response": { fa: "پاسخ نظرسنجی", ar: "رد على استبيان" },
  "Support Ticket": { fa: "تیکت پشتیبانی", ar: "تذكرة دعم" },
  "Manual Entry": { fa: "ورود دستی", ar: "إدخال يدوي" },
  "Title and content are required": {
    fa: "عنوان و محتوا الزامی است",
    ar: "العنوان والمحتوى مطلوبان",
  },
  "Upload failed": { fa: "بارگذاری انجام نشد", ar: "فشل الرفع" },
  "Upload Feedback": { fa: "بارگذاری بازخورد", ar: "رفع الملاحظات" },
  "Add user interviews, surveys, or support tickets to analyze": {
    fa: "مصاحبه‌ها، نظرسنجی‌ها یا تیکت‌های پشتیبانی را برای تحلیل اضافه کنید",
    ar: "أضف مقابلات المستخدمين أو الاستبيانات أو تذاكر الدعم لتحليلها",
  },
  "Feedback Type": { fa: "نوع بازخورد", ar: "نوع الملاحظات" },
  "e.g., User interview with John from Acme Corp": {
    fa: "مثلاً: مصاحبه با جان از شرکت Acme",
    ar: "مثال: مقابلة مع جون من شركة Acme",
  },
  Content: { fa: "محتوا", ar: "المحتوى" },
  "Paste the interview transcript, survey response, or ticket content...": {
    fa: "متن مصاحبه، پاسخ نظرسنجی یا محتوای تیکت را بچسبانید...",
    ar: "الصق نص المقابلة أو رد الاستبيان أو محتوى التذكرة...",
  },
  "Attachments (optional)": {
    fa: "پیوست‌ها (اختیاری)",
    ar: "المرفقات (اختياري)",
  },
  "Drop files here...": {
    fa: "فایل‌ها را اینجا رها کنید...",
    ar: "أفلت الملفات هنا...",
  },
  "Drag & drop files, or click to select": {
    fa: "فایل‌ها را بکشید و رها کنید یا برای انتخاب کلیک کنید",
    ar: "اسحب الملفات وأفلتها، أو انقر للاختيار",
  },
  "Supports audio, PDF, Word, and text files (max 50MB)": {
    fa: "پشتیبانی از فایل‌های صوتی، PDF، Word و متنی (حداکثر ۵۰ مگابایت)",
    ar: "يدعم ملفات الصوت وPDF وWord والنصوص (بحد أقصى 50 م.ب)",
  },
  "Remove file": { fa: "حذف فایل", ar: "إزالة الملف" },
  "Feedback uploaded successfully! Processing will begin shortly.": {
    fa: "بازخورد با موفقیت بارگذاری شد! پردازش به‌زودی شروع می‌شود.",
    ar: "تم رفع الملاحظات بنجاح! ستبدأ المعالجة قريبًا.",
  },
  "Uploading...": { fa: "در حال بارگذاری...", ar: "جارٍ الرفع..." },

  // Insights dashboard
  "Loading insights...": {
    fa: "در حال بارگذاری بینش‌ها...",
    ar: "جارٍ تحميل الرؤى...",
  },
  "Authentication required": {
    fa: "احراز هویت لازم است",
    ar: "المصادقة مطلوبة",
  },
  "Failed to load insights": {
    fa: "بارگذاری بینش‌ها انجام نشد",
    ar: "فشل تحميل الرؤى",
  },
  "An error occurred while loading insights": {
    fa: "هنگام بارگذاری بینش‌ها خطایی رخ داد",
    ar: "حدث خطأ أثناء تحميل الرؤى",
  },
  "No feedback data yet": {
    fa: "هنوز داده بازخوردی نیست",
    ar: "لا توجد بيانات ملاحظات بعد",
  },
  "Upload user feedback to see insights": {
    fa: "برای دیدن بینش‌ها بازخورد کاربران را بارگذاری کنید",
    ar: "ارفع ملاحظات المستخدمين لرؤية الرؤى",
  },
  "Pain Points ({count})": {
    fa: "نقاط درد ({count})",
    ar: "نقاط الألم ({count})",
  },
  "Feature Requests ({count})": {
    fa: "درخواست‌های قابلیت ({count})",
    ar: "طلبات الميزات ({count})",
  },
  Themes: { fa: "مضمون‌ها", ar: "المحاور" },
  "Product Insights": { fa: "بینش‌های محصول", ar: "رؤى المنتج" },
  "{processed} of {total} feedback items analyzed": {
    fa: "{processed} از {total} بازخورد تحلیل شد",
    ar: "تم تحليل {processed} من {total} ملاحظات",
  },
  Summary: { fa: "خلاصه", ar: "الملخص" },
  "Total Feedback": { fa: "کل بازخوردها", ar: "إجمالي الملاحظات" },
  "Insights Found": { fa: "بینش‌های یافته‌شده", ar: "الرؤى المكتشفة" },
  Sentiment: { fa: "احساس", ar: "الانطباع" },
  "Top Pain Points": { fa: "مهم‌ترین نقاط درد", ar: "أبرز نقاط الألم" },
  "{count}x": { fa: "{count} بار", ar: "{count} مرة" },
  "Top Feature Requests": {
    fa: "مهم‌ترین درخواست‌های قابلیت",
    ar: "أبرز طلبات الميزات",
  },
  Trending: { fa: "پرطرفدار", ar: "رائج" },
  "All Pain Points": { fa: "همه نقاط درد", ar: "كل نقاط الألم" },
  "All Feature Requests": {
    fa: "همه درخواست‌های قابلیت",
    ar: "كل طلبات الميزات",
  },
  mentions: { fa: "اشاره", ar: "إشارات" },
  impact: { fa: "اثر", ar: "التأثير" },
  "Hide quotes": { fa: "پنهان کردن نقل‌قول‌ها", ar: "إخفاء الاقتباسات" },
  "Show {count} user quotes": {
    fa: "نمایش {count} نقل‌قول کاربر",
    ar: "عرض {count} اقتباسات للمستخدمين",
  },
  "{count} mentions": { fa: "{count} اشاره", ar: "{count} إشارات" },

  // Build recommendations
  Feature: { fa: "قابلیت", ar: "ميزة" },
  Improvement: { fa: "بهبود", ar: "تحسين" },
  Fix: { fa: "رفع اشکال", ar: "إصلاح" },
  "< 1 week": { fa: "کمتر از ۱ هفته", ar: "أقل من أسبوع" },
  "1-3 weeks": { fa: "۱ تا ۳ هفته", ar: "1-3 أسابيع" },
  "3-8 weeks": { fa: "۳ تا ۸ هفته", ar: "3-8 أسابيع" },
  "8+ weeks": { fa: "بیش از ۸ هفته", ar: "أكثر من 8 أسابيع" },
  Suggested: { fa: "پیشنهادی", ar: "مقترح" },
  Approved: { fa: "تأییدشده", ar: "معتمد" },
  Rejected: { fa: "ردشده", ar: "مرفوض" },
  All: { fa: "همه", ar: "الكل" },
  "Failed to generate recommendations": {
    fa: "تولید پیشنهادها انجام نشد",
    ar: "فشل إنشاء التوصيات",
  },
  "Loading recommendations...": {
    fa: "در حال بارگذاری پیشنهادها...",
    ar: "جارٍ تحميل التوصيات...",
  },
  "Failed to load recommendations": {
    fa: "بارگذاری پیشنهادها انجام نشد",
    ar: "فشل تحميل التوصيات",
  },
  "An error occurred while loading recommendations": {
    fa: "هنگام بارگذاری پیشنهادها خطایی رخ داد",
    ar: "حدث خطأ أثناء تحميل التوصيات",
  },
  "What to Build Next": {
    fa: "چه چیزی بعداً ساخته شود",
    ar: "ماذا نبني بعد ذلك",
  },
  "AI-generated recommendations based on user feedback": {
    fa: "پیشنهادهای هوش مصنوعی بر اساس بازخورد کاربران",
    ar: "توصيات من الذكاء الاصطناعي مبنية على ملاحظات المستخدمين",
  },
  "Generating...": { fa: "در حال تولید...", ar: "جارٍ الإنشاء..." },
  "Generate New": { fa: "تولید جدید", ar: "إنشاء جديد" },
  "Sort:": { fa: "مرتب‌سازی:", ar: "الترتيب:" },
  Score: { fa: "امتیاز", ar: "الدرجة" },
  "No recommendations yet": {
    fa: "هنوز پیشنهادی نیست",
    ar: "لا توجد توصيات بعد",
  },
  "Upload feedback and generate recommendations": {
    fa: "بازخورد بارگذاری کنید و پیشنهاد بسازید",
    ar: "ارفع الملاحظات وأنشئ التوصيات",
  },
  score: { fa: "امتیاز", ar: "الدرجة" },
  "Demand:": { fa: "تقاضا:", ar: "الطلب:" },
  "Impact:": { fa: "اثر:", ar: "التأثير:" },
  "Effort:": { fa: "تلاش:", ar: "الجهد:" },
  Reject: { fa: "رد کردن", ar: "رفض" },
  "Show rationale & quotes": {
    fa: "نمایش دلیل و نقل‌قول‌ها",
    ar: "عرض المبررات والاقتباسات",
  },
  Rationale: { fa: "دلیل", ar: "المبرر" },
  "Supporting Quotes": { fa: "نقل‌قول‌های پشتیبان", ar: "اقتباسات داعمة" },

  // Support, Sidekick setup, feature intro, paywall, referrals, browser review
  "Replies from the team, and anything you want to add.": {
    fa: "پاسخ‌های تیم و هر چیزی که بخواهید اضافه کنید.",
    ar: "ردود الفريق، وأي شيء تريد إضافته.",
  },
  "Tell us what happened. We send the context our team needs along with it.": {
    fa: "بگویید چه اتفاقی افتاد. زمینه‌ای که تیم ما لازم دارد همراهش ارسال می‌شود.",
    ar: "أخبرنا بما حدث. نرسل معه السياق الذي يحتاجه فريقنا.",
  },
  "My requests": { fa: "درخواست‌های من", ar: "طلباتي" },
  "New request": { fa: "درخواست جدید", ar: "طلب جديد" },
  Bug: { fa: "اشکال", ar: "خلل" },
  "Something is not working": { fa: "چیزی کار نمی‌کند", ar: "شيء لا يعمل" },
  Question: { fa: "پرسش", ar: "سؤال" },
  "Product or workflow help": {
    fa: "کمک درباره محصول یا روند کار",
    ar: "مساعدة في المنتج أو سير العمل",
  },
  Billing: { fa: "صورت‌حساب", ar: "الفوترة" },
  "Plan, invoice, or seats": {
    fa: "طرح، فاکتور یا صندلی‌ها",
    ar: "الخطة أو الفاتورة أو المقاعد",
  },
  Request: { fa: "درخواست", ar: "طلب" },
  "Suggest an improvement": { fa: "پیشنهاد بهبود", ar: "اقترح تحسينًا" },
  "We'll use {email} for follow-up if needed.": {
    fa: "در صورت نیاز برای پیگیری از {email} استفاده می‌کنیم.",
    ar: "سنستخدم {email} للمتابعة إذا لزم الأمر.",
  },
  "We'll follow up if we need more details.": {
    fa: "اگر جزئیات بیشتری لازم باشد پیگیری می‌کنیم.",
    ar: "سنتابع معك إن احتجنا إلى مزيد من التفاصيل.",
  },
  "Support request sent": {
    fa: "درخواست پشتیبانی ارسال شد",
    ar: "تم إرسال طلب الدعم",
  },
  "Reference ID: {id}.": {
    fa: "شناسه پیگیری: {id}.",
    ar: "المعرّف المرجعي: {id}.",
  },
  "View in My requests": { fa: "مشاهده در درخواست‌های من", ar: "عرض في طلباتي" },
  "What happened?": { fa: "چه اتفاقی افتاد؟", ar: "ماذا حدث؟" },
  "Tell us what you were trying to do and what went wrong.": {
    fa: "بگویید می‌خواستید چه کنید و چه مشکلی پیش آمد.",
    ar: "أخبرنا بما كنت تحاول فعله وما الخطأ الذي حدث.",
  },
  "Include diagnostics": {
    fa: "پیوست اطلاعات عیب‌یابی",
    ar: "تضمين بيانات التشخيص",
  },
  "Adds app version, current area, session ID, and replay link.": {
    fa: "نسخه برنامه، بخش فعلی، شناسه جلسه و پیوند بازپخش را اضافه می‌کند.",
    ar: "يضيف إصدار التطبيق والقسم الحالي ومعرّف الجلسة ورابط إعادة التشغيل.",
  },
  "Send to support": { fa: "ارسال به پشتیبانی", ar: "إرسال إلى الدعم" },
  "We could not load your support requests. Please try again.": {
    fa: "درخواست‌های پشتیبانی شما بارگذاری نشد. دوباره امتحان کنید.",
    ar: "تعذّر تحميل طلبات الدعم. يُرجى المحاولة مرة أخرى.",
  },
  "We could not load this support request. Please try again.": {
    fa: "این درخواست پشتیبانی بارگذاری نشد. دوباره امتحان کنید.",
    ar: "تعذّر تحميل طلب الدعم هذا. يُرجى المحاولة مرة أخرى.",
  },
  "Support request": { fa: "درخواست پشتیبانی", ar: "طلب الدعم" },
  "Loading your requests...": {
    fa: "در حال بارگذاری درخواست‌ها...",
    ar: "جارٍ تحميل طلباتك...",
  },
  "No support requests yet. Send one from the Support page.": {
    fa: "هنوز درخواست پشتیبانی‌ای نیست. از صفحه پشتیبانی یکی بفرستید.",
    ar: "لا توجد طلبات دعم بعد. أرسل طلبًا من صفحة الدعم.",
  },
  "No messages in this request yet. Add an update below.": {
    fa: "هنوز پیامی در این درخواست نیست. پایین یک به‌روزرسانی اضافه کنید.",
    ar: "لا رسائل في هذا الطلب بعد. أضف تحديثًا أدناه.",
  },
  "Collabute support": { fa: "پشتیبانی Collabute", ar: "دعم Collabute" },
  "Add an update to your request...": {
    fa: "به‌روزرسانی‌ای به درخواستتان اضافه کنید...",
    ar: "أضف تحديثًا إلى طلبك...",
  },
  "PostHog is not configured for this build, so support chat cannot start here.":
    {
      fa: "PostHog برای این نسخه پیکربندی نشده، پس گفتگوی پشتیبانی اینجا شروع نمی‌شود.",
      ar: "لم يتم إعداد PostHog لهذا الإصدار، لذا لا يمكن بدء دردشة الدعم هنا.",
    },
  "PostHog Support is not enabled for Collabute yet. Enable Support and the in-app widget in PostHog, then try again.":
    {
      fa: "پشتیبانی PostHog هنوز برای Collabute فعال نیست. Support و ابزارک درون‌برنامه‌ای را در PostHog فعال کنید و دوباره امتحان کنید.",
      ar: "دعم PostHog غير مفعّل لـ Collabute بعد. فعّل Support والأداة داخل التطبيق في PostHog، ثم حاول مرة أخرى.",
    },
  "We could not submit this request to PostHog Support. Please try again.": {
    fa: "این درخواست به پشتیبانی PostHog ارسال نشد. دوباره امتحان کنید.",
    ar: "تعذّر إرسال هذا الطلب إلى دعم PostHog. يُرجى المحاولة مرة أخرى.",
  },
  "One text and you're set": { fa: "یک پیام و تمام", ar: "رسالة واحدة وتنتهي" },
  "Your sidekick is standing by. Send it the code below and it'll text you right back.":
    {
      fa: "دستیار همراه آماده است. کد زیر را برایش بفرستید تا فوراً جوابتان را بدهد.",
      ar: "مساعدك الرفيق جاهز. أرسل إليه الرمز أدناه وسيرد عليك فورًا.",
    },
  "Couldn't open Messages. Copy the code below instead.": {
    fa: "Messages باز نشد. به‌جای آن کد زیر را کپی کنید.",
    ar: "تعذّر فتح Messages. انسخ الرمز أدناه بدلًا من ذلك.",
  },
  "Open Messages with your code": {
    fa: "باز کردن Messages با کد شما",
    ar: "افتح Messages برمزك",
  },
  "Or send it yourself": { fa: "یا خودتان بفرستید", ar: "أو أرسله بنفسك" },
  "Send it from Messages": {
    fa: "از Messages بفرستید",
    ar: "أرسله من Messages",
  },
  "Copy setup code": { fa: "کپی کد راه‌اندازی", ar: "نسخ رمز الإعداد" },
  "Copy setup phone number": {
    fa: "کپی شماره راه‌اندازی",
    ar: "نسخ رقم الإعداد",
  },
  "Waiting for your text — this updates on its own": {
    fa: "در انتظار پیام شما؛ خودکار به‌روز می‌شود",
    ar: "بانتظار رسالتك — يتحدّث تلقائيًا",
  },
  "Code expires in {time}": {
    fa: "کد تا {time} دیگر منقضی می‌شود",
    ar: "تنتهي صلاحية الرمز بعد {time}",
  },
  "That code expired": { fa: "آن کد منقضی شد", ar: "انتهت صلاحية ذلك الرمز" },
  "Pick up where you left off": {
    fa: "از همان جایی که ماندید ادامه دهید",
    ar: "تابع من حيث توقفت",
  },
  "No harm done — grab a fresh one. It only takes a second.": {
    fa: "مشکلی نیست؛ یک کد تازه بگیرید. فقط یک لحظه طول می‌کشد.",
    ar: "لا ضرر — احصل على رمز جديد. يستغرق ثانية فقط.",
  },
  "Your setup is still pending, but the code isn't on this device. Get a fresh one to finish.":
    {
      fa: "راه‌اندازی هنوز در انتظار است، اما کد روی این دستگاه نیست. برای تمام کردن یک کد تازه بگیرید.",
      ar: "لا يزال الإعداد معلّقًا، لكن الرمز ليس على هذا الجهاز. احصل على رمز جديد للإنهاء.",
    },
  "Get a new code": { fa: "دریافت کد جدید", ar: "احصل على رمز جديد" },
  "Cancelling…": { fa: "در حال لغو…", ar: "جارٍ الإلغاء…" },
  "Cancel setup": { fa: "لغو راه‌اندازی", ar: "إلغاء الإعداد" },
  "Before your 10:00": { fa: "پیش از جلسه ساعت ۱۰:۰۰", ar: "قبل اجتماع 10:00" },
  "Design review in 20. Sarah reworked the onboarding flow since last time — her Figma is in the invite if you want a quick skim.":
    {
      fa: "بازبینی طراحی ۲۰ دقیقه دیگر. سارا از دفعه قبل روند آشنایی را دوباره طراحی کرده؛ فایل Figma در دعوت‌نامه هست اگر خواستید نگاهی بیندازید.",
      ar: "مراجعة التصميم بعد 20 دقيقة. أعادت سارة تصميم مسار التهيئة منذ المرة الماضية — ملف Figma في الدعوة إن أردت نظرة سريعة.",
    },
  "When something stalls": { fa: "وقتی کاری گیر می‌کند", ar: "عندما يتعثّر شيء" },
  "The pricing copy is still waiting on Alex. Want me to nudge him, or move the deadline?":
    {
      fa: "متن قیمت‌گذاری هنوز منتظر الکس است. یادآوری کنم یا مهلت را جابه‌جا کنیم؟",
      ar: "نصوص التسعير لا تزال بانتظار أليكس. هل أذكّره، أم نؤجل الموعد؟",
    },
  "After the meeting": { fa: "پس از جلسه", ar: "بعد الاجتماع" },
  "Recap from your 2:00 — 3 decisions, 2 action items, one of them yours. Full notes are in Collabute.":
    {
      fa: "مرور جلسه ساعت ۲:۰۰: ۳ تصمیم، ۲ اقدام که یکی‌اش با شماست. یادداشت کامل در Collabute است.",
      ar: "ملخص اجتماع 2:00 — 3 قرارات، وإجراءان أحدهما لك. الملاحظات الكاملة في Collabute.",
    },
  "Introducing Routines": { fa: "معرفی روال‌ها", ar: "تقديم الروتينات" },
  "Recurring briefs from meetings, tasks, and your calendar.": {
    fa: "گزارش‌های تکرارشونده از جلسه‌ها، کارها و تقویم شما.",
    ar: "موجزات متكررة من الاجتماعات والمهام وتقويمك.",
  },
  "Key features": { fa: "قابلیت‌های اصلی", ar: "الميزات الرئيسية" },
  "Ready-made briefs": { fa: "گزارش‌های آماده", ar: "موجزات جاهزة" },
  "Pre-meeting brief, 1:1 prep, weekly digest.": {
    fa: "گزارش پیش از جلسه، آمادگی دونفره، خلاصه هفتگی.",
    ar: "موجز ما قبل الاجتماع، والتحضير للقاء الثنائي، والملخص الأسبوعي.",
  },
  "Repeats on the cadence next to the routine.": {
    fa: "با تکراری که کنار روال آمده اجرا می‌شود.",
    ar: "يتكرر وفق الإيقاع المبيّن بجانب الروتين.",
  },
  "Saved routines land in Inbox when they run.": {
    fa: "روال‌های ذخیره‌شده هنگام اجرا به صندوق ورودی می‌رسند.",
    ar: "تصل الروتينات المحفوظة إلى البريد الوارد عند تشغيلها.",
  },
  "Flow, and a new look": { fa: "Flow و ظاهری تازه", ar: "Flow ومظهر جديد" },
  "Dictation anywhere on your Mac, and every meeting followed to what it shipped.":
    {
      fa: "دیکته در هر جای مک، و پیگیری هر جلسه تا آنچه تحویل داد.",
      ar: "إملاء في أي مكان على Mac، وتتبّع كل اجتماع حتى ما أنجزه.",
    },
  Flow: { fa: "Flow", ar: "Flow" },
  "Double-tap ⌘, say it, and it’s typed where your cursor is.": {
    fa: "دو بار ⌘ را بزنید، بگویید، و همان جایی که مکان‌نماست تایپ می‌شود.",
    ar: "انقر ⌘ مرتين، وقلها، فتُكتب حيث المؤشر.",
  },
  "Messy in, clean out": {
    fa: "نامرتب بگویید، مرتب تحویل بگیرید",
    ar: "مدخل فوضوي، ناتج مرتّب",
  },
  "You ramble. It reads like you wrote it.": {
    fa: "شما پراکنده می‌گویید؛ طوری خوانده می‌شود که انگار نوشته‌اید.",
    ar: "تتحدث بعفوية، فيُقرأ كأنك كتبته.",
  },
  "The meeting trail": { fa: "مسیر جلسه", ar: "مسار الاجتماع" },
  "Follow a decision to its ticket and the merged PR.": {
    fa: "یک تصمیم را تا تیکتش و PR ادغام‌شده دنبال کنید.",
    ar: "تتبّع قرارًا حتى تذكرته وطلب السحب المدموج.",
  },
  "Night and Paper": { fa: "شب و کاغذ", ar: "الليل والورق" },
  "A new look, matching collabute.ai. Pick one in Settings.": {
    fa: "ظاهری تازه، هماهنگ با collabute.ai. یکی را در تنظیمات انتخاب کنید.",
    ar: "مظهر جديد يطابق collabute.ai. اختر واحدًا من الإعدادات.",
  },
  "Steer the agent": { fa: "هدایت دستیار", ar: "وجّه الوكيل" },
  "Stop or queue replies, take the browser and hand it back, and send work to Devin.":
    {
      fa: "پاسخ‌ها را متوقف یا در صف بگذارید، مرورگر را در دست بگیرید و برگردانید، و کار را به Devin بسپارید.",
      ar: "أوقف الردود أو ضعها في قائمة انتظار، وتولَّ المتصفح ثم أعده، وأرسل العمل إلى Devin.",
    },
  "Stop and queue": { fa: "توقف و صف", ar: "إيقاف وانتظار" },
  "Stop a reply anytime. New messages wait their turn.": {
    fa: "هر وقت خواستید پاسخ را متوقف کنید. پیام‌های تازه منتظر نوبتشان می‌مانند.",
    ar: "أوقف الرد في أي وقت. تنتظر الرسائل الجديدة دورها.",
  },
  "Take over, hand back": {
    fa: "در دست بگیرید، برگردانید",
    ar: "تولَّ ثم أعد",
  },
  "Take the browser for a step. The agent carries on.": {
    fa: "برای یک مرحله مرورگر را در دست بگیرید. دستیار ادامه می‌دهد.",
    ar: "تولَّ المتصفح لخطوة واحدة. ويتابع الوكيل بعدها.",
  },
  Devin: { fa: "Devin", ar: "Devin" },
  "Send implementations to Devin, next to Cursor and Tembo.": {
    fa: "پیاده‌سازی‌ها را به Devin بسپارید، در کنار Cursor و Tembo.",
    ar: "أرسل التنفيذ إلى Devin، إلى جانب Cursor وTembo.",
  },
  "Revoke access": { fa: "لغو دسترسی", ar: "إلغاء الوصول" },
  "Disconnect MCP apps and API keys in Settings.": {
    fa: "برنامه‌های MCP و کلیدهای API را در تنظیمات قطع کنید.",
    ar: "افصل تطبيقات MCP ومفاتيح API من الإعدادات.",
  },
  "iCloud and Calendly": { fa: "iCloud و Calendly", ar: "iCloud وCalendly" },
  "Connect iCloud and other calendars, and see Calendly bookings on your meetings.":
    {
      fa: "iCloud و تقویم‌های دیگر را وصل کنید و رزروهای Calendly را روی جلسه‌هایتان ببینید.",
      ar: "اربط iCloud والتقويمات الأخرى، واعرض حجوزات Calendly على اجتماعاتك.",
    },
  "iCloud Calendar": { fa: "تقویم iCloud", ar: "تقويم iCloud" },
  "Connect with an app-specific password, then pick calendars.": {
    fa: "با یک رمز مخصوص برنامه وصل شوید، سپس تقویم‌ها را انتخاب کنید.",
    ar: "اتصل بكلمة مرور خاصة بالتطبيق، ثم اختر التقويمات.",
  },
  "Any CalDAV calendar": { fa: "هر تقویم CalDAV", ar: "أي تقويم CalDAV" },
  "Fastmail, Yahoo, Zoho, Nextcloud, or your own server.": {
    fa: "Fastmail، Yahoo، Zoho، Nextcloud یا سرور خودتان.",
    ar: "Fastmail أو Yahoo أو Zoho أو Nextcloud أو خادمك الخاص.",
  },
  "Calendly bookings": { fa: "رزروهای Calendly", ar: "حجوزات Calendly" },
  "Invitee answers and the event type show on the meeting.": {
    fa: "پاسخ‌های مهمان و نوع رویداد روی جلسه نمایش داده می‌شوند.",
    ar: "تظهر إجابات المدعو ونوع الحدث على الاجتماع.",
  },
  "Book from chat": { fa: "رزرو از گفتگو", ar: "الحجز من المحادثة" },
  "Ask for a scheduling link, or book and cancel meetings.": {
    fa: "یک لینک زمان‌بندی بخواهید، یا جلسه رزرو و لغو کنید.",
    ar: "اطلب رابط جدولة، أو احجز الاجتماعات وألغها.",
  },
  "What’s new": { fa: "تازه‌ها", ar: "الجديد" },
  "Maybe later": { fa: "شاید بعداً", ar: "ربما لاحقًا" },
  "Got it": { fa: "فهمیدم", ar: "حسنًا" },
  "Illustration coming soon": {
    fa: "تصویر به‌زودی",
    ar: "الرسم التوضيحي قريبًا",
  },
  "You already asked today — your admins have been notified": {
    fa: "امروز قبلاً درخواست داده‌اید؛ به مدیران خبر داده شده",
    ar: "لقد طلبت اليوم بالفعل — تم إبلاغ المسؤولين",
  },
  "Your admins have been notified": {
    fa: "به مدیران خبر داده شد",
    ar: "تم إبلاغ المسؤولين",
  },
  "We couldn't send that request. Try again.": {
    fa: "آن درخواست ارسال نشد. دوباره امتحان کنید.",
    ar: "تعذّر إرسال هذا الطلب. حاول مرة أخرى.",
  },
  Annual: { fa: "سالانه", ar: "سنوي" },
  "One seat, forever": { fa: "یک صندلی، برای همیشه", ar: "مقعد واحد، للأبد" },
  "Your plan": { fa: "طرح شما", ar: "خطتك" },
  "Start {days}-day free trial": {
    fa: "شروع {days} روز آزمایش رایگان",
    ar: "بدء تجربة مجانية لمدة {days} يومًا",
  },
  "Requested ✓": { fa: "درخواست شد ✓", ar: "تم الطلب ✓" },
  "Ask your admin": { fa: "از مدیر بخواهید", ar: "اطلب من المسؤول" },
  "Most teams": { fa: "انتخاب بیشتر تیم‌ها", ar: "اختيار معظم الفرق" },
  "{count}-seat minimum": {
    fa: "حداقل {count} صندلی",
    ar: "حد أدنى {count} مقاعد",
  },
  "Encrypted in transit and at rest": {
    fa: "رمزگذاری‌شده در انتقال و ذخیره",
    ar: "مشفّر أثناء النقل والتخزين",
  },
  "No bot joins your calls": {
    fa: "هیچ رباتی به تماس‌ها نمی‌پیوندد",
    ar: "لا ينضم أي روبوت إلى مكالماتك",
  },
  "Stripe handles billing": {
    fa: "صورت‌حساب با Stripe",
    ar: "تتولى Stripe الفوترة",
  },
  "Only workspace admins can change the plan. Asking sends them a note.": {
    fa: "فقط مدیران فضای کاری می‌توانند طرح را تغییر دهند. درخواست شما برایشان یادداشتی می‌فرستد.",
    ar: "يمكن لمسؤولي مساحة العمل فقط تغيير الخطة. يرسل طلبك ملاحظة إليهم.",
  },
  "Open billing portal": {
    fa: "باز کردن درگاه صورت‌حساب",
    ar: "فتح بوابة الفوترة",
  },
  "Premium features stay locked until the workspace payment method is updated. It usually takes less than a minute in the Stripe billing portal.":
    {
      fa: "قابلیت‌های ویژه تا به‌روزرسانی روش پرداخت فضای کاری قفل می‌مانند. معمولاً در درگاه Stripe کمتر از یک دقیقه طول می‌کشد.",
      ar: "تبقى الميزات المميزة مقفلة حتى تحديث طريقة الدفع لمساحة العمل. يستغرق ذلك عادةً أقل من دقيقة في بوابة Stripe.",
    },
  "Ask your workspace admin to update the payment method.": {
    fa: "از مدیر فضای کاری بخواهید روش پرداخت را به‌روز کند.",
    ar: "اطلب من مسؤول مساحة العمل تحديث طريقة الدفع.",
  },
  "{used} of {limit} meetings this month": {
    fa: "{used} از {limit} جلسه این ماه",
    ar: "{used} من {limit} اجتماعات هذا الشهر",
  },
  "{used} of {limit} AI actions this month": {
    fa: "{used} از {limit} اقدام هوش مصنوعی این ماه",
    ar: "{used} من {limit} إجراءات ذكاء اصطناعي هذا الشهر",
  },
  "Your workspace billing is past due.": {
    fa: "صورت‌حساب فضای کاری شما معوق است.",
    ar: "فوترة مساحة عملك متأخرة.",
  },
  "Nothing is lost.": { fa: "چیزی از دست نرفته.", ar: "لم يضع شيء." },
  "Update your payment method to restore recording, AI actions, and premium connectors for everyone in your workspace.":
    {
      fa: "روش پرداخت را به‌روز کنید تا ضبط، اقدام‌های هوش مصنوعی و اتصال‌های ویژه برای همه اعضای فضای کاری برگردد.",
      ar: "حدّث طريقة الدفع لاستعادة التسجيل وإجراءات الذكاء الاصطناعي والموصلات المميزة لكل أعضاء مساحة العمل.",
    },
  "Premium connectors are a paid feature.": {
    fa: "اتصال‌های ویژه قابلیتی پولی هستند.",
    ar: "الموصلات المميزة ميزة مدفوعة.",
  },
  "Bring the meeting into the work.": {
    fa: "جلسه را به دل کار بیاورید.",
    ar: "اجلب الاجتماع إلى العمل.",
  },
  "You've reached the Free plan limit.": {
    fa: "به سقف طرح رایگان رسیده‌اید.",
    ar: "لقد بلغت حد الخطة المجانية.",
  },
  "Keep the team on the same page.": {
    fa: "تیم را هم‌صفحه نگه دارید.",
    ar: "حافظ على انسجام الفريق.",
  },
  "Your notes are safe. Upgrade to keep going, or wait until {date}.": {
    fa: "یادداشت‌هایتان امن است. برای ادامه ارتقا دهید یا تا {date} صبر کنید.",
    ar: "ملاحظاتك بأمان. قم بالترقية للمتابعة، أو انتظر حتى {date}.",
  },
  "Your notes are safe. Upgrade to keep going without limits.": {
    fa: "یادداشت‌هایتان امن است. برای ادامه بدون محدودیت ارتقا دهید.",
    ar: "ملاحظاتك بأمان. قم بالترقية للمتابعة بلا حدود.",
  },
  "{count} people on your team": {
    fa: "{count} نفر در تیم شما",
    ar: "{count} أشخاص في فريقك",
  },
  "Your team has outgrown Free.": {
    fa: "تیم شما از طرح رایگان بزرگ‌تر شده.",
    ar: "تجاوز فريقك الخطة المجانية.",
  },
  "Bring everyone along.": {
    fa: "همه را همراه کنید.",
    ar: "اصطحب الجميع معك.",
  },
  "Free covers one seat. Move to {plan} and pay per seat to work with your whole team.":
    {
      fa: "طرح رایگان یک صندلی دارد. به {plan} بروید و به‌ازای هر صندلی بپردازید تا با کل تیم کار کنید.",
      ar: "تغطي الخطة المجانية مقعدًا واحدًا. انتقل إلى {plan} وادفع لكل مقعد للعمل مع فريقك كله.",
    },
  "This needs the Business plan.": {
    fa: "این به طرح Business نیاز دارد.",
    ar: "يتطلب هذا خطة Business.",
  },
  "Built for teams that need control.": {
    fa: "ساخته‌شده برای تیم‌هایی که کنترل لازم دارند.",
    ar: "مصممة للفرق التي تحتاج إلى التحكم.",
  },
  "Your current plan has reached its member limit. Business bills per seat with a {count}-seat minimum.":
    {
      fa: "طرح فعلی شما به سقف اعضا رسیده. Business به‌ازای هر صندلی با حداقل {count} صندلی محاسبه می‌شود.",
      ar: "بلغت خطتك الحالية حد الأعضاء. تُحتسب Business لكل مقعد بحد أدنى {count} مقاعد.",
    },
  "This feature needs the {plan} plan.": {
    fa: "این قابلیت به طرح {plan} نیاز دارد.",
    ar: "تتطلب هذه الميزة خطة {plan}.",
  },
  "One step away.": { fa: "یک قدم فاصله.", ar: "خطوة واحدة فقط." },
  "Upgrade your workspace to {plan} to continue.": {
    fa: "برای ادامه، فضای کاری را به {plan} ارتقا دهید.",
    ar: "قم بترقية مساحة عملك إلى {plan} للمتابعة.",
  },
  "What's included": { fa: "چه چیزهایی دارد", ar: "ما المضمَّن" },
  "30 meetings a month": { fa: "۳۰ جلسه در ماه", ar: "30 اجتماعًا شهريًا" },
  "100 AI actions a month": {
    fa: "۱۰۰ اقدام هوش مصنوعی در ماه",
    ar: "100 إجراء ذكاء اصطناعي شهريًا",
  },
  "Unlimited dictation": {
    fa: "دیکته نامحدود",
    ar: "إملاء بلا حدود",
  },
  "Everything in Free, plus": {
    fa: "همه امکانات رایگان، به‌علاوه",
    ar: "كل ما في المجانية، بالإضافة إلى",
  },
  "Unlimited meetings, AI actions & dictation": {
    fa: "جلسه، اقدام هوش مصنوعی و دیکته نامحدود",
    ar: "اجتماعات وإجراءات ذكاء اصطناعي وإملاء بلا حدود",
  },
  "Tasks and follow-ups drafted from every meeting": {
    fa: "کارها و پیگیری‌های پیش‌نویس‌شده از هر جلسه",
    ar: "مهام ومتابعات تُصاغ من كل اجتماع",
  },
  "Everything in Pro, plus": {
    fa: "همه امکانات Pro، به‌علاوه",
    ar: "كل ما في Pro، بالإضافة إلى",
  },
  "Priority support": { fa: "پشتیبانی اولویت‌دار", ar: "دعم ذو أولوية" },
  "SSO (SAML) set up for your workspace": {
    fa: "راه‌اندازی SSO (SAML) برای فضای کاری",
    ar: "إعداد SSO (SAML) لمساحة عملك",
  },
  "Security review & DPA": {
    fa: "بازبینی امنیتی و DPA",
    ar: "مراجعة أمنية وDPA",
  },
  "Invoice billing on annual plans": {
    fa: "صورت‌حساب با فاکتور در طرح‌های سالانه",
    ar: "الفوترة بالفاتورة في الخطط السنوية",
  },
  "/seat/yr": { fa: "/صندلی/سال", ar: "/مقعد/سنة" },
  "About {price} a month per seat": {
    fa: "حدود {price} در ماه برای هر صندلی",
    ar: "نحو {price} شهريًا لكل مقعد",
  },
  "/seat/mo": { fa: "/صندلی/ماه", ar: "/مقعد/شهر" },
  "Per seat, billed monthly": {
    fa: "به‌ازای هر صندلی، ماهانه",
    ar: "لكل مقعد، فوترة شهرية",
  },
  "Save {percent}%": { fa: "٪{percent} صرفه‌جویی", ar: "وفّر {percent}٪" },
  "Signed up": { fa: "ثبت‌نام کرد", ar: "سجّل" },
  Paying: { fa: "پرداخت‌کننده", ar: "يدفع" },
  "Couldn’t copy the link. Select it and copy it yourself.": {
    fa: "پیوند کپی نشد. آن را انتخاب و خودتان کپی کنید.",
    ar: "تعذّر نسخ الرابط. حدّده وانسخه بنفسك.",
  },
  "Your link": { fa: "پیوند شما", ar: "رابطك" },
  "When someone signs up with it and dictates their first 2,000 words with Flow, you both get a month of Pro free.":
    {
      fa: "وقتی کسی با آن ثبت‌نام کند و اولین ۲٬۰۰۰ کلمه‌اش را با Flow دیکته کند، هر دو یک ماه Pro رایگان می‌گیرید.",
      ar: "عندما يسجّل شخص به ويملي أول 2,000 كلمة باستخدام Flow، يحصل كلاكما على شهر مجاني من Pro.",
    },
  "Unlocked Pro": { fa: "Pro باز شده", ar: "Pro مفتوح" },
  Referrals: { fa: "معرفی‌ها", ar: "الإحالات" },
  Earned: { fa: "کسب‌شده", ar: "المكتسب" },
  "{amount} earned in total": {
    fa: "مجموعاً {amount} کسب شده",
    ar: "{amount} مكتسبة إجمالًا",
  },
  "People you referred": {
    fa: "افرادی که معرفی کردید",
    ar: "الأشخاص الذين أحلتهم",
  },
  "No one yet": { fa: "هنوز کسی نیست", ar: "لا أحد بعد" },
  "Share your link. People who sign up with it show here.": {
    fa: "پیوندتان را به اشتراک بگذارید. افرادی که با آن ثبت‌نام کنند اینجا نمایش داده می‌شوند.",
    ar: "شارك رابطك. سيظهر هنا من يسجّلون به.",
  },
  "Update download progress": {
    fa: "پیشرفت دانلود به‌روزرسانی",
    ar: "تقدّم تنزيل التحديث",
  },
  "Starting download": { fa: "در حال شروع دانلود", ar: "جارٍ بدء التنزيل" },
  Fill: { fa: "پر کردن", ar: "ملء" },
  "Leave this field as it is": {
    fa: "این فیلد را همان‌طور بگذار",
    ar: "اترك هذا الحقل كما هو",
  },
  "Ask me": { fa: "از من بپرس", ar: "اسألني" },
  "Collabute asks you for this answer": {
    fa: "Collabute این پاسخ را از شما می‌پرسد",
    ar: "سيسألك Collabute عن هذه الإجابة",
  },
  "Review before Collabute types": {
    fa: "پیش از تایپ Collabute بازبینی کنید",
    ar: "راجع قبل أن يكتب Collabute",
  },
  "1 field": { fa: "۱ فیلد", ar: "حقل واحد" },
  "{count} fields": { fa: "{count} فیلد", ar: "{count} حقول" },
  "{count} more waiting": {
    fa: "{count} مورد دیگر در انتظار",
    ar: "{count} أخرى بالانتظار",
  },
  "You press Submit on the page.": {
    fa: "دکمه ارسال صفحه را خودتان می‌زنید.",
    ar: "أنت من يضغط «إرسال» في الصفحة.",
  },
  Decline: { fa: "رد کردن", ar: "رفض" },
  "Fill 1 field": { fa: "پر کردن ۱ فیلد", ar: "ملء حقل واحد" },
  "Fill {count} fields": { fa: "پر کردن {count} فیلد", ar: "ملء {count} حقول" },
  "Untitled field": { fa: "فیلد بدون عنوان", ar: "حقل بلا عنوان" },
  Required: { fa: "الزامی", ar: "مطلوب" },
  "Choose…": { fa: "انتخاب کنید…", ar: "اختر…" },
  "1 field you'll fill yourself": {
    fa: "۱ فیلد که خودتان پر می‌کنید",
    ar: "حقل واحد ستملؤه بنفسك",
  },
  "{count} fields you'll fill yourself": {
    fa: "{count} فیلد که خودتان پر می‌کنید",
    ar: "{count} حقول ستملؤها بنفسك",
  },
  "You'll fill this one — {reason}": {
    fa: "این یکی را خودتان پر می‌کنید: {reason}",
    ar: "ستملأ هذا بنفسك — {reason}",
  },
  // Feature intros 2027.19–2027.20
  "Live meetings, and lookups": {
    fa: "جلسه‌های زنده و جست‌وجو",
    ar: "اجتماعات مباشرة وبحث",
  },
  "Words show up as people talk, room voices get names, and meeting chat looks things up.":
    {
      fa: "کلمه‌ها هم‌زمان با صحبت افراد ظاهر می‌شوند، صداهای اتاق نام می‌گیرند و گفت‌وگوی جلسه چیزها را جست‌وجو می‌کند.",
      ar: "تظهر الكلمات أثناء حديث الناس، وتحصل الأصوات في الغرفة على أسماء، وتبحث محادثة الاجتماع عن المعلومات.",
    },
  "Look it up": { fa: "جست‌وجو کنید", ar: "ابحث عنه" },
  "Ask meeting chat for an email, a company or a person.": {
    fa: "از گفت‌وگوی جلسه یک ایمیل، شرکت یا فرد را بپرسید.",
    ar: "اطلب من محادثة الاجتماع بريدًا إلكترونيًا أو شركة أو شخصًا.",
  },
  "Live words": { fa: "کلمه‌های زنده", ar: "كلمات مباشرة" },
  "The transcript fills in while people talk.": {
    fa: "متن جلسه هم‌زمان با صحبت افراد پر می‌شود.",
    ar: "يمتلئ النص أثناء حديث الناس.",
  },
  "Names in the room": { fa: "نام‌ها در اتاق", ar: "الأسماء في الغرفة" },
  "Room voices get names as people introduce themselves.": {
    fa: "صداهای اتاق وقتی افراد خود را معرفی می‌کنند نام می‌گیرند.",
    ar: "تحصل الأصوات في الغرفة على أسماء عندما يعرّف الناس بأنفسهم.",
  },
  "Dictionary and Snippets": {
    fa: "واژه‌نامه و متن‌های آماده",
    ar: "القاموس والمقتطفات",
  },
  "Quiet lists, with a small sheet to add and edit.": {
    fa: "فهرست‌های ساده، با برگه‌ای کوچک برای افزودن و ویرایش.",
    ar: "قوائم هادئة، مع لوحة صغيرة للإضافة والتعديل.",
  },
  "Five stops around Home. Replay it any time from the account menu.": {
    fa: "پنج توقف در صفحهٔ خانه. هر وقت خواستید از منوی حساب دوباره ببینید.",
    ar: "خمس محطات في الصفحة الرئيسية. أعد تشغيلها متى شئت من قائمة الحساب.",
  },
});
