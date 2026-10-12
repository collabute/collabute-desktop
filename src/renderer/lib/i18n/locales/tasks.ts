import { defineTranslations } from "@shared/i18n/translate";

/** Tasks list, task detail, editor toolbar, AI strip, and escalations. */
export default defineTranslations({
  // Task fields
  "Task title": { fa: "عنوان کار", ar: "عنوان المهمة" },
  "Loading task details…": {
    fa: "در حال بارگذاری جزئیات کار…",
    ar: "جارٍ تحميل تفاصيل المهمة…",
  },
  "Action items": { fa: "اقدام‌ها", ar: "الإجراءات" },
  "{count}+": { fa: "+{count}", ar: "+{count}" },
  Project: { fa: "پروژه", ar: "المشروع" },
  "Project: {name}": { fa: "پروژه: {name}", ar: "المشروع: {name}" },
  "Priority: {priority}": {
    fa: "اولویت: {priority}",
    ar: "الأولوية: {priority}",
  },
  "Assignee: {name}": { fa: "مسئول: {name}", ar: "المسؤول: {name}" },
  "{shown} of {total}": { fa: "{shown} از {total}", ar: "{shown} من {total}" },
  "1 action item to review": {
    fa: "۱ اقدام برای بازبینی",
    ar: "إجراء واحد للمراجعة",
  },
  "{count} action items to review": {
    fa: "{count} اقدام برای بازبینی",
    ar: "{count} إجراءات للمراجعة",
  },
  "Synced with {provider}": {
    fa: "همگام با {provider}",
    ar: "متزامن مع {provider}",
  },
  "Task properties": { fa: "ویژگی‌های کار", ar: "خصائص المهمة" },
  Properties: { fa: "ویژگی‌ها", ar: "الخصائص" },
  Status: { fa: "وضعیت", ar: "الحالة" },
  "Task status": { fa: "وضعیت کار", ar: "حالة المهمة" },
  "No organization members found.": {
    fa: "عضوی در سازمان پیدا نشد.",
    ar: "لم يتم العثور على أعضاء في المؤسسة.",
  },
  "No date": { fa: "بدون تاریخ", ar: "بلا تاريخ" },
  "Task priority": { fa: "اولویت کار", ar: "أولوية المهمة" },
  "Not saved": { fa: "ذخیره نشد", ar: "لم يُحفظ" },
  "Title is required": { fa: "عنوان الزامی است", ar: "العنوان مطلوب" },
  "Task provider": { fa: "سرویس کار", ar: "مزوّد المهام" },
  "Jira issue": { fa: "ایشوی Jira", ar: "مشكلة Jira" },
  "Linear ticket": { fa: "تیکت Linear", ar: "تذكرة Linear" },

  // Access errors
  "Linear access expired. Reconnect Linear in Integrations.": {
    fa: "دسترسی Linear منقضی شده است. Linear را در یکپارچه‌سازی‌ها دوباره وصل کنید.",
    ar: "انتهت صلاحية الوصول إلى Linear. أعد ربط Linear من التكاملات.",
  },
  "Jira access expired. Reconnect Jira in Integrations.": {
    fa: "دسترسی Jira منقضی شده است. Jira را در یکپارچه‌سازی‌ها دوباره وصل کنید.",
    ar: "انتهت صلاحية الوصول إلى Jira. أعد ربط Jira من التكاملات.",
  },
  "Linear is not connected. Reconnect Linear in Settings > Connectors.": {
    fa: "Linear وصل نیست. آن را در تنظیمات > اتصال‌ها دوباره وصل کنید.",
    ar: "Linear غير مرتبط. أعد ربطه من الإعدادات > الموصلات.",
  },
  "No default Linear team is selected. Choose a default team in Settings > Connectors, then try again.":
    {
      fa: "هیچ تیم پیش‌فرض Linear انتخاب نشده است. در تنظیمات > اتصال‌ها یک تیم پیش‌فرض انتخاب کنید و دوباره امتحان کنید.",
      ar: "لم يتم اختيار فريق Linear افتراضي. اختر فريقًا افتراضيًا من الإعدادات > الموصلات، ثم حاول مرة أخرى.",
    },

  // Tasks page
  "Tasks.": { fa: "کارها.", ar: "المهام." },
  "Nothing falls through.": {
    fa: "هیچ چیز از قلم نمی‌افتد.",
    ar: "لا شيء يفوتك.",
  },
  "Tasks sections": { fa: "بخش‌های کارها", ar: "أقسام المهام" },
  "Your organization prefers {provider} for tasks. Connect it in Settings to send approved action items there instead of Collabute.":
    {
      fa: "سازمان شما برای کارها {provider} را ترجیح می‌دهد. آن را در تنظیمات وصل کنید تا اقدام‌های تأییدشده به‌جای Collabute به آنجا بروند.",
      ar: "تفضّل مؤسستك {provider} للمهام. اربطه من الإعدادات لإرسال الإجراءات المعتمدة إليه بدلًا من Collabute.",
    },
  "Syncing…": { fa: "در حال همگام‌سازی…", ar: "جارٍ المزامنة…" },
  Sync: { fa: "همگام‌سازی", ar: "مزامنة" },
  "Open connectors": { fa: "باز کردن اتصال‌ها", ar: "فتح الموصلات" },
  "Loading your tasks…": {
    fa: "در حال بارگذاری کارها…",
    ar: "جارٍ تحميل مهامك…",
  },
  "Checking your task connection…": {
    fa: "در حال بررسی اتصال کارها…",
    ar: "جارٍ التحقق من اتصال المهام…",
  },
  "Failed to load tasks": {
    fa: "بارگذاری کارها انجام نشد",
    ar: "فشل تحميل المهام",
  },
  "No tasks yet.": { fa: "هنوز کاری نیست.", ar: "لا توجد مهام بعد." },
  "Approve an action item and it lands here.": {
    fa: "یک اقدام را تأیید کنید تا اینجا بیاید.",
    ar: "وافق على إجراء وسيظهر هنا.",
  },
  "Nothing synced yet.": {
    fa: "هنوز چیزی همگام نشده.",
    ar: "لم تتم مزامنة شيء بعد.",
  },
  "Tasks from {provider} show up here after the next sync.": {
    fa: "کارهای {provider} پس از همگام‌سازی بعدی اینجا نمایش داده می‌شوند.",
    ar: "تظهر مهام {provider} هنا بعد المزامنة التالية.",
  },
  "No tasks fit these filters.": {
    fa: "هیچ کاری با این فیلترها جور نیست.",
    ar: "لا توجد مهام تطابق عوامل التصفية هذه.",
  },
  "Clear a filter or try another word.": {
    fa: "یک فیلتر را بردارید یا کلمه دیگری امتحان کنید.",
    ar: "أزل عامل تصفية أو جرّب كلمة أخرى.",
  },
  "Load more": { fa: "بارگذاری بیشتر", ar: "تحميل المزيد" },
  "Ask AI about your tasks…": {
    fa: "درباره کارهایتان از هوش مصنوعی بپرسید…",
    ar: "اسأل الذكاء الاصطناعي عن مهامك…",
  },
  "Tasks are part of Pro.": {
    fa: "کارها بخشی از طرح Pro هستند.",
    ar: "المهام جزء من خطة Pro.",
  },
  "Your workspace plan no longer includes task sync. Upgrade to keep working with Linear and Jira tasks.":
    {
      fa: "طرح فضای کاری شما دیگر همگام‌سازی کار را شامل نمی‌شود. برای ادامه کار با کارهای Linear و Jira ارتقا دهید.",
      ar: "لم تعد خطة مساحة عملك تتضمن مزامنة المهام. قم بالترقية لمواصلة العمل مع مهام Linear وJira.",
    },
  "See plans": { fa: "مشاهده طرح‌ها", ar: "عرض الخطط" },
  "Couldn't load your tasks.": {
    fa: "کارهایتان بارگذاری نشد.",
    ar: "تعذّر تحميل مهامك.",
  },
  "Filter tasks created today": {
    fa: "فیلتر کارهای ایجادشده امروز",
    ar: "تصفية المهام المنشأة اليوم",
  },
  "No assignees yet": { fa: "هنوز مسئولی نیست", ar: "لا يوجد مسؤولون بعد" },
  "Search tasks": { fa: "جستجوی کارها", ar: "البحث في المهام" },
  "Failed to load organization members.": {
    fa: "بارگذاری اعضای سازمان انجام نشد.",
    ar: "فشل تحميل أعضاء المؤسسة.",
  },
  "Failed to load Linear team members.": {
    fa: "بارگذاری اعضای تیم Linear انجام نشد.",
    ar: "فشل تحميل أعضاء فريق Linear.",
  },
  "Last synced just now": { fa: "همین الان همگام شد", ar: "آخر مزامنة الآن" },
  "Last synced {count}m ago": {
    fa: "آخرین همگام‌سازی {count} دقیقه پیش",
    ar: "آخر مزامنة قبل {count} د",
  },
  "Last synced {count}h ago": {
    fa: "آخرین همگام‌سازی {count} ساعت پیش",
    ar: "آخر مزامنة قبل {count} س",
  },
  "Last synced {count}d ago": {
    fa: "آخرین همگام‌سازی {count} روز پیش",
    ar: "آخر مزامنة قبل {count} ي",
  },
  "Queueing…": {
    fa: "در حال قرار گرفتن در صف…",
    ar: "جارٍ الإضافة إلى قائمة الانتظار…",
  },

  // Checklist
  Checklist: { fa: "چک‌لیست", ar: "قائمة التحقق" },
  "{completed} of {total} complete": {
    fa: "{completed} از {total} انجام شد",
    ar: "اكتمل {completed} من {total}",
  },
  "Checklist completion": { fa: "پیشرفت چک‌لیست", ar: "إنجاز قائمة التحقق" },
  "Mark “{item}” as incomplete": {
    fa: "علامت‌گذاری «{item}» به‌عنوان انجام‌نشده",
    ar: "تحديد «{item}» كغير مكتمل",
  },
  "Mark “{item}” as complete": {
    fa: "علامت‌گذاری «{item}» به‌عنوان انجام‌شده",
    ar: "تحديد «{item}» كمكتمل",
  },
  "Complete item": { fa: "انجام مورد", ar: "إكمال العنصر" },

  // AI strip
  "AI Assistant": { fa: "دستیار هوش مصنوعی", ar: "المساعد الذكي" },
  "Analysing this task…": {
    fa: "در حال بررسی این کار…",
    ar: "جارٍ تحليل هذه المهمة…",
  },
  "Ask anything about this task": {
    fa: "هر چیزی درباره این کار بپرسید",
    ar: "اسأل أي شيء عن هذه المهمة",
  },
  "Get help breaking it down, drafting updates, or finding related context.": {
    fa: "برای خرد کردن کار، نوشتن به‌روزرسانی یا یافتن زمینه مرتبط کمک بگیرید.",
    ar: "احصل على مساعدة في تقسيمها أو صياغة التحديثات أو إيجاد السياق ذي الصلة.",
  },
  "Ask about this task…": {
    fa: "درباره این کار بپرسید…",
    ar: "اسأل عن هذه المهمة…",
  },
  "Assigned with AI": {
    fa: "با هوش مصنوعی واگذار شد",
    ar: "تم الإسناد بالذكاء الاصطناعي",
  },
  "Auto-assign failed": {
    fa: "واگذاری خودکار انجام نشد",
    ar: "فشل الإسناد التلقائي",
  },
  "Linear access expired. Reconnect Linear to use auto-assign.": {
    fa: "دسترسی Linear منقضی شده است. برای واگذاری خودکار، Linear را دوباره وصل کنید.",
    ar: "انتهت صلاحية الوصول إلى Linear. أعد ربطه لاستخدام الإسناد التلقائي.",
  },
  "Jira access expired. Reconnect Jira to use auto-assign.": {
    fa: "دسترسی Jira منقضی شده است. برای واگذاری خودکار، Jira را دوباره وصل کنید.",
    ar: "انتهت صلاحية الوصول إلى Jira. أعد ربطه لاستخدام الإسناد التلقائي.",
  },
  "Linear agent is required. Ask your admin to enable it.": {
    fa: "عامل Linear لازم است. از مدیر خود بخواهید آن را فعال کند.",
    ar: "وكيل Linear مطلوب. اطلب من المسؤول تفعيله.",
  },
  "Updated {time}": { fa: "به‌روزرسانی {time}", ar: "حُدّث {time}" },
  "Synced {time}": { fa: "همگام‌شده {time}", ar: "زُومن {time}" },
  "Finding someone…": {
    fa: "در حال یافتن فرد مناسب…",
    ar: "جارٍ البحث عن شخص…",
  },
  "Auto assign": { fa: "واگذاری خودکار", ar: "إسناد تلقائي" },

  // External task actions
  "Opening…": { fa: "در حال باز کردن…", ar: "جارٍ الفتح…" },
  "Open failed": { fa: "باز نشد", ar: "فشل الفتح" },
  "Could not open the external task URL": {
    fa: "نشانی کار خارجی باز نشد",
    ar: "تعذّر فتح رابط المهمة الخارجية",
  },
  Opened: { fa: "باز شد", ar: "تم الفتح" },
  "Copy failed": { fa: "کپی انجام نشد", ar: "فشل النسخ" },
  "Could not copy the task key": {
    fa: "کلید کار کپی نشد",
    ar: "تعذّر نسخ مفتاح المهمة",
  },
  "Could not load task details": {
    fa: "جزئیات کار بارگذاری نشد",
    ar: "تعذّر تحميل تفاصيل المهمة",
  },
  "Please try again.": {
    fa: "دوباره امتحان کنید.",
    ar: "يُرجى المحاولة مرة أخرى.",
  },
  "Copy key": { fa: "کپی کلید", ar: "نسخ المفتاح" },
  "Copying…": { fa: "در حال کپی…", ar: "جارٍ النسخ…" },
  "Copy task key": { fa: "کپی کلید کار", ar: "نسخ مفتاح المهمة" },
  "Open in Linear": { fa: "باز کردن در Linear", ar: "فتح في Linear" },
  "Open in Jira": { fa: "باز کردن در Jira", ar: "فتح في Jira" },
  "Open task": { fa: "باز کردن کار", ar: "فتح المهمة" },

  // Description editor
  "Heading 2": { fa: "عنوان ۲", ar: "عنوان 2" },
  "Heading 3": { fa: "عنوان ۳", ar: "عنوان 3" },
  "Bulleted list": { fa: "فهرست نقطه‌ای", ar: "قائمة نقطية" },
  "Numbered list": { fa: "فهرست شماره‌دار", ar: "قائمة مرقّمة" },
  Quote: { fa: "نقل‌قول", ar: "اقتباس" },
  Code: { fa: "کد", ar: "رمز برمجي" },
  Divider: { fa: "جداکننده", ar: "فاصل" },
  "Bold (⌘B)": { fa: "پررنگ (⌘B)", ar: "عريض (⌘B)" },
  "Italic (⌘I)": { fa: "مورب (⌘I)", ar: "مائل (⌘I)" },
  "Underline (⌘U)": { fa: "زیرخط (⌘U)", ar: "تسطير (⌘U)" },
  Strikethrough: { fa: "خط‌خورده", ar: "يتوسطه خط" },
  "Inline code (⌘E)": { fa: "کد درون‌خطی (⌘E)", ar: "رمز ضمن السطر (⌘E)" },
  Format: { fa: "قالب‌بندی", ar: "تنسيق" },
  "Task description": { fa: "توضیحات کار", ar: "وصف المهمة" },
  "Add a description…": { fa: "توضیحی اضافه کنید…", ar: "أضف وصفًا…" },

  // Blocker escalation
  "Failed to prepare blocker escalation": {
    fa: "آماده‌سازی پیگیری مانع انجام نشد",
    ar: "فشل تحضير تصعيد العائق",
  },
  "Missing pending ticket preview": {
    fa: "پیش‌نمایش تیکت در انتظار پیدا نشد",
    ar: "معاينة التذكرة المعلّقة مفقودة",
  },
  "Failed to create ticket": {
    fa: "ایجاد تیکت انجام نشد",
    ar: "فشل إنشاء التذكرة",
  },
  "Missing escalation session": {
    fa: "جلسه پیگیری پیدا نشد",
    ar: "جلسة التصعيد مفقودة",
  },
  "Failed to prepare Slack message": {
    fa: "آماده‌سازی پیام Slack انجام نشد",
    ar: "فشل تحضير رسالة Slack",
  },
  "Missing Slack suggestion": {
    fa: "پیشنهاد Slack پیدا نشد",
    ar: "اقتراح Slack مفقود",
  },
  "Failed to send Slack message": {
    fa: "ارسال پیام Slack انجام نشد",
    ar: "فشل إرسال رسالة Slack",
  },

  // Suggestions and action items
  "Possible duplicate of": { fa: "احتمالاً تکراری است با", ar: "تكرار محتمل لـ" },
  "({percent}% match)": { fa: "(٪{percent} شباهت)", ar: "(تطابق {percent}٪)" },
  "Update existing": { fa: "به‌روزرسانی مورد موجود", ar: "تحديث الموجود" },
  "Create anyway": { fa: "در هر حال ایجاد کن", ar: "إنشاء على أي حال" },
  "Dismiss connector reminder": {
    fa: "بستن یادآور اتصال",
    ar: "إغلاق تذكير الموصل",
  },
  "Your organization sends approved action items to {provider}. Connect {provider} in Settings to sync them there instead of Collabute.":
    {
      fa: "سازمان شما اقدام‌های تأییدشده را به {provider} می‌فرستد. {provider} را در تنظیمات وصل کنید تا به‌جای Collabute آنجا همگام شوند.",
      ar: "ترسل مؤسستك الإجراءات المعتمدة إلى {provider}. اربط {provider} من الإعدادات لمزامنتها هناك بدلًا من Collabute.",
    },
  "Updated suggestion payload missing": {
    fa: "داده پیشنهاد به‌روزشده نرسید",
    ar: "بيانات الاقتراح المحدّث مفقودة",
  },
  "Failed to reject suggestion": {
    fa: "رد پیشنهاد انجام نشد",
    ar: "فشل رفض الاقتراح",
  },
  "Loading action items": {
    fa: "در حال بارگذاری اقدام‌ها",
    ar: "جارٍ تحميل الإجراءات",
  },
  "Couldn't load action items.": {
    fa: "اقدام‌ها بارگذاری نشدند.",
    ar: "تعذّر تحميل الإجراءات.",
  },
  "All caught": { fa: "همه‌چیز", ar: "لقد أنجزت" },
  "up.": { fa: "مرتب است.", ar: "كل شيء." },
  "When a meeting or thread turns up something to do, it lands here for you to approve.":
    {
      fa: "وقتی از یک جلسه یا گفتگو کاری درمی‌آید، برای تأیید شما اینجا می‌آید.",
      ar: "عندما يظهر عمل من اجتماع أو محادثة، يصل إلى هنا لتوافق عليه.",
    },
  "To review": { fa: "برای بازبینی", ar: "للمراجعة" },
  "Drafted by Collabute": { fa: "پیش‌نویس از Collabute", ar: "صاغه Collabute" },
  "Edit suggestion": { fa: "ویرایش پیشنهاد", ar: "تعديل الاقتراح" },
  "Adjust the draft before creating the task.": {
    fa: "پیش از ایجاد کار، پیش‌نویس را تنظیم کنید.",
    ar: "عدّل المسودة قبل إنشاء المهمة.",
  },
  "AI edit": { fa: "ویرایش با هوش مصنوعی", ar: "تعديل بالذكاء الاصطناعي" },
  "Tell AI what to change": {
    fa: "به هوش مصنوعی بگویید چه تغییر کند",
    ar: "أخبر الذكاء الاصطناعي بما يجب تغييره",
  },
  "The suggestion stays pending. You can review it again before approving.": {
    fa: "پیشنهاد در انتظار می‌ماند. پیش از تأیید می‌توانید دوباره بازبینی‌اش کنید.",
    ar: "يبقى الاقتراح معلّقًا. يمكنك مراجعته مجددًا قبل الموافقة.",
  },
  "Save & approve": { fa: "ذخیره و تأیید", ar: "حفظ والموافقة" },
  "No assignees match your search.": {
    fa: "مسئولی با جستجوی شما جور نیست.",
    ar: "لا يوجد مسؤولون يطابقون بحثك.",
  },
  "No assignees found.": {
    fa: "مسئولی پیدا نشد.",
    ar: "لم يتم العثور على مسؤولين.",
  },
  "Search assignees...": { fa: "جستجوی مسئولان...", ar: "البحث عن مسؤولين..." },
  "Applying your prompt": {
    fa: "در حال اعمال درخواست شما",
    ar: "جارٍ تطبيق طلبك",
  },
  "Context from meeting": { fa: "زمینه از جلسه", ar: "سياق من الاجتماع" },
  "View in transcript": { fa: "مشاهده در رونوشت", ar: "عرض في النص" },
  "Proposed changes": { fa: "تغییرات پیشنهادی", ar: "التغييرات المقترحة" },
  "Related items": { fa: "موارد مرتبط", ar: "عناصر ذات صلة" },
  "Finding best match": {
    fa: "در حال یافتن بهترین گزینه",
    ar: "جارٍ إيجاد أفضل تطابق",
  },
  "Suggested assignees": { fa: "مسئولان پیشنهادی", ar: "المسؤولون المقترحون" },
});
