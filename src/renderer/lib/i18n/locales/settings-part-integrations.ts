import { defineTranslations } from "@shared/i18n/translate";

export default defineTranslations({
  // Roles
  Member: { fa: "عضو", ar: "عضو" },
  PM: { fa: "مدیر محصول", ar: "مدير المنتج" },
  Admin: { fa: "مدیر", ar: "مسؤول" },
  Owner: { fa: "مالک", ar: "المالك" },
  "Who can use": {
    fa: "چه کسانی می‌توانند استفاده کنند",
    ar: "من يمكنه الاستخدام",
  },

  // Relative time
  "just now": { fa: "همین الان", ar: "الآن" },
  "{count}m ago": { fa: "{count} دقیقه پیش", ar: "منذ {count} دقيقة" },
  "{count}h ago": { fa: "{count} ساعت پیش", ar: "منذ {count} ساعة" },
  "{count}d ago": { fa: "{count} روز پیش", ar: "منذ {count} يوم" },
  "Expires {when}": { fa: "انقضا: {when}", ar: "ينتهي: {when}" },

  // Connection errors
  "This Microsoft account has no accessible Outlook calendar. Reconnect with the account that owns the calendar.":
    {
      fa: "این حساب Microsoft هیچ تقویم Outlook قابل‌دسترسی ندارد. با حسابی که صاحب تقویم است دوباره وصل شوید.",
      ar: "لا يملك حساب Microsoft هذا تقويم Outlook يمكن الوصول إليه. أعد الربط باستخدام الحساب المالك للتقويم.",
    },
  "{provider} connection failed": {
    fa: "اتصال {provider} ناموفق بود",
    ar: "فشل الاتصال بـ {provider}",
  },
  "{provider} linking failed": {
    fa: "اتصال {provider} ناموفق بود",
    ar: "فشل ربط {provider}",
  },
  "{provider} could not be connected. Please try again.": {
    fa: "اتصال به {provider} برقرار نشد. لطفاً دوباره امتحان کنید.",
    ar: "تعذّر ربط {provider}. يُرجى المحاولة مرة أخرى.",
  },
  "Connection failed": { fa: "اتصال ناموفق بود", ar: "فشل الاتصال" },
  "Failed to connect": { fa: "اتصال برقرار نشد", ar: "تعذّر الاتصال" },
  "Failed to connect {provider}": {
    fa: "اتصال به {provider} برقرار نشد",
    ar: "تعذّر ربط {provider}",
  },
  "Failed to disconnect": { fa: "قطع اتصال انجام نشد", ar: "تعذّر قطع الاتصال" },
  "Failed to disconnect {provider}": {
    fa: "قطع اتصال {provider} انجام نشد",
    ar: "تعذّر فصل {provider}",
  },
  "Couldn't disconnect {provider}": {
    fa: "قطع اتصال {provider} ممکن نشد",
    ar: "تعذّر فصل {provider}",
  },
  "Failed to update": { fa: "به‌روزرسانی انجام نشد", ar: "تعذّر التحديث" },
  "Failed to load teams": {
    fa: "بارگذاری تیم‌ها انجام نشد",
    ar: "تعذّر تحميل الفرق",
  },
  "Couldn't check the connection": {
    fa: "بررسی اتصال ممکن نشد",
    ar: "تعذّر التحقق من الاتصال",
  },
  "Needs attention · {error}": {
    fa: "نیاز به بررسی · {error}",
    ar: "يحتاج إلى مراجعة · {error}",
  },

  // Coding agents
  "Default agent": { fa: "عامل پیش‌فرض", ar: "الوكيل الافتراضي" },
  "Default agent · {account}": {
    fa: "عامل پیش‌فرض · {account}",
    ar: "الوكيل الافتراضي · {account}",
  },
  "Replace key": { fa: "جایگزینی کلید", ar: "استبدال المفتاح" },
  "Usage is billed on your {provider} account.": {
    fa: "هزینهٔ استفاده از حساب {provider} شما کسر می‌شود.",
    ar: "تُحتسب تكلفة الاستخدام على حسابك في {provider}.",
  },
  "Disconnect {provider}? Implement can't launch {provider} runs until someone connects a key again. Runs in progress keep going.":
    {
      fa: "اتصال {provider} قطع شود؟ تا وقتی کسی دوباره کلیدی وصل نکند، پیاده‌سازی نمی‌تواند اجرای {provider} را شروع کند. اجراهای در حال انجام ادامه پیدا می‌کنند.",
      ar: "هل تريد فصل {provider}؟ لن تتمكن ميزة التنفيذ من بدء عمليات {provider} حتى يربط أحدهم مفتاحًا مجددًا. ستستمر العمليات الجارية.",
    },
  "Disconnect {provider}": { fa: "قطع اتصال {provider}", ar: "فصل {provider}" },
  // CODING_AGENT_SETUP[...].requirement (src/shared/lib/implementation.ts), translated at the call site
  "Cursor opens the PR through its own GitHub app, so that app needs access to the repository.":
    {
      fa: "Cursor درخواست PR را با اپ GitHub خودش باز می‌کند، بنابراین آن اپ باید به مخزن دسترسی داشته باشد.",
      ar: "يفتح Cursor طلب السحب عبر تطبيقه الخاص على GitHub، لذا يحتاج هذا التطبيق إلى صلاحية الوصول إلى المستودع.",
    },
  "Tembo only works on repositories you've enabled in Tembo.": {
    fa: "Tembo فقط روی مخزن‌هایی کار می‌کند که در Tembo فعال کرده‌اید.",
    ar: "يعمل Tembo فقط على المستودعات التي فعّلتها فيه.",
  },

  // Access / plan gates
  "Ask your admin to connect": {
    fa: "از مدیرتان بخواهید وصل کند",
    ar: "اطلب من المسؤول إجراء الربط",
  },
  "Upgrade to {plan} to unlock premium connectors": {
    fa: "برای باز شدن اتصال‌های ویژه، به {plan} ارتقا دهید",
    ar: "قم بالترقية إلى {plan} لفتح الموصلات المميزة",
  },
  "Your plan could not be verified. Check your connection and try again.": {
    fa: "طرح شما تأیید نشد. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.",
    ar: "تعذّر التحقق من خطتك. تحقق من اتصالك وحاول مرة أخرى.",
  },
  "Disconnect Jira first to use Linear": {
    fa: "برای استفاده از Linear، ابتدا اتصال Jira را قطع کنید",
    ar: "افصل Jira أولًا لاستخدام Linear",
  },
  "Disconnect Linear first to use Jira": {
    fa: "برای استفاده از Jira، ابتدا اتصال Linear را قطع کنید",
    ar: "افصل Linear أولًا لاستخدام Jira",
  },
  "Upgrade to import notes into the company brain": {
    fa: "برای وارد کردن یادداشت‌ها به مغز شرکت، ارتقا دهید",
    ar: "قم بالترقية لاستيراد الملاحظات إلى عقل الشركة",
  },

  // Categories and tiles
  Calendars: { fa: "تقویم‌ها", ar: "التقويمات" },
  "Read upcoming calendar events for reminders": {
    fa: "خواندن رویدادهای پیش‌رو در تقویم برای یادآوری",
    ar: "قراءة أحداث التقويم القادمة للتذكيرات",
  },
  "Read and write Outlook calendar events": {
    fa: "خواندن و نوشتن رویدادهای تقویم Outlook",
    ar: "قراءة أحداث تقويم Outlook وكتابتها",
  },
  "Task Management": { fa: "مدیریت کارها", ar: "إدارة المهام" },
  "Sync tasks and create issues from meetings": {
    fa: "همگام‌سازی کارها و ساخت تیکت از جلسه‌ها",
    ar: "مزامنة المهام وإنشاء التذاكر من الاجتماعات",
  },
  "Turn meeting action items into Jira issues": {
    fa: "اقدام‌های جلسه را به تیکت‌های Jira تبدیل کنید",
    ar: "حوّل بنود العمل في الاجتماعات إلى تذاكر Jira",
  },
  Infrastructure: { fa: "زیرساخت", ar: "البنية التحتية" },
  "Bring deployment context into your meetings": {
    fa: "اطلاعات استقرار را به جلسه‌هایتان بیاورید",
    ar: "أضف سياق عمليات النشر إلى اجتماعاتك",
  },
  "Read repos, issues, PRs, and Actions from the Collabute GitHub App": {
    fa: "خواندن مخزن‌ها، ایشوها، PRها و Actions با اپ Collabute در GitHub",
    ar: "قراءة المستودعات والمشكلات وطلبات السحب وActions عبر تطبيق Collabute على GitHub",
  },
  "Coding agents": { fa: "عامل‌های کدنویسی", ar: "وكلاء البرمجة" },
  "Launch Cloud Agents with a BYO API key. Billed on your Cursor account.": {
    fa: "Cloud Agents را با کلید API خودتان اجرا کنید. هزینه از حساب Cursor شما کسر می‌شود.",
    ar: "شغّل Cloud Agents باستخدام مفتاح API الخاص بك. تُحتسب التكلفة على حسابك في Cursor.",
  },
  "Launch Tembo tasks with a BYO API key. Billed on your Tembo account.": {
    fa: "کارهای Tembo را با کلید API خودتان اجرا کنید. هزینه از حساب Tembo شما کسر می‌شود.",
    ar: "شغّل مهام Tembo باستخدام مفتاح API الخاص بك. تُحتسب التكلفة على حسابك في Tembo.",
  },
  "Launch Devin sessions with a service-user API key. Billed on your Devin account.":
    {
      fa: "جلسه‌های Devin را با کلید API یک service user اجرا کنید. هزینه از حساب Devin شما کسر می‌شود.",
      ar: "شغّل جلسات Devin باستخدام مفتاح API الخاص بـ service user. تُحتسب التكلفة على حسابك في Devin.",
    },
  Communication: { fa: "ارتباطات", ar: "التواصل" },
  "Share meeting outcomes with your team": {
    fa: "نتیجهٔ جلسه‌ها را با تیمتان به اشتراک بگذارید",
    ar: "شارك نتائج الاجتماعات مع فريقك",
  },
  "Keep everyone aligned after each meeting": {
    fa: "بعد از هر جلسه، همه را هماهنگ نگه دارید",
    ar: "أبقِ الجميع على اطلاع بعد كل اجتماع",
  },
  Analytics: { fa: "تحلیل‌ها", ar: "التحليلات" },
  "Dashboards, insights, and analytics for AI chat": {
    fa: "داشبوردها، بینش‌ها و تحلیل‌ها برای گفت‌وگو با هوش مصنوعی",
    ar: "لوحات المعلومات والرؤى والتحليلات لمحادثة الذكاء الاصطناعي",
  },
  "Docs & Knowledge": { fa: "اسناد و دانش", ar: "المستندات والمعرفة" },
  "Let the AI read and update your Notion pages": {
    fa: "به هوش مصنوعی اجازه دهید صفحه‌های Notion شما را بخواند و به‌روز کند",
    ar: "اسمح للذكاء الاصطناعي بقراءة صفحات Notion وتحديثها",
  },
  "Import your Granola meeting notes into the company brain": {
    fa: "یادداشت‌های جلسهٔ Granola را به مغز شرکت وارد کنید",
    ar: "استورد ملاحظات اجتماعاتك من Granola إلى عقل الشركة",
  },

  // Manage dialogs
  "Danger zone": { fa: "منطقهٔ خطر", ar: "منطقة الخطر" },
  Disconnect: { fa: "قطع اتصال", ar: "قطع الاتصال" },
  "Disconnecting…": { fa: "در حال قطع اتصال…", ar: "جارٍ قطع الاتصال…" },
  "Connected as {email}": { fa: "متصل با {email}", ar: "متصل باسم {email}" },
  "Installed on {name}": { fa: "نصب‌شده روی {name}", ar: "مثبّت على {name}" },
  "Workspace: {name}": { fa: "فضای کاری: {name}", ar: "مساحة العمل: {name}" },
  "Tenant: {name}": { fa: "سازمان: {name}", ar: "المؤسسة: {name}" },
  "Monitored channels": { fa: "کانال‌های تحت نظر", ar: "القنوات المُراقَبة" },
  "Not synced yet": { fa: "هنوز همگام‌سازی نشده", ar: "لم تتم المزامنة بعد" },
  "Sync queued — tasks will refresh shortly": {
    fa: "همگام‌سازی در صف قرار گرفت — کارها به‌زودی به‌روز می‌شوند",
    ar: "أُضيفت المزامنة إلى قائمة الانتظار — سيتم تحديث المهام قريبًا",
  },
  "Sync failed": { fa: "همگام‌سازی ناموفق بود", ar: "فشلت المزامنة" },
  Change: { fa: "تغییر", ar: "تغيير" },
  "Default team": { fa: "تیم پیش‌فرض", ar: "الفريق الافتراضي" },
  "Selected team": { fa: "تیم انتخاب‌شده", ar: "الفريق المحدد" },
  "Loading teams…": { fa: "در حال بارگذاری تیم‌ها…", ar: "جارٍ تحميل الفرق…" },
  "Select a team…": { fa: "یک تیم انتخاب کنید…", ar: "اختر فريقًا…" },
  "Linear default team saved": {
    fa: "تیم پیش‌فرض Linear ذخیره شد",
    ar: "تم حفظ فريق Linear الافتراضي",
  },
  "Couldn't save default team: {error}": {
    fa: "ذخیرهٔ تیم پیش‌فرض ممکن نشد: {error}",
    ar: "تعذّر حفظ الفريق الافتراضي: {error}",
  },
  "Ask your admin to select a default team": {
    fa: "از مدیرتان بخواهید تیم پیش‌فرض را انتخاب کند",
    ar: "اطلب من المسؤول اختيار فريق افتراضي",
  },
  "No teams found in your Linear workspace": {
    fa: "هیچ تیمی در فضای کاری Linear شما پیدا نشد",
    ar: "لم يتم العثور على فرق في مساحة عمل Linear",
  },
  "Default project": { fa: "پروژهٔ پیش‌فرض", ar: "المشروع الافتراضي" },
  "Selected project": { fa: "پروژهٔ انتخاب‌شده", ar: "المشروع المحدد" },
  "Loading projects…": {
    fa: "در حال بارگذاری پروژه‌ها…",
    ar: "جارٍ تحميل المشاريع…",
  },
  "Failed to load projects": {
    fa: "بارگذاری پروژه‌ها انجام نشد",
    ar: "تعذّر تحميل المشاريع",
  },
  "Select a project…": { fa: "یک پروژه انتخاب کنید…", ar: "اختر مشروعًا…" },
  "Ask your admin to select a default project": {
    fa: "از مدیرتان بخواهید پروژهٔ پیش‌فرض را انتخاب کند",
    ar: "اطلب من المسؤول اختيار مشروع افتراضي",
  },
  "No projects found in your Jira site": {
    fa: "هیچ پروژه‌ای در سایت Jira شما پیدا نشد",
    ar: "لم يتم العثور على مشاريع في موقع Jira",
  },
  "Default PostHog project updated": {
    fa: "پروژهٔ پیش‌فرض PostHog به‌روز شد",
    ar: "تم تحديث مشروع PostHog الافتراضي",
  },
  "Failed to update the default PostHog project": {
    fa: "به‌روزرسانی پروژهٔ پیش‌فرض PostHog انجام نشد",
    ar: "تعذّر تحديث مشروع PostHog الافتراضي",
  },
  "No projects found in the connected PostHog account": {
    fa: "هیچ پروژه‌ای در حساب PostHog متصل پیدا نشد",
    ar: "لم يتم العثور على مشاريع في حساب PostHog المتصل",
  },
  "The AI assistant can read repositories, issues, pull requests, files, and Actions. Pull request writes stay with your coding agent.":
    {
      fa: "دستیار هوش مصنوعی می‌تواند مخزن‌ها، ایشوها، pull requestها، فایل‌ها و Actions را بخواند. ساختن و تغییر pull requestها بر عهدهٔ عامل کدنویسی شماست.",
      ar: "يمكن للمساعد الذكي قراءة المستودعات والمشكلات وطلبات السحب والملفات وActions. أما الكتابة في طلبات السحب فتبقى لوكيل البرمجة لديك.",
    },
  "The AI assistant can search, read, and (with your confirmation) create or update pages the connected Notion account shared with Collabute. This connection is personal to you.":
    {
      fa: "دستیار هوش مصنوعی می‌تواند صفحه‌هایی را که حساب Notion متصل با Collabute به اشتراک گذاشته جستجو کند و بخواند، و (با تأیید شما) بسازد یا به‌روز کند. این اتصال فقط مخصوص شماست.",
      ar: "يمكن للمساعد الذكي البحث في الصفحات التي شاركها حساب Notion المتصل مع Collabute وقراءتها، وإنشاؤها أو تحديثها (بعد تأكيدك). هذا الاتصال خاص بك.",
    },
  "Loading integration status…": {
    fa: "در حال بارگذاری وضعیت اتصال‌ها…",
    ar: "جارٍ تحميل حالة التكاملات…",
  },
});
