import { defineTranslations } from "@shared/i18n/translate";

/** Home: briefing, day timeline, meetings card, needs-you, weekly receipt, blocker escalation. */
export default defineTranslations({
  // Greetings and briefing
  "{greeting}, there.": { fa: "{greeting}.", ar: "{greeting}." },
  "{greeting}, {name}.": {
    fa: "{greeting}، {name}.",
    ar: "{greeting}، {name}.",
  },
  "Working late": { fa: "تا دیروقت کار می‌کنید", ar: "تعمل حتى وقت متأخر" },
  "Good morning": { fa: "صبح بخیر", ar: "صباح الخير" },
  "Good afternoon": { fa: "عصر بخیر", ar: "مساء الخير" },
  "Good evening": { fa: "شب بخیر", ar: "مساء الخير" },
  "One thing needs you.": {
    fa: "یک چیز به شما نیاز دارد.",
    ar: "أمر واحد يحتاجك.",
  },
  "{count} things need you.": {
    fa: "{count} چیز به شما نیاز دارد.",
    ar: "{count} أمور تحتاجك.",
  },
  "Next up: {title} at {time}.": {
    fa: "بعدی: {title} ساعت {time}.",
    ar: "التالي: {title} في {time}.",
  },
  "Next up: {title} tomorrow at {time}.": {
    fa: "بعدی: {title} فردا ساعت {time}.",
    ar: "التالي: {title} غدًا في {time}.",
  },
  "Next up: {title} {day} at {time}.": {
    fa: "بعدی: {title} {day} ساعت {time}.",
    ar: "التالي: {title} {day} في {time}.",
  },
  "{title} is happening now.": {
    fa: "{title} همین حالا در جریان است.",
    ar: "{title} يجري الآن.",
  },
  "Here's what moved.": { fa: "این‌ها پیش رفت.", ar: "إليك ما تقدّم." },
  "Here's what's ahead.": { fa: "این‌ها در پیش است.", ar: "إليك ما هو قادم." },
  "All quiet tonight.": {
    fa: "امشب همه‌چیز آرام است.",
    ar: "كل شيء هادئ الليلة.",
  },
  "All quiet for now.": {
    fa: "فعلاً همه‌چیز آرام است.",
    ar: "كل شيء هادئ حاليًا.",
  },
  "Ask anything below, or start a recording when your next call begins.": {
    fa: "هر چیزی را پایین بپرسید، یا وقتی تماس بعدی شروع شد ضبط را آغاز کنید.",
    ar: "اسأل عن أي شيء أدناه، أو ابدأ التسجيل عند بدء مكالمتك التالية.",
  },
  "What's on my schedule?": { fa: "برنامه‌ام چیست؟", ar: "ما جدولي؟" },
  "At risk": { fa: "در خطر", ar: "معرّض للخطر" },
  "Loading updates": {
    fa: "در حال بارگذاری به‌روزرسانی‌ها",
    ar: "جارٍ تحميل التحديثات",
  },

  // Needs you
  "Nothing needs you {emphasis}": {
    fa: "{emphasis} چیزی به شما نیاز ندارد.",
    ar: "لا شيء يحتاجك {emphasis}",
  },
  "right now.": { fa: "فعلاً", ar: "الآن." },
  "When a meeting, Slack thread or ticket needs your call, it lands here.": {
    fa: "وقتی جلسه، رشته پیام Slack یا تیکتی به تصمیم شما نیاز داشته باشد، اینجا می‌آید.",
    ar: "عندما يحتاج اجتماع أو سلسلة Slack أو تذكرة إلى قرارك، يظهر هنا.",
  },
  "Needs you": { fa: "نیاز به شما", ar: "يحتاجك" },
  "Show less": { fa: "نمایش کمتر", ar: "عرض أقل" },
  "{count} more": { fa: "{count} مورد دیگر", ar: "{count} أخرى" },

  // Live recording
  "Live transcript": { fa: "رونوشت زنده", ar: "النص المباشر" },
  "1 segment": { fa: "۱ بخش", ar: "مقطع واحد" },
  "{count} segments": { fa: "{count} بخش", ar: "{count} مقاطع" },
  "Waiting for speech…": { fa: "در انتظار صحبت…", ar: "بانتظار الكلام…" },
  "typing…": { fa: "در حال نوشتن…", ar: "يكتب…" },

  // Day timeline and meetings card
  "1 meeting left": { fa: "۱ جلسه مانده", ar: "اجتماع واحد متبقٍّ" },
  "{count} meetings left": {
    fa: "{count} جلسه مانده",
    ar: "{count} اجتماعات متبقية",
  },
  "In {title} until {time}": {
    fa: "در {title} تا {time}",
    ar: "في {title} حتى {time}",
  },
  "In a meeting until {time}": {
    fa: "در جلسه تا {time}",
    ar: "في اجتماع حتى {time}",
  },
  "Starts at {time}": { fa: "شروع ساعت {time}", ar: "يبدأ في {time}" },
  "Free until {time}": { fa: "آزاد تا {time}", ar: "متفرغ حتى {time}" },
  "Nothing else scheduled": { fa: "برنامه دیگری نیست", ar: "لا شيء آخر مجدول" },
  "{duration} in calls": {
    fa: "{duration} در تماس",
    ar: "{duration} في المكالمات",
  },
  "+{count} later": { fa: "+{count} بعداً", ar: "+{count} لاحقًا" },
  "Your day": { fa: "روز شما", ar: "يومك" },
  "Nothing on the calendar. A good stretch for deep work.": {
    fa: "تقویم خالی است. فرصت خوبی برای کار عمیق.",
    ar: "لا شيء في التقويم. فرصة جيدة للعمل المركّز.",
  },
  "Happening now": { fa: "در جریان", ar: "يجري الآن" },
  "in {duration}": { fa: "{duration} دیگر", ar: "بعد {duration}" },
  "Next 24 hours": { fa: "۲۴ ساعت آینده", ar: "الـ 24 ساعة القادمة" },
  "A clear calendar.": { fa: "تقویمی خالی.", ar: "تقويم فارغ." },
  "No meetings in the next 24 hours.": {
    fa: "در ۲۴ ساعت آینده جلسه‌ای نیست.",
    ar: "لا اجتماعات في الـ 24 ساعة القادمة.",
  },
  Earlier: { fa: "قبل‌تر", ar: "سابقًا" },
  "{count} more coming up": {
    fa: "{count} مورد دیگر در راه است",
    ar: "{count} أخرى قادمة",
  },
  "Processing failed": { fa: "پردازش انجام نشد", ar: "فشلت المعالجة" },
  Upcoming: { fa: "پیش‌رو", ar: "القادمة" },
  "Today · {time}": { fa: "امروز · {time}", ar: "اليوم · {time}" },
  "Tomorrow · {time}": { fa: "فردا · {time}", ar: "غدًا · {time}" },
  "{day} · {time}": { fa: "{day} · {time}", ar: "{day} · {time}" },
  "{count} min": { fa: "{count} دقیقه", ar: "{count} د" },
  "{count}h": { fa: "{count} ساعت", ar: "{count} س" },

  // Weekly receipt
  "Your week,": { fa: "هفته شما،", ar: "أسبوعك،" },
  "given back.": { fa: "به شما برگشت.", ar: "أُعيد إليك." },
  "What Collabute picked up for you since Monday. Counted from your meetings and routines, not estimated.":
    {
      fa: "آنچه Collabute از دوشنبه برایتان انجام داد. شمرده‌شده از جلسه‌ها و روال‌ها، نه تخمینی.",
      ar: "ما تولّاه Collabute عنك منذ الاثنين. محسوب من اجتماعاتك وروتيناتك، لا تقديري.",
    },
  "Save image": { fa: "ذخیره تصویر", ar: "حفظ الصورة" },
  "Copy image": { fa: "کپی تصویر", ar: "نسخ الصورة" },
  "Hide until next week": {
    fa: "پنهان تا هفته بعد",
    ar: "إخفاء حتى الأسبوع القادم",
  },
  "Couldn’t make the image. Try again.": {
    fa: "تصویر ساخته نشد. دوباره امتحان کنید.",
    ar: "تعذّر إنشاء الصورة. حاول مرة أخرى.",
  },
  "Saved as an image.": { fa: "به‌صورت تصویر ذخیره شد.", ar: "تم الحفظ كصورة." },
  "Copied. Paste it anywhere.": {
    fa: "کپی شد. هر جا خواستید بچسبانید.",
    ar: "تم النسخ. الصقه في أي مكان.",
  },
  "Receipt for {range}": { fa: "رسید {range}", ar: "إيصال {range}" },
  RECORDED: { fa: "ضبط‌شده", ar: "مسجّل" },
  "Counted, not estimated.": {
    fa: "شمرده‌شده، نه تخمینی.",
    ar: "محسوب، لا تقديري.",
  },
  "Decisions logged": { fa: "تصمیم‌های ثبت‌شده", ar: "قرارات مسجّلة" },
  "Ticket created": { fa: "تیکت ایجاد شد", ar: "تذكرة منشأة" },
  "Tickets created": { fa: "تیکت‌های ایجادشده", ar: "تذاكر منشأة" },
  "Follow-up sent": { fa: "پیگیری ارسال‌شده", ar: "متابعة مرسلة" },
  "Follow-ups sent": { fa: "پیگیری‌های ارسال‌شده", ar: "متابعات مرسلة" },
  "Pull request merged": { fa: "Pull request ادغام‌شده", ar: "طلب سحب مدموج" },
  "Pull requests merged": {
    fa: "Pull requestهای ادغام‌شده",
    ar: "طلبات سحب مدموجة",
  },
  "Routine run": { fa: "اجرای روال", ar: "تشغيل روتين" },
  "Routines run": { fa: "اجراهای روال", ar: "تشغيلات الروتين" },
  "Meeting captured": { fa: "جلسه ثبت‌شده", ar: "اجتماع مسجّل" },
  "Meetings captured": { fa: "جلسه‌های ثبت‌شده", ar: "اجتماعات مسجّلة" },
  min: { fa: "دقیقه", ar: "د" },
  h: { fa: "ساعت", ar: "س" },
  m: { fa: "دقیقه", ar: "د" },

  // Blocker escalation
  ticket: { fa: "تیکت", ar: "تذكرة" },
  "Ticket preview unavailable": {
    fa: "پیش‌نمایش تیکت در دسترس نیست",
    ar: "معاينة التذكرة غير متاحة",
  },
  "No default Linear team is selected. Choose a default team in Settings > Connectors.":
    {
      fa: "هیچ تیم پیش‌فرض Linear انتخاب نشده. در تنظیمات > اتصال‌ها یک تیم پیش‌فرض انتخاب کنید.",
      ar: "لم يتم اختيار فريق Linear افتراضي. اختر فريقًا افتراضيًا من الإعدادات > الموصلات.",
    },
  "{item} created": { fa: "{item} ایجاد شد", ar: "تم إنشاء {item}" },
  "{item} created. Slack draft could not be prepared.": {
    fa: "{item} ایجاد شد. پیش‌نویس Slack آماده نشد.",
    ar: "تم إنشاء {item}. تعذّر تحضير مسودة Slack.",
  },
  "{item} created and Slack message sent": {
    fa: "{item} ایجاد شد و پیام Slack ارسال شد",
    ar: "تم إنشاء {item} وإرسال رسالة Slack",
  },
  "Open ticket": { fa: "باز کردن تیکت", ar: "فتح التذكرة" },
  "Step 1 of 2 · Create {item}": {
    fa: "مرحله ۱ از ۲ · ایجاد {item}",
    ar: "الخطوة 1 من 2 · إنشاء {item}",
  },
  "Review and edit": { fa: "بازبینی و ویرایش", ar: "المراجعة والتعديل" },
  "Ticket title": { fa: "عنوان تیکت", ar: "عنوان التذكرة" },
  "Ticket description": { fa: "توضیحات تیکت", ar: "وصف التذكرة" },
  "Connect {provider} to create a ticket from this blocker.": {
    fa: "برای ساختن تیکت از این مانع، {provider} را وصل کنید.",
    ar: "اربط {provider} لإنشاء تذكرة من هذا العائق.",
  },
  "Hide editor": { fa: "پنهان کردن ویرایشگر", ar: "إخفاء المحرر" },
  "Connect {provider}": { fa: "اتصال {provider}", ar: "ربط {provider}" },
  "Create {item}": { fa: "ایجاد {item}", ar: "إنشاء {item}" },
  "Step 2 of 2 · Notify team on Slack": {
    fa: "مرحله ۲ از ۲ · اطلاع به تیم در Slack",
    ar: "الخطوة 2 من 2 · إبلاغ الفريق على Slack",
  },
  "Review Slack message": {
    fa: "بازبینی پیام Slack",
    ar: "مراجعة رسالة Slack",
  },
  "Draft Slack message": { fa: "پیش‌نویس پیام Slack", ar: "صياغة رسالة Slack" },
  "Skip for now": { fa: "فعلاً رد شو", ar: "تخطي الآن" },
  "Escalate blocker": { fa: "پیگیری مانع", ar: "تصعيد العائق" },
  "Create a ticket and notify the team.": {
    fa: "یک تیکت بسازید و تیم را باخبر کنید.",
    ar: "أنشئ تذكرة وأبلغ الفريق.",
  },
  "Preparing ticket draft…": {
    fa: "در حال آماده کردن پیش‌نویس تیکت…",
    ar: "جارٍ تحضير مسودة التذكرة…",
  },

  // Inbox, memory, insights
  Older: { fa: "قدیمی‌تر", ar: "أقدم" },
  "Mark as read": { fa: "علامت‌گذاری به‌عنوان خوانده‌شده", ar: "تحديد كمقروء" },
  "Delete notification": { fa: "حذف اعلان", ar: "حذف الإشعار" },
  "From {agent}": { fa: "از {agent}", ar: "من {agent}" },
  Unread: { fa: "خوانده‌نشده", ar: "غير مقروءة" },
  "Filter notifications": { fa: "فیلتر اعلان‌ها", ar: "تصفية الإشعارات" },
  "Mark all as read": {
    fa: "علامت‌گذاری همه به‌عنوان خوانده‌شده",
    ar: "تحديد الكل كمقروء",
  },
  "Loading notifications…": {
    fa: "در حال بارگذاری اعلان‌ها…",
    ar: "جارٍ تحميل الإشعارات…",
  },
  "Updates could not be loaded.": {
    fa: "به‌روزرسانی‌ها بارگذاری نشدند.",
    ar: "تعذّر تحميل التحديثات.",
  },
  "No unread notifications": {
    fa: "اعلان خوانده‌نشده‌ای نیست",
    ar: "لا توجد إشعارات غير مقروءة",
  },
  "No notifications yet": { fa: "هنوز اعلانی نیست", ar: "لا توجد إشعارات بعد" },
  "You're all caught up": { fa: "همه را دیده‌اید", ar: "لقد اطّلعت على كل شيء" },
  "You'll be notified when your meetings are processed and tasks are updated": {
    fa: "وقتی جلسه‌هایتان پردازش و کارهایتان به‌روز شوند، اعلان دریافت می‌کنید",
    ar: "ستتلقى إشعارًا عند معالجة اجتماعاتك وتحديث مهامك",
  },
  "1 connection": { fa: "۱ ارتباط", ar: "رابط واحد" },
  "{count} connections": { fa: "{count} ارتباط", ar: "{count} روابط" },
  Dashboard: { fa: "داشبورد", ar: "لوحة المعلومات" },
  Recommendations: { fa: "پیشنهادها", ar: "التوصيات" },
  "{count}m ago": { fa: "{count} دقیقه پیش", ar: "قبل {count} د" },
  "{count}h ago": { fa: "{count} ساعت پیش", ar: "قبل {count} س" },
  "{count}d ago": { fa: "{count} روز پیش", ar: "قبل {count} ي" },

  // Implement
  Choose: { fa: "انتخاب", ar: "اختر" },
  "No matches.": { fa: "موردی پیدا نشد.", ar: "لا توجد نتائج مطابقة." },
  "Nothing to choose.": { fa: "گزینه‌ای نیست.", ar: "لا شيء للاختيار." },
  "Connect GitHub to choose a repository.": {
    fa: "برای انتخاب مخزن، GitHub را وصل کنید.",
    ar: "اربط GitHub لاختيار مستودع.",
  },
  "Connect GitHub": { fa: "اتصال GitHub", ar: "ربط GitHub" },
  "{requested} isn't connected, so this runs on {agent}.": {
    fa: "{requested} وصل نیست، پس این کار با {agent} انجام می‌شود.",
    ar: "{requested} غير متصل، لذا سيعمل هذا عبر {agent}.",
  },
  "You don't have access to {requested}, so this runs on {agent}.": {
    fa: "به {requested} دسترسی ندارید، پس این کار با {agent} انجام می‌شود.",
    ar: "ليس لديك وصول إلى {requested}، لذا سيعمل هذا عبر {agent}.",
  },
  "Couldn't check your GitHub connection.": {
    fa: "اتصال GitHub شما بررسی نشد.",
    ar: "تعذّر التحقق من اتصال GitHub.",
  },
  "Couldn't check your coding-agent connections.": {
    fa: "اتصال‌های عامل کدنویسی بررسی نشد.",
    ar: "تعذّر التحقق من اتصالات وكيل البرمجة.",
  },
  "Connect Cursor, Tembo, or Devin in Settings.": {
    fa: "Cursor، Tembo یا Devin را در تنظیمات وصل کنید.",
    ar: "اربط Cursor أو Tembo أو Devin من الإعدادات.",
  },
  "Open Settings": { fa: "باز کردن تنظیمات", ar: "فتح الإعدادات" },
  "Requested change:": { fa: "تغییر درخواستی:", ar: "التغيير المطلوب:" },
  "What should change?": {
    fa: "چه چیزی باید تغییر کند؟",
    ar: "ما الذي يجب تغييره؟",
  },
  "Describe what to fix or add. The agent also sees the task and the pull request.":
    {
      fa: "توضیح دهید چه چیزی اصلاح یا اضافه شود. عامل، کار و pull request را هم می‌بیند.",
      ar: "صف ما يجب إصلاحه أو إضافته. يرى الوكيل أيضًا المهمة وطلب السحب.",
    },
  "Choose a repo": { fa: "انتخاب مخزن", ar: "اختر مستودعًا" },
  "Search repositories…": { fa: "جستجوی مخزن‌ها…", ar: "البحث في المستودعات…" },
  "No repositories found.": {
    fa: "مخزنی پیدا نشد.",
    ar: "لم يتم العثور على مستودعات.",
  },
  "Choose a branch": { fa: "انتخاب شاخه", ar: "اختر فرعًا" },
  "Search branches…": { fa: "جستجوی شاخه‌ها…", ar: "البحث في الفروع…" },
  "No branches found.": {
    fa: "شاخه‌ای پیدا نشد.",
    ar: "لم يتم العثور على فروع.",
  },
  "Approving…": { fa: "در حال تأیید…", ar: "جارٍ الموافقة…" },
  "Follow up": { fa: "پیگیری", ar: "متابعة" },
  "Following up…": { fa: "در حال پیگیری…", ar: "جارٍ المتابعة…" },
  "Implementing…": { fa: "در حال پیاده‌سازی…", ar: "جارٍ التنفيذ…" },
  "Enter owner/name.": {
    fa: "به شکل owner/name وارد کنید.",
    ar: "أدخل الصيغة owner/name.",
  },
  "Implement again": { fa: "پیاده‌سازی دوباره", ar: "التنفيذ مرة أخرى" },
  "Open in {app}": { fa: "باز کردن در {app}", ar: "فتح في {app}" },
  Accept: { fa: "پذیرفتن", ar: "قبول" },
  "Change request note": {
    fa: "یادداشت درخواست تغییر",
    ar: "ملاحظة طلب التغيير",
  },
  "Note (optional)": { fa: "یادداشت (اختیاری)", ar: "ملاحظة (اختياري)" },
  "Request changes": { fa: "درخواست تغییر", ar: "طلب تغييرات" },
  "Sending…": { fa: "در حال ارسال…", ar: "جارٍ الإرسال…" },
  "Implementation failed.": { fa: "پیاده‌سازی انجام نشد.", ar: "فشل التنفيذ." },
  "Manage repository access": {
    fa: "مدیریت دسترسی مخزن",
    ar: "إدارة الوصول إلى المستودع",
  },
  "Stopping…": { fa: "در حال توقف…", ar: "جارٍ الإيقاف…" },
  "Stop agent": { fa: "توقف عامل", ar: "إيقاف الوكيل" },
  Default: { fa: "پیش‌فرض", ar: "افتراضي" },
  "Can't accept yet: GitHub review data is unavailable.": {
    fa: "فعلاً نمی‌توان پذیرفت: داده‌های بازبینی GitHub در دسترس نیست.",
    ar: "لا يمكن القبول بعد: بيانات مراجعة GitHub غير متاحة.",
  },
  "Follow up on {key}": { fa: "پیگیری {key}", ar: "متابعة {key}" },
  "Follow up on this task": { fa: "پیگیری این کار", ar: "متابعة هذه المهمة" },
  "Implement {key}": { fa: "پیاده‌سازی {key}", ar: "تنفيذ {key}" },
  "Implement this task": { fa: "پیاده‌سازی این کار", ar: "تنفيذ هذه المهمة" },
  "This will update the existing pull request.": {
    fa: "این کار pull request موجود را به‌روز می‌کند.",
    ar: "سيحدّث هذا طلب السحب الحالي.",
  },
  "{action} on {repo} with {agent}.": {
    fa: "{action} روی {repo} با {agent}.",
    ar: "{action} على {repo} باستخدام {agent}.",
  },
  "Last run: {status}": {
    fa: "آخرین اجرا: {status}",
    ar: "آخر تشغيل: {status}",
  },
  "Couldn't dismiss this request. {message}": {
    fa: "این درخواست کنار گذاشته نشد. {message}",
    ar: "تعذّر تجاهل هذا الطلب. {message}",
  },
  "Nothing to approve.": {
    fa: "چیزی برای تأیید نیست.",
    ar: "لا شيء للموافقة عليه.",
  },
  "This confirmation is for a different task.": {
    fa: "این تأیید مربوط به کار دیگری است.",
    ar: "هذا التأكيد لمهمة مختلفة.",
  },

  // Server card button labels (via translateServerLabel)
  "Triage backlog": { fa: "مرتب کردن بک‌لاگ", ar: "فرز المتأخرات" },
  Investigate: { fa: "بررسی", ar: "تحقّق" },
  "Open task": { fa: "باز کردن کار", ar: "فتح المهمة" },
  "Open meeting": { fa: "باز کردن جلسه", ar: "فتح الاجتماع" },
  "View project": { fa: "مشاهده پروژه", ar: "عرض المشروع" },
  "Show setup": { fa: "نمایش راه‌اندازی", ar: "عرض الإعداد" },
  Respond: { fa: "پاسخ دادن", ar: "الرد" },
  "Plan discussion": { fa: "برنامه‌ریزی گفتگو", ar: "التخطيط للنقاش" },
  "Open integrations": { fa: "باز کردن یکپارچه‌سازی‌ها", ar: "فتح التكاملات" },
  "Draft follow-up": { fa: "پیش‌نویس پیگیری", ar: "صياغة متابعة" },
  "Create follow-up": { fa: "ایجاد پیگیری", ar: "إنشاء متابعة" },
  // Obvee share links
  "Share a link": { fa: "اشتراک‌گذاری با پیوند", ar: "مشاركة رابط" },
  "Link copied. Anyone with it can read this, without signing in.": {
    fa: "پیوند کپی شد. هر کسی که آن را داشته باشد بدون ورود می‌تواند این را بخواند.",
    ar: "تم نسخ الرابط. يمكن لأي شخص لديه الرابط قراءة هذا دون تسجيل الدخول.",
  },
  "Anyone with the link can read this answer and your question, without signing in.": {
    fa: "هر کسی که پیوند را داشته باشد بدون ورود می‌تواند این پاسخ و سؤال شما را بخواند.",
    ar: "يمكن لأي شخص لديه الرابط قراءة هذه الإجابة وسؤالك دون تسجيل الدخول.",
  },
  "Anyone with the link can read this task's result, without signing in.": {
    fa: "هر کسی که پیوند را داشته باشد بدون ورود می‌تواند نتیجهٔ این کار را بخواند.",
    ar: "يمكن لأي شخص لديه الرابط قراءة نتيجة هذه المهمة دون تسجيل الدخول.",
  },
  "The link couldn't be made. Try again in a moment.": {
    fa: "پیوند ساخته نشد. چند لحظهٔ دیگر امتحان کنید.",
    ar: "تعذّر إنشاء الرابط. حاول مرة أخرى بعد قليل.",
  },
  "The link was made but couldn't be copied.": {
    fa: "پیوند ساخته شد اما کپی نشد.",
    ar: "تم إنشاء الرابط لكن تعذّر نسخه.",
  },
  "Making link…": { fa: "در حال ساختن پیوند…", ar: "جارٍ إنشاء الرابط…" },
  // Referral gift (a free month of Pro once a friend dictates 2,000 words)
  "A gift": { fa: "یک هدیه", ar: "هدية" },
  "You unlocked a free month of Pro": {
    fa: "یک ماه Pro رایگان باز کردید",
    ar: "فتحت شهرًا مجانيًا من Pro",
  },
  "{name} unlocked a free month of Pro for you": {
    fa: "{name} یک ماه Pro رایگان برایتان باز کرد",
    ar: "فتح {name} لك شهرًا مجانيًا من Pro",
  },
  "Your friend unlocked a free month of Pro for you": {
    fa: "دوستتان یک ماه Pro رایگان برایتان باز کرد",
    ar: "فتح صديقك لك شهرًا مجانيًا من Pro",
  },
  "You dictated your first 2,000 words, so you and {name} both get a month of Pro.": {
    fa: "اولین ۲٬۰۰۰ کلمه‌تان را دیکته کردید، پس شما و {name} هر دو یک ماه Pro می‌گیرید.",
    ar: "أمليت أول 2,000 كلمة، لذا تحصل أنت و{name} على شهر من Pro.",
  },
  "You dictated your first 2,000 words, so you get a month of Pro.": {
    fa: "اولین ۲٬۰۰۰ کلمه‌تان را دیکته کردید، پس یک ماه Pro می‌گیرید.",
    ar: "أمليت أول 2,000 كلمة، لذا تحصل على شهر من Pro.",
  },
  "{name} dictated their first 2,000 words with Flow, so you both get a month of Pro.": {
    fa: "{name} اولین ۲٬۰۰۰ کلمه‌اش را با Flow دیکته کرد، پس هر دو یک ماه Pro می‌گیرید.",
    ar: "أملى {name} أول 2,000 كلمة باستخدام Flow، لذا يحصل كلاكما على شهر من Pro.",
  },
  "Your friend dictated their first 2,000 words with Flow, so you both get a month of Pro.": {
    fa: "دوستتان اولین ۲٬۰۰۰ کلمه‌اش را با Flow دیکته کرد، پس هر دو یک ماه Pro می‌گیرید.",
    ar: "أملى صديقك أول 2,000 كلمة باستخدام Flow، لذا يحصل كلاكما على شهر من Pro.",
  },
  "Dictate {count} more words and you and {name} both get a month of Pro.": {
    fa: "{count} کلمهٔ دیگر دیکته کنید تا شما و {name} هر دو یک ماه Pro بگیرید.",
    ar: "أملِ {count} كلمة أخرى لتحصل أنت و{name} على شهر من Pro.",
  },
  "Dictate {count} more words and you and your friend both get a month of Pro.": {
    fa: "{count} کلمهٔ دیگر دیکته کنید تا شما و دوستتان هر دو یک ماه Pro بگیرید.",
    ar: "أملِ {count} كلمة أخرى لتحصل أنت وصديقك على شهر من Pro.",
  },
});
