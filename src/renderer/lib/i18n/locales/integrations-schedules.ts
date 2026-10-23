import { defineTranslations } from "@shared/i18n/translate";

/** Routines (schedules): list, detail, create flow, templates, and cadence text. */
export default defineTranslations({
  // Running and history
  "Reading your meetings and tasks…": {
    fa: "در حال خواندن جلسه‌ها و کارهای شما…",
    ar: "جارٍ قراءة اجتماعاتك ومهامك…",
  },
  "Sample brief": { fa: "نمونه گزارش", ar: "موجز نموذجي" },
  "Running…": { fa: "در حال اجرا…", ar: "جارٍ التشغيل…" },
  "Run on this meeting": {
    fa: "اجرا روی این جلسه",
    ar: "التشغيل على هذا الاجتماع",
  },
  "Run on this week": { fa: "اجرا روی این هفته", ar: "التشغيل على هذا الأسبوع" },
  "Run with my data": { fa: "اجرا با داده‌های من", ar: "التشغيل ببياناتي" },
  "Couldn't keep this running": {
    fa: "ادامه اجرای آن ممکن نشد",
    ar: "تعذّر إبقاؤه قيد التشغيل",
  },
  "{cadence} · Inbox": {
    fa: "{cadence} · صندوق ورودی",
    ar: "{cadence} · البريد الوارد",
  },
  "Keep running": { fa: "ادامه اجرا", ar: "مواصلة التشغيل" },
  "Couldn't delete this routine": {
    fa: "این روال حذف نشد",
    ar: "تعذّر حذف هذا الروتين",
  },
  "{name} will stop running and its history will be removed. This can’t be undone.":
    {
      fa: "{name} دیگر اجرا نمی‌شود و تاریخچه‌اش حذف می‌شود. این کار برگشت‌پذیر نیست.",
      ar: "سيتوقف {name} عن العمل وسيُحذف سجله. لا يمكن التراجع عن ذلك.",
    },
  "Delete routine?": { fa: "روال حذف شود؟", ar: "حذف الروتين؟" },
  "Delete routine": { fa: "حذف روال", ar: "حذف الروتين" },
  "Last run failed": { fa: "آخرین اجرا ناموفق بود", ar: "فشل آخر تشغيل" },
  "No brief yet": { fa: "هنوز گزارشی نیست", ar: "لا يوجد موجز بعد" },
  "Run now": { fa: "اجرای فوری", ar: "تشغيل الآن" },
  "{count}s": { fa: "{count} ثانیه", ar: "{count} ث" },
  "{count}m": { fa: "{count} دقیقه", ar: "{count} د" },
  "Loading run history…": {
    fa: "در حال بارگذاری تاریخچه اجرا…",
    ar: "جارٍ تحميل سجل التشغيل…",
  },
  "No runs yet": { fa: "هنوز اجرایی نشده", ar: "لا توجد عمليات تشغيل بعد" },
  "Runs appear here after the schedule fires or you click Run now.": {
    fa: "اجراها پس از رسیدن زمان یا زدن «اجرای فوری» اینجا نمایش داده می‌شوند.",
    ar: "تظهر عمليات التشغيل هنا بعد حلول الموعد أو عند النقر على «تشغيل الآن».",
  },
  Hide: { fa: "پنهان کردن", ar: "إخفاء" },
  Details: { fa: "جزئیات", ar: "التفاصيل" },
  "Run in progress…": { fa: "اجرا در جریان است…", ar: "التشغيل جارٍ…" },
  "No report captured for this run.": {
    fa: "برای این اجرا گزارشی ثبت نشد.",
    ar: "لم يُسجَّل تقرير لهذا التشغيل.",
  },
  "Tool steps ({count})": {
    fa: "مراحل ابزار ({count})",
    ar: "خطوات الأدوات ({count})",
  },

  // Create flow
  "Weekday mornings": { fa: "صبح روزهای کاری", ar: "صباح أيام العمل" },
  "Mondays 9:00": { fa: "دوشنبه‌ها ۹:۰۰", ar: "أيام الاثنين 9:00" },
  "Fridays 4:00": { fa: "جمعه‌ها ۴:۰۰", ar: "أيام الجمعة 4:00" },
  "Once in 3 days": { fa: "هر ۳ روز یک بار", ar: "مرة كل 3 أيام" },
  Custom: { fa: "سفارشی", ar: "مخصص" },
  "Give this routine a name.": {
    fa: "برای این روال یک نام بگذارید.",
    ar: "امنح هذا الروتين اسمًا.",
  },
  "Say what it should produce.": {
    fa: "بگویید چه چیزی باید تولید کند.",
    ar: "حدّد ما يجب أن ينتجه.",
  },
  "Couldn't save this routine": {
    fa: "این روال ذخیره نشد",
    ar: "تعذّر حفظ هذا الروتين",
  },
  "Name it, say what it should produce, then pick when it runs.": {
    fa: "نامش را بگذارید، بگویید چه تولید کند و زمان اجرا را انتخاب کنید.",
    ar: "سمّه، وحدّد ما ينتجه، ثم اختر موعد تشغيله.",
  },
  "Monday brief": { fa: "گزارش دوشنبه", ar: "موجز الاثنين" },
  "What should it produce": {
    fa: "چه چیزی تولید کند",
    ar: "ماذا ينبغي أن ينتج",
  },
  "A short brief of this week’s meetings, open tasks, and blockers.": {
    fa: "گزارشی کوتاه از جلسه‌ها، کارهای باز و موانع این هفته.",
    ar: "موجز قصير لاجتماعات هذا الأسبوع والمهام المفتوحة والعوائق.",
  },
  Day: { fa: "روز", ar: "اليوم" },
  Time: { fa: "ساعت", ar: "الوقت" },
  "I’ll review each brief": {
    fa: "هر گزارش را خودم بازبینی می‌کنم",
    ar: "سأراجع كل موجز",
  },
  "Uncheck to let it land quietly in Inbox.": {
    fa: "تیک را بردارید تا بی‌صدا به صندوق ورودی برود.",
    ar: "ألغِ التحديد ليصل بهدوء إلى البريد الوارد.",
  },
  "Save routine": { fa: "ذخیره روال", ar: "حفظ الروتين" },

  // Run states
  "Queuing a run": {
    fa: "در حال قرار دادن اجرا در صف",
    ar: "جارٍ وضع التشغيل في قائمة الانتظار",
  },
  "Hang on a second.": { fa: "یک لحظه صبر کنید.", ar: "لحظة من فضلك." },
  "Preparing your brief": {
    fa: "در حال آماده کردن گزارش",
    ar: "جارٍ تحضير الموجز",
  },
  "Usually takes a minute or two. It will appear here and in your Inbox.": {
    fa: "معمولاً یکی دو دقیقه طول می‌کشد. اینجا و در صندوق ورودی نمایش داده می‌شود.",
    ar: "يستغرق عادةً دقيقة أو اثنتين. سيظهر هنا وفي بريدك الوارد.",
  },
  "This run is taking longer than usual": {
    fa: "این اجرا بیشتر از معمول طول کشیده",
    ar: "يستغرق هذا التشغيل وقتًا أطول من المعتاد",
  },
  "This run hasn't started": {
    fa: "این اجرا شروع نشده",
    ar: "لم يبدأ هذا التشغيل",
  },
  "Started {time}. The service may be delayed. You can try again, or dismiss this run.":
    {
      fa: "شروع در {time}. ممکن است سرویس با تأخیر باشد. می‌توانید دوباره امتحان کنید یا این اجرا را کنار بگذارید.",
      ar: "بدأ {time}. قد تتأخر الخدمة. يمكنك المحاولة مرة أخرى أو تجاهل هذا التشغيل.",
    },
  "Queued {time}. The service may be delayed. You can try again, or dismiss this run.":
    {
      fa: "در صف از {time}. ممکن است سرویس با تأخیر باشد. می‌توانید دوباره امتحان کنید یا این اجرا را کنار بگذارید.",
      ar: "في قائمة الانتظار منذ {time}. قد تتأخر الخدمة. يمكنك المحاولة مرة أخرى أو تجاهل هذا التشغيل.",
    },
  "Run again": { fa: "اجرای دوباره", ar: "تشغيل مرة أخرى" },
  "Something went wrong while preparing this brief.": {
    fa: "هنگام آماده کردن این گزارش مشکلی پیش آمد.",
    ar: "حدث خطأ أثناء تحضير هذا الموجز.",
  },
  "No briefs yet": { fa: "هنوز گزارشی نیست", ar: "لا توجد موجزات بعد" },
  "Run it now for a first brief, or wait for the schedule ({timing}).": {
    fa: "برای اولین گزارش همین حالا اجرا کنید یا منتظر زمان‌بندی بمانید ({timing}).",
    ar: "شغّله الآن للحصول على أول موجز، أو انتظر الموعد ({timing}).",
  },
  "Next {time}": { fa: "بعدی {time}", ar: "التالي {time}" },
  "Last {time}": { fa: "آخرین {time}", ar: "الأخير {time}" },

  // Routines page
  "Start here": { fa: "از اینجا شروع کنید", ar: "ابدأ من هنا" },
  Discover: { fa: "کشف", ar: "استكشاف" },
  Yours: { fa: "مال شما", ar: "الخاصة بك" },
  "1 routine running": {
    fa: "۱ روال در حال اجرا",
    ar: "روتين واحد قيد التشغيل",
  },
  "{count} routines running": {
    fa: "{count} روال در حال اجرا",
    ar: "{count} روتينات قيد التشغيل",
  },
  "Pick a brief below. It runs on your schedule and lands where you want it.": {
    fa: "یک گزارش از پایین انتخاب کنید. طبق برنامه شما اجرا می‌شود و هر جا بخواهید می‌رسد.",
    ar: "اختر موجزًا أدناه. يعمل وفق جدولك ويصل حيث تريد.",
  },
  "No routines {yet}": { fa: "{yet} روالی نیست", ar: "لا توجد روتينات {yet}" },
  "yet.": { fa: "هنوز", ar: "بعد." },
  "Routines.": { fa: "روال‌ها.", ar: "الروتينات." },
  "Briefs that run themselves.": {
    fa: "گزارش‌هایی که خودشان اجرا می‌شوند.",
    ar: "موجزات تعمل من تلقاء نفسها.",
  },
  "Loading your routines": {
    fa: "در حال بارگذاری روال‌ها",
    ar: "جارٍ تحميل الروتينات",
  },
  "Couldn't load your routines.": {
    fa: "روال‌هایتان بارگذاری نشد.",
    ar: "تعذّر تحميل الروتينات.",
  },
  "No routines match this search.": {
    fa: "هیچ روالی با این جستجو جور نیست.",
    ar: "لا توجد روتينات تطابق هذا البحث.",
  },
  "Try another word.": { fa: "کلمه دیگری امتحان کنید.", ar: "جرّب كلمة أخرى." },
  "Pick one from Discover and your first brief arrives on its own.": {
    fa: "یکی از بخش کشف انتخاب کنید تا اولین گزارش خودش برسد.",
    ar: "اختر واحدًا من «استكشاف» وسيصلك أول موجز تلقائيًا.",
  },
  "Explore routines": { fa: "کاوش روال‌ها", ar: "استكشاف الروتينات" },
  "Your routines": { fa: "روال‌های شما", ar: "روتيناتك" },
  "Describe a routine, e.g. every Monday brief me on open work…": {
    fa: "یک روال توصیف کنید، مثلاً هر دوشنبه کارهای باز را برایم خلاصه کن…",
    ar: "صف روتينًا، مثلًا: كل اثنين لخّص لي العمل المفتوح…",
  },

  // Template groups
  "From meetings": { fa: "از جلسه‌ها", ar: "من الاجتماعات" },
  "Weekly rhythm": { fa: "ریتم هفتگی", ar: "الإيقاع الأسبوعي" },
  "This meeting": { fa: "این جلسه", ar: "هذا الاجتماع" },
  "This week": { fa: "این هفته", ar: "هذا الأسبوع" },
  "Before a meeting": { fa: "پیش از جلسه", ar: "قبل الاجتماع" },
  "After a meeting": { fa: "پس از جلسه", ar: "بعد الاجتماع" },
  "The week": { fa: "هفته", ar: "الأسبوع" },

  // Templates
  "Pre-meeting brief": { fa: "گزارش پیش از جلسه", ar: "موجز ما قبل الاجتماع" },
  "Morning of: last notes, attendees, and open tasks with those people.": {
    fa: "صبح همان روز: آخرین یادداشت‌ها، شرکت‌کنندگان و کارهای باز با آن افراد.",
    ar: "صباح اليوم نفسه: آخر الملاحظات والحضور والمهام المفتوحة مع هؤلاء الأشخاص.",
  },
  "Walk in knowing what was left open": {
    fa: "با دانستن کارهای ناتمام وارد شوید",
    ar: "ادخل وأنت تعرف ما بقي مفتوحًا",
  },
  "Today · Design sync 10:00": {
    fa: "امروز · هماهنگی طراحی ۱۰:۰۰",
    ar: "اليوم · مزامنة التصميم 10:00",
  },
  "Last time: ship the empty state, defer billing.": {
    fa: "دفعه قبل: حالت خالی منتشر شود، صورت‌حساب عقب بیفتد.",
    ar: "المرة الماضية: إطلاق الحالة الفارغة، وتأجيل الفوترة.",
  },
  "Open with Maya: onboarding copy.": {
    fa: "باز با مایا: متن آشنایی.",
    ar: "مفتوح مع مايا: نصوص التهيئة.",
  },
  "Ask: is the Friday demo still on?": {
    fa: "بپرسید: نمایش جمعه هنوز برقرار است؟",
    ar: "اسأل: هل عرض الجمعة لا يزال قائمًا؟",
  },
  "1:1 prep": { fa: "آمادگی جلسه دونفره", ar: "التحضير للقاء الثنائي" },
  "Prep for upcoming 1:1s from the last conversation and open work.": {
    fa: "آمادگی برای جلسه‌های دونفره پیش‌رو بر اساس آخرین گفتگو و کارهای باز.",
    ar: "التحضير للقاءات الثنائية القادمة من آخر محادثة والعمل المفتوح.",
  },
  "Walk into 1:1s with last time and open work": {
    fa: "با یادآوری دفعه قبل و کارهای باز وارد جلسه دونفره شوید",
    ar: "ادخل اللقاءات الثنائية بما دار سابقًا والعمل المفتوح",
  },
  "1:1 with Alex · 2:00": {
    fa: "دونفره با الکس · ۲:۰۰",
    ar: "لقاء ثنائي مع أليكس · 2:00",
  },
  "Last week: career chat, stalled hiring doc.": {
    fa: "هفته قبل: گفتگوی شغلی، سند استخدام متوقف.",
    ar: "الأسبوع الماضي: حديث عن المسار المهني، ومستند التوظيف متوقف.",
  },
  "Follow up: intro to Priya.": {
    fa: "پیگیری: معرفی به پریا.",
    ar: "متابعة: تعريف بـ بريا.",
  },
  "Suggested: 20 min hiring, 10 min growth.": {
    fa: "پیشنهاد: ۲۰ دقیقه استخدام، ۱۰ دقیقه رشد.",
    ar: "مقترح: 20 دقيقة للتوظيف، و10 دقائق للتطور.",
  },
  "Weekly meeting digest": {
    fa: "خلاصه هفتگی جلسه‌ها",
    ar: "ملخص الاجتماعات الأسبوعي",
  },
  "Friday: decisions, open questions, and stale commitments from the week.": {
    fa: "جمعه: تصمیم‌ها، پرسش‌های باز و تعهدهای عقب‌افتاده این هفته.",
    ar: "الجمعة: قرارات الأسبوع والأسئلة المفتوحة والالتزامات المتأخرة.",
  },
  "Friday: decisions, open questions, stale commitments": {
    fa: "جمعه: تصمیم‌ها، پرسش‌های باز، تعهدهای عقب‌افتاده",
    ar: "الجمعة: القرارات والأسئلة المفتوحة والالتزامات المتأخرة",
  },
  "Decided: pause the Q3 launch copy.": {
    fa: "تصمیم: متن عرضه فصل سوم متوقف شود.",
    ar: "تقرّر: إيقاف نصوص إطلاق الربع الثالث مؤقتًا.",
  },
  "Still open: pricing owner.": {
    fa: "هنوز باز: مسئول قیمت‌گذاری.",
    ar: "لا يزال مفتوحًا: مسؤول التسعير.",
  },
  "Stale: Sam still owes the customer list from Tuesday.": {
    fa: "عقب‌افتاده: سم هنوز فهرست مشتریان سه‌شنبه را نداده.",
    ar: "متأخر: لا يزال سام مدينًا بقائمة العملاء منذ الثلاثاء.",
  },
  "Follow-up reminder": { fa: "یادآور پیگیری", ar: "تذكير بالمتابعة" },
  "A one-shot nudge to follow up on something from a meeting or chat.": {
    fa: "یک یادآوری یک‌باره برای پیگیری موضوعی از جلسه یا گفتگو.",
    ar: "تنبيه لمرة واحدة لمتابعة أمر من اجتماع أو محادثة.",
  },
  "Draft the follow-up before you forget": {
    fa: "پیش از فراموشی، پیگیری را بنویسید",
    ar: "صُغ المتابعة قبل أن تنسى",
  },
  "Follow up with Priya on pricing.": {
    fa: "درباره قیمت‌گذاری با پریا پیگیری کنید.",
    ar: "تابع مع بريا بشأن التسعير.",
  },
  "From Tuesday’s call: she was checking legal.": {
    fa: "از تماس سه‌شنبه: داشت با بخش حقوقی بررسی می‌کرد.",
    ar: "من مكالمة الثلاثاء: كانت تراجع الشؤون القانونية.",
  },
  "Draft: short note asking if there’s an update.": {
    fa: "پیش‌نویس: یادداشتی کوتاه که بپرسد خبری هست یا نه.",
    ar: "مسودة: رسالة قصيرة تسأل إن كان هناك جديد.",
  },
  "Monday team brief": {
    fa: "گزارش تیمی دوشنبه",
    ar: "موجز الفريق يوم الاثنين",
  },
  "Open tasks, blockers, and this week’s meetings.": {
    fa: "کارهای باز، موانع و جلسه‌های این هفته.",
    ar: "المهام المفتوحة والعوائق واجتماعات هذا الأسبوع.",
  },
  "Start the week knowing what’s at risk": {
    fa: "هفته را با دانستن ریسک‌ها شروع کنید",
    ar: "ابدأ الأسبوع وأنت تعرف ما هو معرّض للخطر",
  },
  "Meetings: Design sync Mon, customer call Wed.": {
    fa: "جلسه‌ها: هماهنگی طراحی دوشنبه، تماس مشتری چهارشنبه.",
    ar: "الاجتماعات: مزامنة التصميم الاثنين، ومكالمة عميل الأربعاء.",
  },
  "Open: onboarding empty state, billing copy.": {
    fa: "باز: حالت خالی آشنایی، متن صورت‌حساب.",
    ar: "مفتوح: الحالة الفارغة للتهيئة، ونصوص الفوترة.",
  },
  "Blocked: waiting on legal for pricing.": {
    fa: "متوقف: منتظر بخش حقوقی برای قیمت‌گذاری.",
    ar: "معلّق: بانتظار الشؤون القانونية بشأن التسعير.",
  },
  "Friday wrap": { fa: "جمع‌بندی جمعه", ar: "ختام الجمعة" },
  "What moved this week, what’s stuck, and what next week needs.": {
    fa: "چه پیش رفت، چه گیر کرد و هفته بعد چه لازم دارد.",
    ar: "ما الذي تقدّم هذا الأسبوع، وما المتعثر، وما يحتاجه الأسبوع القادم.",
  },
  "Close the week: what moved, what’s stuck": {
    fa: "بستن هفته: چه پیش رفت، چه گیر کرد",
    ar: "اختم الأسبوع: ما تقدّم وما تعثّر",
  },
  "Moved: empty state shipped.": {
    fa: "پیش رفت: حالت خالی منتشر شد.",
    ar: "تقدّم: تم إطلاق الحالة الفارغة.",
  },
  "Stuck: billing copy, still no owner.": {
    fa: "گیر کرده: متن صورت‌حساب، هنوز بی‌مسئول.",
    ar: "متعثر: نصوص الفوترة، ولا يزال بلا مسؤول.",
  },
  "Next week: customer call Wednesday — prep Tuesday.": {
    fa: "هفته بعد: تماس مشتری چهارشنبه؛ آمادگی سه‌شنبه.",
    ar: "الأسبوع القادم: مكالمة عميل الأربعاء، والتحضير الثلاثاء.",
  },
  "Stale commitments": { fa: "تعهدهای عقب‌افتاده", ar: "التزامات متأخرة" },
  "Meeting promises that still aren’t done.": {
    fa: "قول‌های جلسه که هنوز انجام نشده‌اند.",
    ar: "وعود الاجتماعات التي لم تُنفَّذ بعد.",
  },
  "Meeting promises that still aren’t done": {
    fa: "قول‌های جلسه که هنوز انجام نشده‌اند",
    ar: "وعود الاجتماعات التي لم تُنفَّذ بعد",
  },
  "From last Tuesday: Sam — send customer list.": {
    fa: "از سه‌شنبه گذشته: سم، فرستادن فهرست مشتریان.",
    ar: "من الثلاثاء الماضي: سام — إرسال قائمة العملاء.",
  },
  "From 1:1: you — share the hiring doc.": {
    fa: "از جلسه دونفره: شما، اشتراک سند استخدام.",
    ar: "من اللقاء الثنائي: أنت — مشاركة مستند التوظيف.",
  },
  "Both older than 5 days.": {
    fa: "هر دو بیش از ۵ روز گذشته‌اند.",
    ar: "كلاهما أقدم من 5 أيام.",
  },
  "Tomorrow’s rundown": { fa: "مرور فردا", ar: "ملخص الغد" },
  "Evening: tomorrow’s meetings and due tasks.": {
    fa: "عصر: جلسه‌ها و کارهای سررسید فردا.",
    ar: "المساء: اجتماعات الغد والمهام المستحقة.",
  },
  "Tonight: tomorrow’s meetings and due work": {
    fa: "امشب: جلسه‌ها و کارهای سررسید فردا",
    ar: "الليلة: اجتماعات الغد والعمل المستحق",
  },
  "10:00 Design sync — last notes attached.": {
    fa: "۱۰:۰۰ هماهنگی طراحی؛ آخرین یادداشت‌ها پیوست است.",
    ar: "10:00 مزامنة التصميم — آخر الملاحظات مرفقة.",
  },
  "Due: hiring doc comment.": {
    fa: "سررسید: نظر روی سند استخدام.",
    ar: "مستحق: تعليق على مستند التوظيف.",
  },
  "Prep: 15 min before the 10:00.": {
    fa: "آمادگی: ۱۵ دقیقه پیش از ۱۰:۰۰.",
    ar: "التحضير: 15 دقيقة قبل 10:00.",
  },
  "Waiting on": { fa: "در انتظار دیگران", ar: "بانتظار الآخرين" },
  "Twice a week: things you asked others for.": {
    fa: "هفته‌ای دو بار: چیزهایی که از دیگران خواسته‌اید.",
    ar: "مرتين أسبوعيًا: ما طلبته من الآخرين.",
  },
  "What you asked others for, and since when": {
    fa: "آنچه از دیگران خواسته‌اید و از چه زمانی",
    ar: "ما طلبته من الآخرين ومنذ متى",
  },
  "Priya — pricing from legal (Tue).": {
    fa: "پریا: قیمت‌گذاری از بخش حقوقی (سه‌شنبه).",
    ar: "بريا — التسعير من الشؤون القانونية (الثلاثاء).",
  },
  "Alex — hiring doc (last 1:1).": {
    fa: "الکس: سند استخدام (آخرین جلسه دونفره).",
    ar: "أليكس — مستند التوظيف (آخر لقاء ثنائي).",
  },
  "Nothing from me blocking them.": {
    fa: "چیزی از طرف من مانع آن‌ها نیست.",
    ar: "لا شيء من جهتي يعيقهم.",
  },

  // Cadence and timing
  "Daily · {time}": { fa: "روزانه · {time}", ar: "يوميًا · {time}" },
  "Weekly · {time}": { fa: "هفتگی · {time}", ar: "أسبوعيًا · {time}" },
  "Every {days} · {time}": {
    fa: "هر {days} · {time}",
    ar: "كل {days} · {time}",
  },
  "Cron · {expression}": {
    fa: "Cron · {expression}",
    ar: "Cron · {expression}",
  },
  "Once · {date}": { fa: "یک بار · {date}", ar: "مرة واحدة · {date}" },
  now: { fa: "اکنون", ar: "الآن" },
  "in {count}m": { fa: "{count} دقیقه دیگر", ar: "بعد {count} د" },
  "in {count}h": { fa: "{count} ساعت دیگر", ar: "بعد {count} س" },
  "in {count}d": { fa: "{count} روز دیگر", ar: "بعد {count} ي" },
  Chat: { fa: "گفتگو", ar: "المحادثة" },
  Manual: { fa: "دستی", ar: "يدوي" },
  "Unknown cadence": { fa: "تکرار نامشخص", ar: "تكرار غير معروف" },
  "Custom recurrence": { fa: "تکرار سفارشی", ar: "تكرار مخصص" },
  "Every day at {time}": { fa: "هر روز ساعت {time}", ar: "كل يوم في {time}" },
  "Every weekday at {time}": {
    fa: "هر روز کاری ساعت {time}",
    ar: "كل يوم عمل في {time}",
  },
  "Every {days} at {time}": {
    fa: "هر {days} ساعت {time}",
    ar: "كل {days} في {time}",
  },
  "On the 1st of each month at {time}": {
    fa: "اول هر ماه ساعت {time}",
    ar: "في اليوم الأول من كل شهر في {time}",
  },
  "On day {day} of each month at {time}": {
    fa: "روز {day} هر ماه ساعت {time}",
    ar: "في اليوم {day} من كل شهر في {time}",
  },
  "Not started": { fa: "شروع نشده", ar: "لم يبدأ" },
  Queued: { fa: "در صف", ar: "في قائمة الانتظار" },
  "Taking longer than usual": {
    fa: "بیشتر از معمول طول کشیده",
    ar: "يستغرق وقتًا أطول من المعتاد",
  },
  Running: { fa: "در حال اجرا", ar: "قيد التشغيل" },
  "Partially completed": { fa: "بخشی انجام شد", ar: "اكتمل جزئيًا" },
  "Ran {date}": { fa: "اجراشده {date}", ar: "شُغّل {date}" },
  "Runs once · {date}": {
    fa: "یک بار اجرا می‌شود · {date}",
    ar: "يعمل مرة واحدة · {date}",
  },
  "{cadence} · Next {date}": {
    fa: "{cadence} · بعدی {date}",
    ar: "{cadence} · التالي {date}",
  },
  "No upcoming run": { fa: "اجرای پیش‌رویی نیست", ar: "لا يوجد تشغيل قادم" },
  "Due soon": { fa: "به‌زودی", ar: "قريبًا" },
  "Next run in {count}d": {
    fa: "اجرای بعدی {count} روز دیگر",
    ar: "التشغيل التالي بعد {count} ي",
  },
  "Next run in {count}h": {
    fa: "اجرای بعدی {count} ساعت دیگر",
    ar: "التشغيل التالي بعد {count} س",
  },
  "Next run {date}": { fa: "اجرای بعدی {date}", ar: "التشغيل التالي {date}" },
  "{name} is paused": { fa: "{name} متوقف است", ar: "{name} متوقف مؤقتًا" },
  "{name} is done": { fa: "{name} تمام شده", ar: "{name} انتهى" },
  "{name} has no upcoming run": {
    fa: "{name} اجرای پیش‌رویی ندارد",
    ar: "لا يوجد تشغيل قادم لـ {name}",
  },
  "{name} runs soon": {
    fa: "{name} به‌زودی اجرا می‌شود",
    ar: "يعمل {name} قريبًا",
  },
  "{name} runs in {count}d": {
    fa: "{name} تا {count} روز دیگر اجرا می‌شود",
    ar: "يعمل {name} بعد {count} ي",
  },
  "{name} runs in {count}h": {
    fa: "{name} تا {count} ساعت دیگر اجرا می‌شود",
    ar: "يعمل {name} بعد {count} س",
  },
  "{name} runs {date}": {
    fa: "{name} در {date} اجرا می‌شود",
    ar: "يعمل {name} في {date}",
  },
  "I'll ask first": { fa: "اول می‌پرسم", ar: "سأسأل أولًا" },
  "I'll draft, you approve": {
    fa: "من پیش‌نویس می‌کنم، شما تأیید کنید",
    ar: "سأصوغ المسودة، وأنت توافق",
  },
  "Runs automatically": { fa: "خودکار اجرا می‌شود", ar: "يعمل تلقائيًا" },
  "From meeting": { fa: "از جلسه", ar: "من اجتماع" },
  "From chat": { fa: "از گفتگو", ar: "من محادثة" },

  // Integrations
  "Your tools": { fa: "ابزارهای شما", ar: "أدواتك" },
  "Sync now": { fa: "همگام‌سازی", ar: "مزامنة الآن" },
  "Full resync": { fa: "همگام‌سازی کامل", ar: "إعادة مزامنة كاملة" },
  "Setup required": { fa: "نیاز به راه‌اندازی", ar: "يلزم الإعداد" },
  "Reconnect to restore access": {
    fa: "برای بازگرداندن دسترسی دوباره وصل کنید",
    ar: "أعد الربط لاستعادة الوصول",
  },
  "{name} settings": { fa: "تنظیمات {name}", ar: "إعدادات {name}" },
  Setup: { fa: "راه‌اندازی", ar: "الإعداد" },
  "Loading teams...": {
    fa: "در حال بارگذاری تیم‌ها...",
    ar: "جارٍ تحميل الفرق...",
  },
  "({count} keywords)": {
    fa: "({count} کلیدواژه)",
    ar: "({count} كلمات مفتاحية)",
  },
  "Remove channel": { fa: "حذف کانال", ar: "إزالة القناة" },
  "Select a team": { fa: "یک تیم انتخاب کنید", ar: "اختر فريقًا" },
  "No teams found. Make sure the Collabute app is installed in at least one team.":
    {
      fa: "تیمی پیدا نشد. مطمئن شوید برنامه Collabute دست‌کم در یک تیم نصب است.",
      ar: "لم يتم العثور على فرق. تأكد من تثبيت تطبيق Collabute في فريق واحد على الأقل.",
    },
  "Select channels to monitor": {
    fa: "کانال‌هایی برای پایش انتخاب کنید",
    ar: "اختر القنوات لمراقبتها",
  },
  "Loading channels...": {
    fa: "در حال بارگذاری کانال‌ها...",
    ar: "جارٍ تحميل القنوات...",
  },
  "Install app in team first": {
    fa: "ابتدا برنامه را در تیم نصب کنید",
    ar: "ثبّت التطبيق في الفريق أولًا",
  },
  "All available channels are monitored": {
    fa: "همه کانال‌های موجود پایش می‌شوند",
    ar: "تتم مراقبة كل القنوات المتاحة",
  },
  "Add 1 channel": { fa: "افزودن ۱ کانال", ar: "إضافة قناة واحدة" },
  "Add {count} channels": {
    fa: "افزودن {count} کانال",
    ar: "إضافة {count} قنوات",
  },
  "Add channels": { fa: "افزودن کانال", ar: "إضافة قنوات" },
  "The Collabute app must be installed in a team before its channels can be monitored.":
    {
      fa: "پیش از پایش کانال‌های یک تیم، برنامه Collabute باید در آن نصب باشد.",
      ar: "يجب تثبيت تطبيق Collabute في الفريق قبل مراقبة قنواته.",
    },
  "Monitored channels": { fa: "کانال‌های تحت پایش", ar: "القنوات المراقَبة" },
  "Invite bot first": { fa: "ابتدا ربات را دعوت کنید", ar: "ادعُ الروبوت أولًا" },
  "The bot must be a member of a channel before it can be monitored.": {
    fa: "ربات باید عضو کانال باشد تا بتوان آن را پایش کرد.",
    ar: "يجب أن يكون الروبوت عضوًا في القناة قبل مراقبتها.",
  },
  "API key": { fa: "کلید API", ar: "مفتاح API" },
  "CSV export": { fa: "خروجی CSV", ar: "تصدير CSV" },
  "Importing from Granola": {
    fa: "در حال وارد کردن از Granola",
    ar: "جارٍ الاستيراد من Granola",
  },
  "Import from Granola": {
    fa: "وارد کردن از Granola",
    ar: "الاستيراد من Granola",
  },
  "Bring your Granola summaries and notes into the company brain so the AI can use them.":
    {
      fa: "خلاصه‌ها و یادداشت‌های Granola را به حافظه شرکت بیاورید تا هوش مصنوعی از آن‌ها استفاده کند.",
      ar: "انقل ملخصات Granola وملاحظاتك إلى ذاكرة الشركة ليستخدمها الذكاء الاصطناعي.",
    },
  "Paste your Granola API key to connect.": {
    fa: "برای اتصال، کلید API مربوط به Granola را بچسبانید.",
    ar: "الصق مفتاح API الخاص بـ Granola للربط.",
  },
  "Granola import method": {
    fa: "روش وارد کردن از Granola",
    ar: "طريقة الاستيراد من Granola",
  },
  Show: { fa: "نمایش", ar: "إظهار" },
  "Requires a Granola Business plan. Only summaries and your private notes are imported — never transcripts. The key is encrypted and deleted when you disconnect.":
    {
      fa: "نیاز به طرح Business در Granola دارد. فقط خلاصه‌ها و یادداشت‌های خصوصی شما وارد می‌شود، هرگز رونوشت‌ها. کلید رمزگذاری می‌شود و با قطع اتصال حذف می‌شود.",
      ar: "يتطلب خطة Granola Business. تُستورد الملخصات وملاحظاتك الخاصة فقط — لا النصوص أبدًا. يُشفَّر المفتاح ويُحذف عند الفصل.",
    },
  "Connect Granola": { fa: "اتصال Granola", ar: "ربط Granola" },
  "No Business plan needed. In Granola open Settings → Profile → Generate CSV; the file arrives by email within 24 hours and includes only notes you own. Granola allows one export per day.":
    {
      fa: "طرح Business لازم نیست. در Granola به Settings ← Profile ← Generate CSV بروید؛ فایل ظرف ۲۴ ساعت ایمیل می‌شود و فقط یادداشت‌های خودتان را دارد. Granola روزی یک خروجی اجازه می‌دهد.",
      ar: "لا حاجة إلى خطة Business. في Granola افتح Settings ← Profile ← Generate CSV؛ يصل الملف بالبريد خلال 24 ساعة ويتضمن ملاحظاتك فقط. يسمح Granola بتصدير واحد يوميًا.",
    },
  "Connected with key ending in {lastFour}. This connection is personal to you.":
    {
      fa: "با کلیدی که به {lastFour} ختم می‌شود وصل است. این اتصال شخصی شماست.",
      ar: "متصل بمفتاح ينتهي بـ {lastFour}. هذا الاتصال خاص بك.",
    },
  "Last import: {status}. Re-importing only adds new or changed notes.": {
    fa: "آخرین ورود: {status}. ورود دوباره فقط یادداشت‌های جدید یا تغییرکرده را اضافه می‌کند.",
    ar: "آخر استيراد: {status}. إعادة الاستيراد تضيف الملاحظات الجديدة أو المعدّلة فقط.",
  },
  "Resuming…": { fa: "در حال ادامه…", ar: "جارٍ الاستئناف…" },
  "Reading your notes…": {
    fa: "در حال خواندن یادداشت‌ها…",
    ar: "جارٍ قراءة ملاحظاتك…",
  },
  "Resume import": { fa: "ادامه ورود", ar: "استئناف الاستيراد" },
  "Import notes from Granola": {
    fa: "وارد کردن یادداشت‌ها از Granola",
    ar: "استيراد الملاحظات من Granola",
  },
  "Folders: {names} +{count} more": {
    fa: "پوشه‌ها: {names} و {count} مورد دیگر",
    ar: "المجلدات: {names} و{count} أخرى",
  },
  "Folders: {names}": { fa: "پوشه‌ها: {names}", ar: "المجلدات: {names}" },
  "Granola has more notes than we sampled; the import will fetch all of them.":
    {
      fa: "Granola بیش از نمونه ما یادداشت دارد؛ ورود همه آن‌ها را می‌آورد.",
      ar: "لدى Granola ملاحظات أكثر مما عاينّاه؛ سيجلبها الاستيراد كلها.",
    },
  "Each note becomes a searchable company brain source visible to your workspace. Notes without a summary are skipped.":
    {
      fa: "هر یادداشت یک منبع قابل جستجو در حافظه شرکت می‌شود که فضای کاری‌تان می‌بیند. یادداشت‌های بدون خلاصه رد می‌شوند.",
      ar: "تصبح كل ملاحظة مصدرًا قابلًا للبحث في ذاكرة الشركة يراه فريقك. تُتخطّى الملاحظات التي بلا ملخص.",
    },
  "Import {count}": { fa: "وارد کردن {count}", ar: "استيراد {count}" },
  "Checking import status…": {
    fa: "در حال بررسی وضعیت ورود…",
    ar: "جارٍ التحقق من حالة الاستيراد…",
  },
  "You can close this window; the import keeps running.": {
    fa: "می‌توانید این پنجره را ببندید؛ ورود ادامه پیدا می‌کند.",
    ar: "يمكنك إغلاق هذه النافذة؛ سيستمر الاستيراد.",
  },
  "Imported notes are now part of the company brain and show up in AI chat.": {
    fa: "یادداشت‌های واردشده اکنون بخشی از حافظه شرکت‌اند و در گفتگوی هوش مصنوعی نمایش داده می‌شوند.",
    ar: "أصبحت الملاحظات المستوردة جزءًا من ذاكرة الشركة وتظهر في محادثة الذكاء الاصطناعي.",
  },
  "Import a CSV export instead": {
    fa: "به‌جای آن خروجی CSV وارد کنید",
    ar: "استورد ملف CSV بدلًا من ذلك",
  },
  "Choose Granola CSV export…": {
    fa: "انتخاب خروجی CSV از Granola…",
    ar: "اختر ملف CSV من Granola…",
  },
  "Integration settings": { fa: "تنظیمات یکپارچه‌سازی", ar: "إعدادات التكامل" },
  "Paste an API key.": { fa: "یک کلید API بچسبانید.", ar: "الصق مفتاح API." },
  "Paste a service-user API key.": {
    fa: "کلید API یک service user را بچسبانید.",
    ar: "الصق مفتاح API الخاص بـ service user.",
  },
  "Get a key in {app}": {
    fa: "دریافت کلید در {app}",
    ar: "احصل على مفتاح في {app}",
  },
  "{app} writes to GitHub; Collabute only starts runs.": {
    fa: "{app} در GitHub می‌نویسد؛ Collabute فقط اجرا را شروع می‌کند.",
    ar: "{app} يكتب في GitHub؛ Collabute يبدأ التشغيل فقط.",
  },
  "Paste an API key to connect.": {
    fa: "برای اتصال یک کلید API بچسبانید.",
    ar: "الصق مفتاح API للربط.",
  },
  "Replace {app} key": { fa: "جایگزینی کلید {app}", ar: "استبدال مفتاح {app}" },
  Options: { fa: "گزینه‌ها", ar: "الخيارات" },
  "Display name": { fa: "نام نمایشی", ar: "الاسم المعروض" },
  "Use as the default agent when launching from a task": {
    fa: "هنگام شروع از یک کار، عامل پیش‌فرض باشد",
    ar: "استخدامه كوكيل افتراضي عند البدء من مهمة",
  },
  "Checking key…": { fa: "در حال بررسی کلید…", ar: "جارٍ التحقق من المفتاح…" },
  "Save key": { fa: "ذخیره کلید", ar: "حفظ المفتاح" },
  "Connection timed out. Finish connecting, then try again.": {
    fa: "مهلت اتصال تمام شد. اتصال را کامل کنید و دوباره امتحان کنید.",
    ar: "انتهت مهلة الاتصال. أكمل الربط، ثم حاول مرة أخرى.",
  },
  "Couldn't connect {name}. Try again.": {
    fa: "اتصال به {name} انجام نشد. دوباره امتحان کنید.",
    ar: "تعذّر ربط {name}. حاول مرة أخرى.",
  },
  "Failed to connect {name}": {
    fa: "اتصال {name} انجام نشد",
    ar: "فشل ربط {name}",
  },
  "Failed to dismiss Teams suggestion": {
    fa: "کنار گذاشتن پیشنهاد Teams انجام نشد",
    ar: "فشل تجاهل اقتراح Teams",
  },
  "Continue conversation": { fa: "ادامه گفتگو", ar: "متابعة المحادثة" },
  "Open task settings": {
    fa: "باز کردن تنظیمات کار",
    ar: "فتح إعدادات المهام",
  },
  "Select Linear team": { fa: "انتخاب تیم Linear", ar: "اختر فريق Linear" },
  "Select PostHog project": {
    fa: "انتخاب پروژه PostHog",
    ar: "اختر مشروع PostHog",
  },
  "Select Jira project": { fa: "انتخاب پروژه Jira", ar: "اختر مشروع Jira" },
  "Select {name} project": {
    fa: "انتخاب پروژه {name}",
    ar: "اختر مشروع {name}",
  },
  "Ask admin": { fa: "از مدیر بپرسید", ar: "اسأل المسؤول" },
  "Resolve in settings": { fa: "حل در تنظیمات", ar: "المعالجة في الإعدادات" },
  "Ready to import": { fa: "آماده ورود", ar: "جاهز للاستيراد" },
  "Starting import…": { fa: "در حال شروع ورود…", ar: "جارٍ بدء الاستيراد…" },
  "Importing {done} / {total}": {
    fa: "در حال ورود {done} از {total}",
    ar: "جارٍ استيراد {done} / {total}",
  },
  "Reading your Granola notes…": {
    fa: "در حال خواندن یادداشت‌های Granola…",
    ar: "جارٍ قراءة ملاحظات Granola…",
  },
  "Nothing new to import": {
    fa: "چیز جدیدی برای ورود نیست",
    ar: "لا جديد للاستيراد",
  },
  "Imported 1 note": { fa: "۱ یادداشت وارد شد", ar: "تم استيراد ملاحظة واحدة" },
  "Imported {count} notes": {
    fa: "{count} یادداشت وارد شد",
    ar: "تم استيراد {count} ملاحظات",
  },
  "Import stopped": { fa: "ورود متوقف شد", ar: "توقف الاستيراد" },
  "{count} unchanged": { fa: "{count} بدون تغییر", ar: "{count} دون تغيير" },
  "{count} failed": { fa: "{count} ناموفق", ar: "{count} فشلت" },
  "Importing…": { fa: "در حال ورود…", ar: "جارٍ الاستيراد…" },
  "1 note imported": { fa: "۱ یادداشت وارد شده", ar: "ملاحظة واحدة مستوردة" },
  "{count} notes imported": {
    fa: "{count} یادداشت وارد شده",
    ar: "{count} ملاحظات مستوردة",
  },
  "Key …{lastFour}": { fa: "کلید …{lastFour}", ar: "المفتاح …{lastFour}" },
  "{count}+ notes": { fa: "{count}+ یادداشت", ar: "+{count} ملاحظات" },
  "1 note": { fa: "۱ یادداشت", ar: "ملاحظة واحدة" },
  "{count} notes": { fa: "{count} یادداشت", ar: "{count} ملاحظات" },
  "Choose the .csv file Granola emailed you.": {
    fa: "فایل .csv که Granola ایمیل کرده را انتخاب کنید.",
    ar: "اختر ملف .csv الذي أرسله إليك Granola بالبريد.",
  },
  "This CSV file is empty.": {
    fa: "این فایل CSV خالی است.",
    ar: "ملف CSV هذا فارغ.",
  },
  "CSV files must be under 50 MB.": {
    fa: "فایل CSV باید کمتر از ۵۰ مگابایت باشد.",
    ar: "يجب أن يكون ملف CSV أقل من 50 م.ب.",
  },

  // Routine detail
  "Loading routine…": { fa: "در حال بارگذاری روال…", ar: "جارٍ تحميل الروتين…" },
  "Could not load this routine": {
    fa: "این روال بارگذاری نشد",
    ar: "تعذّر تحميل هذا الروتين",
  },
  "Back to routines": { fa: "بازگشت به روال‌ها", ar: "العودة إلى الروتينات" },
  "Delivers to": { fa: "ارسال به", ar: "يُسلَّم إلى" },
  Resume: { fa: "ادامه", ar: "استئناف" },
  Pause: { fa: "توقف موقت", ar: "إيقاف مؤقت" },
  "Couldn't update this routine": {
    fa: "این روال به‌روز نشد",
    ar: "تعذّر تحديث هذا الروتين",
  },
  "Latest brief": { fa: "آخرین گزارش", ar: "أحدث موجز" },
  "Previous brief": { fa: "گزارش قبلی", ar: "الموجز السابق" },
  History: { fa: "تاریخچه", ar: "السجل" },
  "Loading runs…": {
    fa: "در حال بارگذاری اجراها…",
    ar: "جارٍ تحميل عمليات التشغيل…",
  },
  "Every run will be listed here.": {
    fa: "همه اجراها اینجا فهرست می‌شوند.",
    ar: "ستُدرج كل عمليات التشغيل هنا.",
  },
  Configuration: { fa: "پیکربندی", ar: "الإعداد" },
  Kind: { fa: "نوع", ar: "النوع" },
  "Agent prompt": { fa: "دستور عامل", ar: "تعليمات الوكيل" },
  "Ask about this routine…": {
    fa: "درباره این روال بپرسید…",
    ar: "اسأل عن هذا الروتين…",
  },
  "Chat is not ready yet. Try again in a moment.": {
    fa: "گفتگو هنوز آماده نیست. کمی بعد دوباره امتحان کنید.",
    ar: "المحادثة غير جاهزة بعد. حاول بعد لحظات.",
  },
  "Couldn't run this": { fa: "اجرا نشد", ar: "تعذّر تشغيل هذا" },
});
