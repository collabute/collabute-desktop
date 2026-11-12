import { defineTranslations } from "@shared/i18n/translate";

/** App shell: sidebar, headers, banners, home views, and shared UI primitives. */
export default defineTranslations({
  // Home (classic view)
  "Sprint Planning in 30 minutes": {
    fa: "برنامه‌ریزی اسپرینت تا ۳۰ دقیقه دیگر",
    ar: "تخطيط السباق بعد 30 دقيقة",
  },
  "4 action items from last sprint need review": {
    fa: "۴ اقدام از اسپرینت قبل نیاز به بازبینی دارد",
    ar: "4 إجراءات من السباق الماضي تحتاج إلى مراجعة",
  },
  "3 high-priority tickets need approval": {
    fa: "۳ تیکت با اولویت بالا نیاز به تأیید دارند",
    ar: "3 تذاكر عالية الأولوية تحتاج إلى موافقة",
  },
  "Recommended by AI from yesterday's standup": {
    fa: "پیشنهاد هوش مصنوعی از جلسه روزانه دیروز",
    ar: "موصى بها من الذكاء الاصطناعي من اجتماع الأمس",
  },
  "2 decisions made by CTO require context": {
    fa: "۲ تصمیم مدیر فنی نیاز به توضیح دارد",
    ar: "قراران من المدير التقني يحتاجان إلى سياق",
  },
  "Related to API architecture changes": {
    fa: "مرتبط با تغییرات معماری API",
    ar: "متعلقة بتغييرات بنية API",
  },
  "Prep me for meeting": { fa: "مرا برای جلسه آماده کن", ar: "جهّزني للاجتماع" },
  "Show tickets": { fa: "نمایش تیکت‌ها", ar: "عرض التذاكر" },
  "View decisions": { fa: "مشاهده تصمیم‌ها", ar: "عرض القرارات" },
  "Next meeting": { fa: "جلسه بعدی", ar: "الاجتماع التالي" },
  "Backend APIs": { fa: "APIهای بک‌اند", ar: "واجهات API الخلفية" },
  "Starting in 30 minutes": {
    fa: "شروع تا ۳۰ دقیقه دیگر",
    ar: "يبدأ بعد 30 دقيقة",
  },
  "Prep ready": { fa: "آمادگی حاضر است", ar: "التحضير جاهز" },
  "Pending approvals": { fa: "تأییدهای در انتظار", ar: "موافقات معلّقة" },
  "2 tickets": { fa: "۲ تیکت", ar: "تذكرتان" },
  "AI-recommended from meetings": {
    fa: "پیشنهاد هوش مصنوعی از جلسه‌ها",
    ar: "موصى بها من الاجتماعات",
  },
  "Review now": { fa: "بازبینی کنید", ar: "راجع الآن" },
  "Team decisions": { fa: "تصمیم‌های تیم", ar: "قرارات الفريق" },
  "3 new decisions": { fa: "۳ تصمیم جدید", ar: "3 قرارات جديدة" },
  "By CTO, requires context": {
    fa: "از مدیر فنی، نیاز به توضیح",
    ar: "من المدير التقني، يحتاج إلى سياق",
  },
  "View context": { fa: "مشاهده زمینه", ar: "عرض السياق" },
  there: { fa: "دوست من", ar: "صديقي" },
  "I’ve analyzed your schedule and context. Here’s what needs your attention:":
    {
      fa: "برنامه و زمینه کاری شما را بررسی کردم. این‌ها به توجه شما نیاز دارند:",
      ar: "حلّلت جدولك وسياقك. إليك ما يحتاج إلى انتباهك:",
    },
  "Good morning, {name}": { fa: "صبح بخیر، {name}", ar: "صباح الخير، {name}" },
  "Good afternoon, {name}": {
    fa: "عصر بخیر، {name}",
    ar: "مساء الخير، {name}",
  },
  "Good evening, {name}": { fa: "شب بخیر، {name}", ar: "مساء الخير، {name}" },

  // Updates
  "After your recording ends": {
    fa: "پس از پایان ضبط",
    ar: "بعد انتهاء التسجيل",
  },
  "New version": { fa: "نسخه جدید", ar: "إصدار جديد" },
  "{speed}/s": { fa: "{speed}/ثانیه", ar: "{speed}/ث" },
  "Starting…": { fa: "در حال شروع…", ar: "جارٍ البدء…" },
  "{percent}%": { fa: "٪{percent}", ar: "{percent}٪" },
  "Restarting…": { fa: "در حال راه‌اندازی دوباره…", ar: "جارٍ إعادة التشغيل…" },
  Restart: { fa: "راه‌اندازی دوباره", ar: "إعادة التشغيل" },
  "Update failed": { fa: "به‌روزرسانی انجام نشد", ar: "فشل التحديث" },
  "Checking…": { fa: "در حال بررسی…", ar: "جارٍ التحقق…" },
  "Check for updates": { fa: "بررسی به‌روزرسانی", ar: "التحقق من التحديثات" },
  "v{version} · {status}": {
    fa: "نسخه {version} · {status}",
    ar: "الإصدار {version} · {status}",
  },

  // Connection
  "{title}. {detail}": { fa: "{title}. {detail}", ar: "{title}. {detail}" },
  "No internet connection": {
    fa: "اتصال اینترنت برقرار نیست",
    ar: "لا يوجد اتصال بالإنترنت",
  },
  "Check your network. We’ll reconnect automatically, or you can retry now.": {
    fa: "شبکه خود را بررسی کنید. خودکار دوباره وصل می‌شویم، یا همین حالا دوباره امتحان کنید.",
    ar: "تحقق من شبكتك. سنعيد الاتصال تلقائيًا، أو يمكنك إعادة المحاولة الآن.",
  },
  "Reconnecting…": { fa: "در حال اتصال دوباره…", ar: "جارٍ إعادة الاتصال…" },
  "Trying to reconnect…": {
    fa: "در حال تلاش برای اتصال دوباره…",
    ar: "جارٍ محاولة إعادة الاتصال…",
  },
  "Back online": { fa: "دوباره آنلاین شدید", ar: "عاد الاتصال" },
  "Connection interrupted. Reconnecting…": {
    fa: "اتصال قطع شد. در حال اتصال دوباره…",
    ar: "انقطع الاتصال. جارٍ إعادة الاتصال…",
  },
  "Configuration mismatch: {product} is connected to {origin}": {
    fa: "ناهماهنگی پیکربندی: {product} به {origin} وصل است",
    ar: "عدم تطابق في الإعداد: {product} متصل بـ {origin}",
  },
  "{label} MISMATCH": { fa: "ناهماهنگی {label}", ar: "عدم تطابق {label}" },

  // Sidebar
  Home: { fa: "خانه", ar: "الرئيسية" },
  Documents: { fa: "اسناد", ar: "المستندات" },
  Calendar: { fa: "تقویم", ar: "التقويم" },
  Main: { fa: "اصلی", ar: "الرئيسية" },
  Inbox: { fa: "صندوق ورودی", ar: "البريد الوارد" },
  "Inbox, {count} unread": {
    fa: "صندوق ورودی، {count} خوانده‌نشده",
    ar: "البريد الوارد، {count} غير مقروءة",
  },
  Folders: { fa: "پوشه‌ها", ar: "المجلدات" },
  "New folder": { fa: "پوشه جدید", ar: "مجلد جديد" },
  "Use folders to organize your meetings.": {
    fa: "با پوشه‌ها جلسه‌هایتان را مرتب کنید.",
    ar: "استخدم المجلدات لتنظيم اجتماعاتك.",
  },
  "No folders yet": { fa: "هنوز پوشه‌ای نیست", ar: "لا توجد مجلدات بعد" },
  "Add folder": { fa: "افزودن پوشه", ar: "إضافة مجلد" },
  "Getting started": { fa: "شروع کار", ar: "البدء" },
  "Dismiss getting started": { fa: "بستن شروع کار", ar: "إغلاق البدء" },
  "Enable audio permissions": {
    fa: "فعال کردن مجوزهای صدا",
    ar: "تفعيل أذونات الصوت",
  },
  "Set up connectors": { fa: "راه‌اندازی اتصال‌ها", ar: "إعداد الموصلات" },
  "Connect MCP to your tools": {
    fa: "اتصال MCP به ابزارهایتان",
    ar: "ربط MCP بأدواتك",
  },
  "Create your first task with AI": {
    fa: "اولین کارتان را با هوش مصنوعی بسازید",
    ar: "أنشئ مهمتك الأولى بالذكاء الاصطناعي",
  },
  "Invite your teammate": { fa: "از هم‌تیمی‌تان دعوت کنید", ar: "ادعُ زميلك" },
  Upgrade: { fa: "ارتقا", ar: "ترقية" },
  "Free plan": { fa: "طرح رایگان", ar: "الخطة المجانية" },
  "{plan} Plan": { fa: "طرح {plan}", ar: "خطة {plan}" },
  "{plan} required for current team size": {
    fa: "برای اندازه فعلی تیم {plan} لازم است",
    ar: "{plan} مطلوبة لحجم الفريق الحالي",
  },
  "AI credits": { fa: "اعتبار هوش مصنوعی", ar: "أرصدة الذكاء الاصطناعي" },
  "credits remaining today": {
    fa: "اعتبار باقی‌مانده امروز",
    ar: "رصيد متبقٍّ اليوم",
  },
  "Invite team to refill": {
    fa: "برای شارژ دوباره تیم را دعوت کنید",
    ar: "ادعُ فريقك لإعادة التعبئة",
  },
  "Current meeting": { fa: "جلسه جاری", ar: "الاجتماع الحالي" },
  Paused: { fa: "متوقف موقت", ar: "متوقف مؤقتًا" },
  Starting: { fa: "در حال شروع", ar: "جارٍ البدء" },
  Reconnecting: { fa: "در حال اتصال دوباره", ar: "جارٍ إعادة الاتصال" },
  "Not saving": { fa: "ذخیره نمی‌شود", ar: "لا يتم الحفظ" },
  Stopping: { fa: "در حال توقف", ar: "جارٍ الإيقاف" },
  "Pause recording": { fa: "توقف موقت ضبط", ar: "إيقاف التسجيل مؤقتًا" },
  "Resume recording": { fa: "ادامه ضبط", ar: "استئناف التسجيل" },
  "View current": { fa: "مشاهده جاری", ar: "عرض الحالي" },
  "{name} · {plan}. Switch account": {
    fa: "{name} · {plan}. تغییر حساب",
    ar: "{name} · {plan}. تبديل الحساب",
  },
  "Finish recording before switching accounts.": {
    fa: "پیش از تغییر حساب، ضبط را تمام کنید.",
    ar: "أنهِ التسجيل قبل تبديل الحسابات.",
  },
  "Finish recording before adding another account.": {
    fa: "پیش از افزودن حساب دیگر، ضبط را تمام کنید.",
    ar: "أنهِ التسجيل قبل إضافة حساب آخر.",
  },
  Support: { fa: "پشتیبانی", ar: "الدعم" },
  "Back to home": { fa: "بازگشت به خانه", ar: "العودة إلى الرئيسية" },
  "Go to home": { fa: "رفتن به خانه", ar: "الذهاب إلى الرئيسية" },
  "Keyboard shortcuts": {
    fa: "میان‌برهای صفحه‌کلید",
    ar: "اختصارات لوحة المفاتيح",
  },

  // Chats in sidebar
  "Start a new chat": { fa: "شروع گفتگوی جدید", ar: "بدء محادثة جديدة" },
  "New chat ({shortcut})": {
    fa: "گفتگوی جدید ({shortcut})",
    ar: "محادثة جديدة ({shortcut})",
  },
  "New chat": { fa: "گفتگوی جدید", ar: "محادثة جديدة" },
  "Recent chats": { fa: "گفتگوهای اخیر", ar: "المحادثات الأخيرة" },
  "No recent chats": { fa: "گفتگوی اخیری نیست", ar: "لا توجد محادثات حديثة" },
  "Untitled chat": { fa: "گفتگوی بدون عنوان", ar: "محادثة بلا عنوان" },
  "Updated {date}": { fa: "به‌روزشده {date}", ar: "حُدّثت {date}" },
  "Options for {title}": { fa: "گزینه‌های {title}", ar: "خيارات {title}" },
  "Open chat": { fa: "باز کردن گفتگو", ar: "فتح المحادثة" },
  "Title copied": { fa: "عنوان کپی شد", ar: "تم نسخ العنوان" },
  "Could not copy title. Try again.": {
    fa: "عنوان کپی نشد. دوباره امتحان کنید.",
    ar: "تعذّر نسخ العنوان. حاول مرة أخرى.",
  },
  "Copy title": { fa: "کپی عنوان", ar: "نسخ العنوان" },
  "Delete chat…": { fa: "حذف گفتگو…", ar: "حذف المحادثة…" },
  "Rename chat": { fa: "تغییر نام گفتگو", ar: "إعادة تسمية المحادثة" },
  "Chat title": { fa: "عنوان گفتگو", ar: "عنوان المحادثة" },
  "Couldn't rename this chat. Check your connection and try again.": {
    fa: "نام این گفتگو تغییر نکرد. اتصال خود را بررسی کنید و دوباره امتحان کنید.",
    ar: "تعذّرت إعادة تسمية هذه المحادثة. تحقّق من اتصالك وحاول مرة أخرى.",
  },
  "Meeting chat: {title}": {
    fa: "گفتگوی جلسه: {title}",
    ar: "محادثة الاجتماع: {title}",
  },
  "Your chat about {title} will be deleted. The meeting, its notes, and its transcript stay. This can't be undone.":
    {
      fa: "گفتگوی شما درباره {title} حذف می‌شود. خود جلسه، یادداشت‌ها و رونوشت آن باقی می‌مانند. این کار برگشت‌پذیر نیست.",
      ar: "سيتم حذف محادثتك حول {title}. يبقى الاجتماع وملاحظاته ونصّه. لا يمكن التراجع عن ذلك.",
    },
  "Delete chat?": { fa: "گفتگو حذف شود؟", ar: "حذف المحادثة؟" },
  "Delete chat": { fa: "حذف گفتگو", ar: "حذف المحادثة" },
  "{title} will be deleted, and Collabute will forget what it learned from this chat. This can't be undone.":
    {
      fa: "{title} حذف می‌شود و Collabute هر چه از این گفتگو یاد گرفته را فراموش می‌کند. این کار برگشت‌پذیر نیست.",
      ar: "سيتم حذف {title}، وسينسى Collabute ما تعلّمه من هذه المحادثة. لا يمكن التراجع عن ذلك.",
    },
  "Couldn't delete this chat. Check your connection and try again.": {
    fa: "این گفتگو حذف نشد. اتصال خود را بررسی کنید و دوباره امتحان کنید.",
    ar: "تعذّر حذف هذه المحادثة. تحقّق من اتصالك وحاول مرة أخرى.",
  },
  "Could not open meeting details. Please try again.": {
    fa: "جزئیات جلسه باز نشد. دوباره امتحان کنید.",
    ar: "تعذّر فتح تفاصيل الاجتماع. يُرجى المحاولة مرة أخرى.",
  },

  // Billing errors (lib/api)
  "No billing customer found. Subscribe first.": {
    fa: "حساب صورت‌حسابی پیدا نشد. ابتدا اشتراک بگیرید.",
    ar: "لم يتم العثور على عميل فوترة. اشترك أولًا.",
  },
  "Only organization admins can manage billing.": {
    fa: "فقط مدیران سازمان می‌توانند صورت‌حساب را مدیریت کنند.",
    ar: "يمكن لمسؤولي المؤسسة فقط إدارة الفوترة.",
  },

  // Keyboard shortcut descriptions
  "Focus the message box": {
    fa: "رفتن به کادر پیام",
    ar: "التركيز على مربع الرسالة",
  },
  "Open settings": { fa: "باز کردن تنظیمات", ar: "فتح الإعدادات" },
  "Go back": { fa: "بازگشت", ar: "رجوع" },

  // Sizes and files
  "{value} B": { fa: "{value} بایت", ar: "{value} بايت" },
  "{value} KB": { fa: "{value} کیلوبایت", ar: "{value} ك.ب" },
  "{value} MB": { fa: "{value} مگابایت", ar: "{value} م.ب" },
  "{value} GB": { fa: "{value} گیگابایت", ar: "{value} ج.ب" },
  "Failed to read file: {name}": {
    fa: "خواندن فایل انجام نشد: {name}",
    ar: "فشلت قراءة الملف: {name}",
  },
  Image: { fa: "تصویر", ar: "صورة" },
  Text: { fa: "متن", ar: "نص" },
  Audio: { fa: "صدا", ar: "صوت" },
  Document: { fa: "سند", ar: "مستند" },

  // External links
  "Open external link?": { fa: "پیوند خارجی باز شود؟", ar: "فتح رابط خارجي؟" },
  "You’re about to visit an external website.": {
    fa: "در حال رفتن به یک وب‌سایت خارجی هستید.",
    ar: "أنت على وشك زيارة موقع خارجي.",
  },
  "Copy link": { fa: "کپی پیوند", ar: "نسخ الرابط" },
  "Open link": { fa: "باز کردن پیوند", ar: "فتح الرابط" },

  // Command palette
  "List recent meetings": {
    fa: "فهرست جلسه‌های اخیر",
    ar: "عرض الاجتماعات الأخيرة",
  },
  "Filter: today, week, month, upcoming, past": {
    fa: "فیلتر: امروز، هفته، ماه، پیش‌رو، گذشته",
    ar: "التصفية: اليوم، الأسبوع، الشهر، القادمة، السابقة",
  },
  "Open a specific meeting": {
    fa: "باز کردن یک جلسه مشخص",
    ar: "فتح اجتماع محدد",
  },
  "Meeting ID to open": {
    fa: "شناسه جلسه برای باز کردن",
    ar: "معرّف الاجتماع لفتحه",
  },
  "Show upcoming calendar events": {
    fa: "نمایش رویدادهای پیش‌رو در تقویم",
    ar: "عرض أحداث التقويم القادمة",
  },
  "Start a new recording": { fa: "شروع ضبط جدید", ar: "بدء تسجيل جديد" },
  "List my tasks": { fa: "فهرست کارهای من", ar: "عرض مهامي" },
  "Filter: open, assigned, completed, overdue": {
    fa: "فیلتر: باز، واگذارشده، انجام‌شده، عقب‌افتاده",
    ar: "التصفية: مفتوحة، مُسندة، مكتملة، متأخرة",
  },
  "Create a new task": { fa: "ایجاد کار جدید", ar: "إنشاء مهمة جديدة" },
  "Quick alias for open tasks": {
    fa: "میان‌بر سریع برای کارهای باز",
    ar: "اختصار سريع للمهام المفتوحة",
  },
  "Show recent decisions": {
    fa: "نمایش تصمیم‌های اخیر",
    ar: "عرض القرارات الأخيرة",
  },
  Decisions: { fa: "تصمیم‌ها", ar: "القرارات" },
  "Filter by topic or keyword": {
    fa: "فیلتر بر اساس موضوع یا کلیدواژه",
    ar: "التصفية حسب الموضوع أو الكلمة المفتاحية",
  },
  "List active topics across meetings": {
    fa: "فهرست موضوع‌های فعال در جلسه‌ها",
    ar: "عرض الموضوعات النشطة عبر الاجتماعات",
  },
  "Show organizational memory insights": {
    fa: "نمایش بینش‌های حافظه سازمان",
    ar: "عرض رؤى ذاكرة المؤسسة",
  },
  "List my folders": { fa: "فهرست پوشه‌های من", ar: "عرض مجلداتي" },
  "Create or open a folder": {
    fa: "ایجاد یا باز کردن پوشه",
    ar: "إنشاء مجلد أو فتحه",
  },
  "Folder name": { fa: "نام پوشه", ar: "اسم المجلد" },
  "Search across meetings, tasks, decisions": {
    fa: "جستجو در جلسه‌ها، کارها و تصمیم‌ها",
    ar: "البحث في الاجتماعات والمهام والقرارات",
  },
  "Search query": { fa: "عبارت جستجو", ar: "عبارة البحث" },
  "Show or regenerate meeting summary": {
    fa: "نمایش یا تولید دوباره خلاصه جلسه",
    ar: "عرض ملخص الاجتماع أو إعادة إنشائه",
  },
  "Meeting Actions": { fa: "اقدام‌های جلسه", ar: "إجراءات الاجتماع" },
  "Show full transcript": { fa: "نمایش کامل رونوشت", ar: "عرض النص الكامل" },
  "Share meeting to Slack": {
    fa: "اشتراک جلسه در Slack",
    ar: "مشاركة الاجتماع على Slack",
  },
  "Regenerate AI summary": {
    fa: "تولید دوباره خلاصه هوش مصنوعی",
    ar: "إعادة إنشاء ملخص الذكاء الاصطناعي",
  },
  "Export meeting data": {
    fa: "خروجی گرفتن از داده‌های جلسه",
    ar: "تصدير بيانات الاجتماع",
  },
  "Ask a question about this meeting": {
    fa: "پرسیدن سؤال درباره این جلسه",
    ar: "اطرح سؤالًا عن هذا الاجتماع",
  },
  "Q&A": { fa: "پرسش و پاسخ", ar: "أسئلة وأجوبة" },
  "Your question": { fa: "پرسش شما", ar: "سؤالك" },
  "Get key discussion points": {
    fa: "نکات اصلی گفتگو",
    ar: "نقاط النقاش الرئيسية",
  },
  "List participants and their contributions": {
    fa: "فهرست شرکت‌کنندگان و نقش هر کدام",
    ar: "عرض المشاركين ومساهماتهم",
  },
  "Show meeting timeline with key moments": {
    fa: "نمایش خط زمانی جلسه با لحظه‌های مهم",
    ar: "عرض الخط الزمني للاجتماع مع اللحظات المهمة",
  },
  "Show all available commands": {
    fa: "نمایش همه فرمان‌های موجود",
    ar: "عرض كل الأوامر المتاحة",
  },
  "Clear chat history": {
    fa: "پاک کردن تاریخچه گفتگو",
    ar: "مسح سجل المحادثة",
  },
  "Keep this running": { fa: "ادامه داشته باشد", ar: "أبقِه قيد التشغيل" },
  "Missing required arguments. Required: {args}": {
    fa: "آرگومان‌های لازم وارد نشده‌اند. لازم: {args}",
    ar: "الوسائط المطلوبة مفقودة. المطلوب: {args}",
  },
  "Current recording session": {
    fa: "جلسه ضبط جاری",
    ar: "جلسة التسجيل الحالية",
  },

  // Recording errors (App)
  "Recording is not supported on this platform in the current build.": {
    fa: "ضبط در این نسخه روی این سیستم‌عامل پشتیبانی نمی‌شود.",
    ar: "التسجيل غير مدعوم على هذا النظام في هذا الإصدار.",
  },
  "Windows system audio source is unavailable. Check display/audio settings.": {
    fa: "منبع صدای سیستم ویندوز در دسترس نیست. تنظیمات نمایشگر و صدا را بررسی کنید.",
    ar: "مصدر صوت نظام Windows غير متاح. تحقق من إعدادات العرض والصوت.",
  },
  "Windows capture could not start. Check permissions and try again.": {
    fa: "ضبط در ویندوز شروع نشد. مجوزها را بررسی کنید و دوباره امتحان کنید.",
    ar: "تعذّر بدء الالتقاط على Windows. تحقق من الأذونات وحاول مرة أخرى.",
  },
  "Recording state is syncing. Try again in a moment.": {
    fa: "وضعیت ضبط در حال همگام‌سازی است. کمی بعد دوباره امتحان کنید.",
    ar: "حالة التسجيل قيد المزامنة. حاول بعد لحظات.",
  },
  "Couldn't stop recording. Please try again.": {
    fa: "ضبط متوقف نشد. دوباره امتحان کنید.",
    ar: "تعذّر إيقاف التسجيل. يُرجى المحاولة مرة أخرى.",
  },
  "Use “Stop & start new” to reset the recorder and continue.": {
    fa: "برای بازنشانی ضبط و ادامه، از «توقف و شروع دوباره» استفاده کنید.",
    ar: "استخدم «إيقاف وبدء جديد» لإعادة ضبط المسجّل والمتابعة.",
  },
  "Create my first task in Linear from my most recent meeting and assign it to me.":
    {
      fa: "اولین کارم را از آخرین جلسه‌ام در Linear بساز و به من واگذار کن.",
      ar: "أنشئ مهمتي الأولى في Linear من أحدث اجتماع لي وأسندها إليّ.",
    },
  "New routine": { fa: "روال جدید", ar: "روتين جديد" },

  // Loading states
  "Opening meeting…": { fa: "در حال باز کردن جلسه…", ar: "جارٍ فتح الاجتماع…" },
  "Getting your meeting ready…": {
    fa: "در حال آماده کردن جلسه…",
    ar: "جارٍ تجهيز اجتماعك…",
  },
  "How it listens": { fa: "چطور گوش می‌دهد", ar: "كيف يستمع" },
  "No bot joins your calls.": {
    fa: "هیچ رباتی به تماس‌هایتان نمی‌پیوندد.",
    ar: "لا ينضم أي روبوت إلى مكالماتك.",
  },
  "Collabute listens on your PC while you record, and you can stop it any time.":
    {
      fa: "Collabute هنگام ضبط روی رایانه شما گوش می‌دهد و هر وقت خواستید می‌توانید متوقفش کنید.",
      ar: "يستمع Collabute على جهاز الكمبيوتر أثناء التسجيل، ويمكنك إيقافه في أي وقت.",
    },
  "Collabute listens on your Mac while you record, and you can stop it any time from the menu bar.":
    {
      fa: "Collabute هنگام ضبط روی مک شما گوش می‌دهد و هر وقت خواستید می‌توانید از نوار منو متوقفش کنید.",
      ar: "يستمع Collabute على جهاز Mac أثناء التسجيل، ويمكنك إيقافه في أي وقت من شريط القوائم.",
    },
  "Opening settings…": {
    fa: "در حال باز کردن تنظیمات…",
    ar: "جارٍ فتح الإعدادات…",
  },
  "Loading your meetings…": {
    fa: "در حال بارگذاری جلسه‌ها…",
    ar: "جارٍ تحميل اجتماعاتك…",
  },
  "Loading your routines…": {
    fa: "در حال بارگذاری روال‌ها…",
    ar: "جارٍ تحميل الروتينات…",
  },
  "Loading inbox…": {
    fa: "در حال بارگذاری صندوق ورودی…",
    ar: "جارٍ تحميل البريد الوارد…",
  },
  "Loading insights…": {
    fa: "در حال بارگذاری بینش‌ها…",
    ar: "جارٍ تحميل الرؤى…",
  },
  "Reload app": { fa: "بارگذاری دوباره برنامه", ar: "إعادة تحميل التطبيق" },

  // UI kit
  Hour: { fa: "ساعت", ar: "الساعة" },
  Minute: { fa: "دقیقه", ar: "الدقيقة" },
  Period: { fa: "بخش روز", ar: "الفترة" },
  "Pick a date": { fa: "انتخاب تاریخ", ar: "اختر تاريخًا" },
  "Clear date": { fa: "پاک کردن تاریخ", ar: "مسح التاريخ" },
  "Clear search": { fa: "پاک کردن جستجو", ar: "مسح البحث" },
  "Remove {name} filter": {
    fa: "حذف فیلتر {name}",
    ar: "إزالة عامل التصفية {name}",
  },
  "Clear all": { fa: "پاک کردن همه", ar: "مسح الكل" },
  Breadcrumb: { fa: "مسیر صفحه", ar: "مسار التنقل" },
  "Type to search. Use the arrow keys to select a result and Enter to open it.":
    {
      fa: "برای جستجو تایپ کنید. با کلیدهای جهت یک نتیجه را انتخاب و با Enter باز کنید.",
      ar: "اكتب للبحث. استخدم مفاتيح الأسهم لاختيار نتيجة وEnter لفتحها.",
    },
  "Scroll to end": { fa: "رفتن به انتها", ar: "التمرير إلى النهاية" },
  "Scroll to start": { fa: "رفتن به ابتدا", ar: "التمرير إلى البداية" },
  Time: { fa: "زمان", ar: "الوقت" },
  Back: { fa: "بازگشت", ar: "رجوع" },

  // Account switcher
  Accounts: { fa: "حساب‌ها", ar: "الحسابات" },
  "Add account": { fa: "افزودن حساب", ar: "إضافة حساب" },
  "Sign out this account": {
    fa: "خروج از این حساب",
    ar: "تسجيل الخروج من هذا الحساب",
  },

  // Search, inbox dropdown, shortcuts, profile menu
  "Syncing your tasks...": {
    fa: "در حال همگام‌سازی کارها...",
    ar: "جارٍ مزامنة مهامك...",
  },
  "Search meetings…": { fa: "جستجوی جلسه‌ها…", ar: "البحث في الاجتماعات…" },
  "No matching meetings. Try another title.": {
    fa: "جلسه مطابقی نیست. عنوان دیگری امتحان کنید.",
    ar: "لا توجد اجتماعات مطابقة. جرّب عنوانًا آخر.",
  },
  "View all meetings": { fa: "مشاهده همه جلسه‌ها", ar: "عرض كل الاجتماعات" },
  "You'll be notified when your meetings are processed": {
    fa: "وقتی جلسه‌هایتان پردازش شوند خبرتان می‌کنیم",
    ar: "سنُعلمك عند معالجة اجتماعاتك",
  },
  "View all notifications": { fa: "مشاهده همه اعلان‌ها", ar: "عرض كل الإشعارات" },
  "Loading...": { fa: "در حال بارگذاری...", ar: "جارٍ التحميل..." },
  "Move around Collabute without leaving the keyboard.": {
    fa: "بدون ترک صفحه‌کلید در Collabute جابه‌جا شوید.",
    ar: "تنقّل في Collabute دون مغادرة لوحة المفاتيح.",
  },
  "In a message, Enter sends and Shift + Enter adds a new line. Escape closes the current menu or dialog. Workspace shortcuts pause while a dialog is open.":
    {
      fa: "در پیام، Enter ارسال می‌کند و Shift + Enter خط جدید می‌سازد. Escape منو یا پنجره فعلی را می‌بندد. وقتی پنجره‌ای باز است میان‌برهای فضای کاری غیرفعال‌اند.",
      ar: "في الرسالة، يرسل Enter ويضيف Shift + Enter سطرًا جديدًا. يغلق Escape القائمة أو مربع الحوار الحالي. تتوقف اختصارات مساحة العمل أثناء فتح مربع حوار.",
    },
  "Double-tap the dictation shortcut to start, then tap it once to finish and paste. Change it in Settings → Dictation.":
    {
      fa: "برای شروع میان‌بر دیکته را دو بار بزنید، سپس برای پایان و چسباندن یک بار بزنید. آن را در تنظیمات ← دیکته تغییر دهید.",
      ar: "انقر اختصار الإملاء مرتين للبدء، ثم مرة للإنهاء واللصق. غيّره من الإعدادات ← الإملاء.",
    },
  "Personal workspace": { fa: "فضای کاری شخصی", ar: "مساحة عمل شخصية" },
  "Invite teammates": { fa: "دعوت از هم‌تیمی‌ها", ar: "دعوة الزملاء" },
  "Help Center": { fa: "مرکز راهنما", ar: "مركز المساعدة" },
  "Log out": { fa: "خروج", ar: "تسجيل الخروج" },
  "View all {count} results": {
    fa: "مشاهده همه {count} نتیجه",
    ar: "عرض كل النتائج ({count})",
  },
  "No meetings found": {
    fa: "جلسه‌ای پیدا نشد",
    ar: "لم يتم العثور على اجتماعات",
  },
  "No results for “{query}”": {
    fa: "نتیجه‌ای برای «{query}» نیست",
    ar: "لا نتائج لـ «{query}»",
  },
});
