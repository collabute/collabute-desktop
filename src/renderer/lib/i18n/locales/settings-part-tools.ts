import { defineTranslations } from "@shared/i18n/translate";

/** Settings: repository defaults, MCP setup, and dictation. */
export default defineTranslations({
  // Repository defaults
  "No preference": { fa: "بدون ترجیح", ar: "بلا تفضيل" },
  "Linear team": { fa: "تیم Linear", ar: "فريق Linear" },
  "Jira project": { fa: "پروژه Jira", ar: "مشروع Jira" },
  Folder: { fa: "پوشه", ar: "مجلد" },
  "{provider} (not connected)": {
    fa: "{provider} (وصل نیست)",
    ar: "{provider} (غير مرتبط)",
  },
  "Use owner/name.": {
    fa: "به شکل owner/name بنویسید.",
    ar: "استخدم الصيغة owner/name.",
  },
  "Choose a branch.": { fa: "یک شاخه انتخاب کنید.", ar: "اختر فرعًا." },
  "Repository defaults": {
    fa: "پیش‌فرض‌های مخزن",
    ar: "الإعدادات الافتراضية للمستودع",
  },
  Add: { fa: "افزودن", ar: "إضافة" },
  "Prefill Implement with a repo, branch, and coding agent.": {
    fa: "پیاده‌سازی را از پیش با یک مخزن، شاخه و عامل کدنویسی پر کنید.",
    ar: "املأ التنفيذ مسبقًا بمستودع وفرع ووكيل برمجة.",
  },
  "Loading defaults…": {
    fa: "در حال بارگذاری پیش‌فرض‌ها…",
    ar: "جارٍ تحميل الإعدادات الافتراضية…",
  },
  "No defaults yet.": {
    fa: "هنوز پیش‌فرضی نیست.",
    ar: "لا توجد إعدادات افتراضية بعد.",
  },
  "{provider} isn't connected, so Implement won't use it here.": {
    fa: "{provider} وصل نیست، پس پیاده‌سازی اینجا از آن استفاده نمی‌کند.",
    ar: "{provider} غير مرتبط، لذا لن يستخدمه التنفيذ هنا.",
  },
  "Delete this default?": {
    fa: "این پیش‌فرض حذف شود؟",
    ar: "هل تريد حذف هذا الإعداد الافتراضي؟",
  },
  "Deleting…": { fa: "در حال حذف…", ar: "جارٍ الحذف…" },
  "Loading repositories…": {
    fa: "در حال بارگذاری مخزن‌ها…",
    ar: "جارٍ تحميل المستودعات…",
  },
  Repository: { fa: "مخزن", ar: "المستودع" },
  "Couldn't load repositories.": {
    fa: "مخزن‌ها بارگذاری نشدند.",
    ar: "تعذّر تحميل المستودعات.",
  },
  "No repositories found. Give the Collabute GitHub App access to a repository first.":
    {
      fa: "مخزنی پیدا نشد. ابتدا به برنامه GitHub مربوط به Collabute به یک مخزن دسترسی بدهید.",
      ar: "لم يتم العثور على مستودعات. امنح تطبيق Collabute على GitHub صلاحية الوصول إلى مستودع أولًا.",
    },
  Branch: { fa: "شاخه", ar: "الفرع" },
  "Loading branches…": {
    fa: "در حال بارگذاری شاخه‌ها…",
    ar: "جارٍ تحميل الفروع…",
  },
  Provider: { fa: "سرویس", ar: "المزوّد" },
  Scope: { fa: "دامنه", ar: "النطاق" },
  "Add default": { fa: "افزودن پیش‌فرض", ar: "إضافة إعداد افتراضي" },

  // MCP setup
  "Add Collabute MCP server.": {
    fa: "سرور MCP مربوط به Collabute را اضافه کنید.",
    ar: "أضف خادم MCP الخاص بـ Collabute.",
  },
  "Add server": { fa: "افزودن سرور", ar: "إضافة خادم" },
  "Open Codex MCP management and approve OAuth in browser when prompted.": {
    fa: "مدیریت MCP در Codex را باز کنید و هر وقت خواسته شد OAuth را در مرورگر تأیید کنید.",
    ar: "افتح إدارة MCP في Codex ووافق على OAuth في المتصفح عند الطلب.",
  },
  "Verify the MCP server is connected.": {
    fa: "مطمئن شوید سرور MCP وصل است.",
    ar: "تحقق من أن خادم MCP متصل.",
  },
  Verify: { fa: "بررسی", ar: "تحقق" },
  "Add Collabute to {path}.": {
    fa: "Collabute را به {path} اضافه کنید.",
    ar: "أضف Collabute إلى {path}.",
  },
  "Hermes config": { fa: "پیکربندی Hermes", ar: "إعداد Hermes" },
  "Reload MCP servers, then complete OAuth approval in the browser when Hermes prompts you.":
    {
      fa: "سرورهای MCP را دوباره بارگذاری کنید، سپس وقتی Hermes خواست، تأیید OAuth را در مرورگر کامل کنید.",
      ar: "أعد تحميل خوادم MCP، ثم أكمل موافقة OAuth في المتصفح عندما يطلب Hermes ذلك.",
    },
  "Inside Hermes": { fa: "درون Hermes", ar: "داخل Hermes" },
  "Test tool discovery after approval.": {
    fa: "پس از تأیید، شناسایی ابزارها را آزمایش کنید.",
    ar: "اختبر اكتشاف الأدوات بعد الموافقة.",
  },
  "Start a Claude Code session and run the MCP menu command.": {
    fa: "یک جلسه Claude Code شروع کنید و فرمان منوی MCP را اجرا کنید.",
    ar: "ابدأ جلسة Claude Code وشغّل أمر قائمة MCP.",
  },
  "Inside Claude session": { fa: "درون جلسه Claude", ar: "داخل جلسة Claude" },
  "Complete OAuth approval in browser.": {
    fa: "تأیید OAuth را در مرورگر کامل کنید.",
    ar: "أكمل موافقة OAuth في المتصفح.",
  },
  "Open Cursor MCP settings and add a remote server.": {
    fa: "تنظیمات MCP در Cursor را باز کنید و یک سرور راه دور اضافه کنید.",
    ar: "افتح إعدادات MCP في Cursor وأضف خادمًا بعيدًا.",
  },
  "Name: {value}": { fa: "نام: {value}", ar: "الاسم: {value}" },
  "URL: {value}": { fa: "نشانی: {value}", ar: "الرابط: {value}" },
  "Or use URL-based config.": {
    fa: "یا از پیکربندی مبتنی بر نشانی استفاده کنید.",
    ar: "أو استخدم الإعداد المعتمد على الرابط.",
  },
  "Cursor config": { fa: "پیکربندی Cursor", ar: "إعداد Cursor" },
  "Open a Cursor chat/tooling session and approve OAuth in browser.": {
    fa: "یک جلسه گفتگو یا ابزار در Cursor باز کنید و OAuth را در مرورگر تأیید کنید.",
    ar: "افتح جلسة محادثة أو أدوات في Cursor ووافق على OAuth في المتصفح.",
  },
  "Start OpenCode MCP setup.": {
    fa: "راه‌اندازی MCP در OpenCode را شروع کنید.",
    ar: "ابدأ إعداد MCP في OpenCode.",
  },
  "Start setup": { fa: "شروع راه‌اندازی", ar: "بدء الإعداد" },
  "Use these values in the prompts.": {
    fa: "در پرسش‌ها از این مقادیر استفاده کنید.",
    ar: "استخدم هذه القيم في المطالبات.",
  },
  "Location: {value} (or your preferred scope)": {
    fa: "مکان: {value} (یا دامنه دلخواه شما)",
    ar: "الموقع: {value} (أو النطاق الذي تفضّله)",
  },
  "Server name: {value}": {
    fa: "نام سرور: {value}",
    ar: "اسم الخادم: {value}",
  },
  "Server type: {value}": {
    fa: "نوع سرور: {value}",
    ar: "نوع الخادم: {value}",
  },
  "Server URL: {value}": {
    fa: "نشانی سرور: {value}",
    ar: "رابط الخادم: {value}",
  },
  "OAuth authentication: {value}": {
    fa: "احراز هویت OAuth: {value}",
    ar: "مصادقة OAuth: {value}",
  },
  "Pre-registered client ID: {value} (recommended)": {
    fa: "شناسه کلاینت ازپیش‌ثبت‌شده: {value} (پیشنهادی)",
    ar: "معرّف العميل المسجّل مسبقًا: {value} (موصى به)",
  },
  "If a client ID is required, use a stable local value.": {
    fa: "اگر شناسه کلاینت لازم بود، یک مقدار محلی ثابت استفاده کنید.",
    ar: "إذا كان معرّف العميل مطلوبًا، فاستخدم قيمة محلية ثابتة.",
  },
  "Client ID": { fa: "شناسه کلاینت", ar: "معرّف العميل" },
  "Authenticate and verify connection.": {
    fa: "احراز هویت کنید و اتصال را بررسی کنید.",
    ar: "صادِق وتحقق من الاتصال.",
  },
  "Auth (if needed)": {
    fa: "احراز هویت (در صورت نیاز)",
    ar: "المصادقة (إن لزم)",
  },
  "Add Collabute MCP as a remote HTTP server.": {
    fa: "MCP مربوط به Collabute را به‌عنوان سرور HTTP راه دور اضافه کنید.",
    ar: "أضف MCP الخاص بـ Collabute كخادم HTTP بعيد.",
  },
  "Run MCP OAuth login for the server.": {
    fa: "ورود OAuth در MCP را برای سرور اجرا کنید.",
    ar: "شغّل تسجيل دخول OAuth لـ MCP على الخادم.",
  },
  "OAuth login": { fa: "ورود OAuth", ar: "تسجيل دخول OAuth" },
  "Verify server and tool discovery.": {
    fa: "سرور و شناسایی ابزارها را بررسی کنید.",
    ar: "تحقق من الخادم واكتشاف الأدوات.",
  },
  "Do not set manual Authorization headers for Collabute MCP.": {
    fa: "برای MCP مربوط به Collabute سربرگ Authorization دستی تنظیم نکنید.",
    ar: "لا تضبط ترويسات Authorization يدويًا لـ MCP الخاص بـ Collabute.",
  },
  "If prompted by your client, keep transport as remote HTTP.": {
    fa: "اگر کلاینت پرسید، نوع انتقال را HTTP راه دور نگه دارید.",
    ar: "إذا سألك العميل، فأبقِ النقل على HTTP البعيد.",
  },
  "Complete OAuth approval in browser when prompted.": {
    fa: "هر وقت خواسته شد، تأیید OAuth را در مرورگر کامل کنید.",
    ar: "أكمل موافقة OAuth في المتصفح عند الطلب.",
  },
  "Couldn't copy this command. Select it and copy manually.": {
    fa: "این فرمان کپی نشد. آن را انتخاب و دستی کپی کنید.",
    ar: "تعذّر نسخ هذا الأمر. حدّده وانسخه يدويًا.",
  },
  "Couldn't copy the MCP URL. Select it and copy manually.": {
    fa: "نشانی MCP کپی نشد. آن را انتخاب و دستی کپی کنید.",
    ar: "تعذّر نسخ رابط MCP. حدّده وانسخه يدويًا.",
  },
  Server: { fa: "سرور", ar: "الخادم" },
  Revoke: { fa: "لغو دسترسی", ar: "إلغاء الوصول" },
  "Revoking…": { fa: "در حال لغو دسترسی…", ar: "جارٍ إلغاء الوصول…" },
  "Connected apps": { fa: "برنامه‌های متصل", ar: "التطبيقات المتصلة" },
  "Apps you’ve approved to use Collabute over MCP. Revoke one to sign it out right away.":
    {
      fa: "برنامه‌هایی که اجازه داده‌اید از طریق MCP از Collabute استفاده کنند. با لغو دسترسی، آن برنامه فوراً خارج می‌شود.",
      ar: "التطبيقات التي سمحت لها باستخدام Collabute عبر MCP. ألغِ وصول أحدها لتسجيل خروجه فورًا.",
    },
  "API keys": { fa: "کلیدهای API", ar: "مفاتيح API" },
  "Not used yet": { fa: "هنوز استفاده نشده", ar: "لم يُستخدم بعد" },
  "Last used {date}": { fa: "آخرین استفاده {date}", ar: "آخر استخدام {date}" },
  "Connected {date}": { fa: "متصل‌شده در {date}", ar: "متصل منذ {date}" },
  "Expires {date}": { fa: "انقضا {date}", ar: "ينتهي في {date}" },
  "No apps are connected yet.": {
    fa: "هنوز هیچ برنامه‌ای متصل نیست.",
    ar: "لا توجد تطبيقات متصلة بعد.",
  },
  "Couldn't load connected apps.": {
    fa: "برنامه‌های متصل بارگذاری نشدند.",
    ar: "تعذّر تحميل التطبيقات المتصلة.",
  },
  "Couldn't revoke this app.": {
    fa: "دسترسی این برنامه لغو نشد.",
    ar: "تعذّر إلغاء وصول هذا التطبيق.",
  },
  "Couldn't revoke this key.": {
    fa: "این کلید لغو نشد.",
    ar: "تعذّر إلغاء هذا المفتاح.",
  },
  "One address for every coding agent. Approve Collabute’s sign-in when your agent asks; personal access tokens aren’t used.":
    {
      fa: "یک نشانی برای همه عامل‌های کدنویسی. وقتی عامل شما خواست، ورود Collabute را تأیید کنید؛ توکن دسترسی شخصی لازم نیست.",
      ar: "عنوان واحد لكل وكلاء البرمجة. وافق على تسجيل دخول Collabute عندما يطلب وكيلك ذلك؛ لا تُستخدم رموز الوصول الشخصية.",
    },
  "1 · Pick your agent": {
    fa: "۱ · عامل خود را انتخاب کنید",
    ar: "1 · اختر وكيلك",
  },
  "2 · Set up {agent}": {
    fa: "۲ · راه‌اندازی {agent}",
    ar: "2 · إعداد {agent}",
  },
  "Then ask your agent for something simple, like finding a recent meeting, to check it can see your workspace.":
    {
      fa: "سپس از عامل خود چیز ساده‌ای بخواهید، مثل پیدا کردن یک جلسه اخیر، تا مطمئن شوید فضای کاری‌تان را می‌بیند.",
      ar: "ثم اطلب من وكيلك شيئًا بسيطًا، مثل العثور على اجتماع حديث، للتأكد من أنه يرى مساحة عملك.",
    },

  // Dictation
  "That key can't be a shortcut.": {
    fa: "این کلید نمی‌تواند میان‌بر باشد.",
    ar: "لا يمكن استخدام هذا المفتاح كاختصار.",
  },
  "Hold Command, Control, Option, or Shift with that key. A bare letter would just type.":
    {
      fa: "این کلید را همراه Command، Control، Option یا Shift نگه دارید. یک حرف تنها فقط تایپ می‌شود.",
      ar: "اضغط Command أو Control أو Option أو Shift مع هذا المفتاح. الحرف وحده سيُكتب فقط.",
    },
  "That shortcut belongs to the system. Try another combination.": {
    fa: "این میان‌بر متعلق به سیستم است. ترکیب دیگری امتحان کنید.",
    ar: "هذا الاختصار محجوز للنظام. جرّب تركيبة أخرى.",
  },
  "That shortcut is already used by another app.": {
    fa: "این میان‌بر را برنامه دیگری استفاده می‌کند.",
    ar: "هذا الاختصار مستخدم بالفعل من تطبيق آخر.",
  },
  "That shortcut could not be used.": {
    fa: "این میان‌بر قابل استفاده نبود.",
    ar: "تعذّر استخدام هذا الاختصار.",
  },
  "Available on Mac": { fa: "در مک در دسترس است", ar: "متاح على Mac" },
  "System-wide dictation into any text field is Mac-only for now.": {
    fa: "دیکته در هر کادر متنی سیستم فعلاً فقط در مک است.",
    ar: "الإملاء في أي حقل نصي على مستوى النظام متاح على Mac فقط حاليًا.",
  },
  "Press a shortcut. Escape cancels.": {
    fa: "یک میان‌بر بزنید. Escape لغو می‌کند.",
    ar: "اضغط اختصارًا. Escape للإلغاء.",
  },
  "Double-tap to start talking. Tap once to finish.": {
    fa: "برای شروع صحبت دو بار بزنید. برای پایان یک بار بزنید.",
    ar: "انقر مرتين لبدء الكلام. انقر مرة للإنهاء.",
  },
  "Hold {key} to talk, let go to finish. Double-tap for hands-free.": {
    fa: "برای صحبت {key} را نگه دارید و برای پایان رها کنید. برای صحبت بدون نگه داشتن، دو بار بزنید.",
    ar: "اضغط مطولًا على {key} لتتكلم، واتركه للإنهاء. انقر مرتين للتحدث دون الضغط.",
  },
  "Hold to talk": { fa: "نگه دار و صحبت کن", ar: "اضغط مطولًا وتكلّم" },
  "Works with a single key like ⌃. A key combination starts and finishes with a press.":
    {
      fa: "با یک کلید تنها مثل ⌃ کار می‌کند. ترکیب کلیدها با یک بار فشار شروع و تمام می‌شود.",
      ar: "يعمل مع مفتاح واحد مثل ⌃. تبدأ مجموعة المفاتيح وتنتهي بضغطة.",
    },
  "Off: double-tap {key} to start, tap once to finish.": {
    fa: "خاموش: برای شروع دو بار {key} را بزنید و برای پایان یک بار.",
    ar: "عند الإيقاف: انقر {key} مرتين للبدء، ومرة للإنهاء.",
  },
  "Cloud browser": { fa: "مرورگر ابری", ar: "المتصفح السحابي" },
  "Flow in Chrome": { fa: "Flow در Chrome", ar: "Flow في Chrome" },
  "Talk to Obvee in": { fa: "صحبت با Obvee به زبان", ar: "تحدّث مع Obvee بلغة" },
  "Obvee understands any language you speak. Pick one only if you always speak it.":
    {
      fa: "Obvee هر زبانی که صحبت کنید را می‌فهمد. فقط اگر همیشه به یک زبان صحبت می‌کنید، آن را انتخاب کنید.",
      ar: "يفهم Obvee أي لغة تتحدث بها. اختر لغة فقط إذا كنت تتحدث بها دائمًا.",
    },
  "Any language": { fa: "هر زبانی", ar: "أي لغة" },
  "Add Flow to Chrome, then press Let Flow work on websites.": {
    fa: "Flow را به Chrome اضافه کنید، بعد «Let Flow work on websites» را بزنید.",
    ar: "أضف Flow إلى Chrome، ثم اضغط «Let Flow work on websites».",
  },
  "Flow works on websites in your Chrome, where you're already signed in.": {
    fa: "Flow در Chrome شما، جایی که از قبل وارد شده‌اید، روی وب‌سایت‌ها کار می‌کند.",
    ar: "يعمل Flow على المواقع في Chrome لديك، حيث سجّلت دخولك بالفعل.",
  },
  "Connected. Flow works here while Chrome is open.": {
    fa: "وصل است. تا وقتی Chrome باز است Flow اینجا کار می‌کند.",
    ar: "متصل. يعمل Flow هنا ما دام Chrome مفتوحًا.",
  },
  "Let Flow do things on the websites you use, in your own Chrome.": {
    fa: "بگذارید Flow در Chrome خودتان روی وب‌سایت‌هایی که استفاده می‌کنید کار کند.",
    ar: "دع Flow ينجز الأمور على المواقع التي تستخدمها، في Chrome الخاص بك.",
  },
  "Open Chrome": { fa: "باز کردن Chrome", ar: "افتح Chrome" },
  "Connect Chrome": { fa: "اتصال Chrome", ar: "اربط Chrome" },
  Chrome: { fa: "Chrome", ar: "Chrome" },
  "Chrome closed": { fa: "Chrome بسته است", ar: "Chrome مغلق" },
  "Chrome extension": { fa: "افزونهٔ Chrome", ar: "إضافة Chrome" },
  "Bring Flow to Chrome.": {
    fa: "Flow را به Chrome بیاورید.",
    ar: "أحضر Flow إلى Chrome.",
  },
  "Where you're signed in.": {
    fa: "جایی که وارد شده‌اید.",
    ar: "حيث سجّلت دخولك.",
  },
  "Flow can do things on websites in your own Chrome, where you're already signed in.":
    {
      fa: "Flow می‌تواند در Chrome خودتان، جایی که از قبل وارد شده‌اید، روی وب‌سایت‌ها کارهایی انجام دهد.",
      ar: "يستطيع Flow إنجاز الأمور على المواقع في Chrome الخاص بك، حيث سجّلت دخولك بالفعل.",
    },
  "How it works": { fa: "چطور کار می‌کند", ar: "كيف يعمل" },
  "“Your Chrome, your sign-ins.”": {
    fa: "«Chrome خودتان، ورودهای خودتان.»",
    ar: "«Chrome الخاص بك، وتسجيلات دخولك.»",
  },
  "No new logins: it uses the sites you're already signed in to. Remove it from Chrome any time.":
    {
      fa: "ورود تازه‌ای لازم نیست: از سایت‌هایی استفاده می‌کند که از قبل واردشان شده‌اید. هر وقت خواستید آن را از Chrome حذف کنید.",
      ar: "لا حاجة لتسجيل دخول جديد: يستخدم المواقع التي سجّلت دخولك إليها بالفعل. أزله من Chrome في أي وقت.",
    },
  "Let Flow work on sites you're signed in to.": {
    fa: "بگذارید Flow روی سایت‌هایی که واردشان شده‌اید کار کند.",
    ar: "دع Flow يعمل على المواقع التي سجّلت دخولك إليها.",
  },
  // Connect Chrome failures, sent in English by the main process.
  "Chrome didn't connect in time. Try again.": {
    fa: "Chrome به‌موقع وصل نشد. دوباره امتحان کنید.",
    ar: "لم يتصل Chrome في الوقت المحدد. حاول مرة أخرى.",
  },
  "Couldn't connect Chrome. Try again.": {
    fa: "اتصال Chrome ممکن نشد. دوباره امتحان کنید.",
    ar: "تعذّر ربط Chrome. حاول مرة أخرى.",
  },
  "Flow is paired, but your browser isn't answering. Open the browser Flow is in. If it still doesn't connect, click the Flow button in its toolbar and press Connect.": {
    fa: "Flow متصل شده، اما مرورگر شما پاسخ نمی‌دهد. مرورگری را که Flow در آن است باز کنید. اگر باز هم وصل نشد، روی دکمه Flow در نوار ابزار آن کلیک کنید و Connect را بزنید.",
    ar: "Flow مقترن، لكن متصفحك لا يستجيب. افتح المتصفح الذي يوجد فيه Flow. إذا لم يتصل بعد ذلك، فانقر على زر Flow في شريط أدواته واضغط Connect.",
  },
  "Flow is paired, but your browser isn't answering. Open the browser Flow is in. If you removed Flow, add it again from the Chrome Web Store page that just opened; it connects by itself.": {
    fa: "Flow متصل شده، اما مرورگر شما پاسخ نمی‌دهد. مرورگری را که Flow در آن است باز کنید. اگر Flow را حذف کرده‌اید، آن را دوباره از صفحه Chrome Web Store که الان باز شد اضافه کنید؛ خودش وصل می‌شود.",
    ar: "Flow مقترن، لكن متصفحك لا يستجيب. افتح المتصفح الذي يوجد فيه Flow. إذا أزلت Flow، فأضفه مجددًا من صفحة Chrome Web Store التي فُتحت للتو؛ وسيتصل تلقائيًا.",
  },
  "Your browser didn't connect. Click the Flow button in your browser's toolbar and press Connect, or add Flow from the Chrome Web Store.": {
    fa: "مرورگر شما وصل نشد. روی دکمه Flow در نوار ابزار مرورگر کلیک کنید و Connect را بزنید، یا Flow را از Chrome Web Store اضافه کنید.",
    ar: "لم يتصل متصفحك. انقر على زر Flow في شريط أدوات المتصفح واضغط Connect، أو أضف Flow من Chrome Web Store.",
  },
  "Flow in Chrome isn't in the Chrome Web Store yet.": {
    fa: "Flow در Chrome هنوز در Chrome Web Store نیست.",
    ar: "Flow في Chrome غير متوفر في Chrome Web Store بعد.",
  },
  "Connect Chrome was closed.": {
    fa: "اتصال Chrome بسته شد.",
    ar: "أُغلق ربط Chrome.",
  },
  "Connect sites was closed.": {
    fa: "پنجرهٔ اتصال سایت‌ها بسته شد.",
    ar: "أُغلقت نافذة ربط المواقع.",
  },
  "Starting your cloud browser…": {
    fa: "مرورگر ابری‌تان را راه می‌اندازم…",
    ar: "جارٍ تشغيل متصفحك السحابي…",
  },
  "Sign in to the sites in the window, then press Done.": {
    fa: "در پنجره وارد سایت‌ها شوید، بعد «تمام» را بزنید.",
    ar: "سجّل الدخول إلى المواقع في النافذة، ثم اضغط «تم».",
  },
  "Saving your sign-ins…": {
    fa: "ورودهایتان را ذخیره می‌کنم…",
    ar: "جارٍ حفظ تسجيلات دخولك…",
  },
  "Flow works on websites in the background, signed in to the sites you added.":
    {
      fa: "Flow در پس‌زمینه روی سایت‌ها کار می‌کند و وارد سایت‌هایی است که اضافه کرده‌اید.",
      ar: "يعمل Flow على المواقع في الخلفية، مسجّلًا الدخول إلى المواقع التي أضفتها.",
    },
  "Let Flow work on websites in the background. Sign in once to the sites it should use.":
    {
      fa: "بگذارید Flow در پس‌زمینه روی سایت‌ها کار کند. یک بار وارد سایت‌هایی شوید که باید استفاده کند.",
      ar: "دع Flow يعمل على المواقع في الخلفية. سجّل الدخول مرة واحدة إلى المواقع التي سيستخدمها.",
    },
  "Couldn’t forget your sign-ins. Try again.": {
    fa: "نشد ورودهایتان را پاک کنم. دوباره امتحان کنید.",
    ar: "تعذّر حذف تسجيلات دخولك. حاول مرة أخرى.",
  },
  "Forget all sign-ins?": {
    fa: "همهٔ ورودها پاک شود؟",
    ar: "حذف كل تسجيلات الدخول؟",
  },
  Forget: { fa: "فراموش کن", ar: "انسَ" },
  "Add sites": { fa: "افزودن سایت", ar: "إضافة مواقع" },
  "Connect sites": { fa: "اتصال سایت‌ها", ar: "ربط المواقع" },
  "Speak replies": {
    fa: "پاسخ‌ها با صدا",
    ar: "قراءة الردود بصوت",
  },
  "You can always talk to Obvee. When replies aren’t spoken, they show on the notch.":
    {
      fa: "همیشه می‌توانید با Obvee حرف بزنید. وقتی پاسخ‌ها با صدا خوانده نمی‌شوند، روی ناچ نمایش داده می‌شوند.",
      ar: "يمكنك دائمًا التحدث إلى Obvee. عندما لا تُقرأ الردود بصوت، تظهر على النتوء.",
    },
  Always: {
    fa: "همیشه",
    ar: "دائمًا",
  },
  "Only with headphones": {
    fa: "فقط با هدفون",
    ar: "فقط مع سماعات الرأس",
  },
  "Never, notch only": {
    fa: "هرگز، فقط روی ناچ",
    ar: "أبدًا، على النتوء فقط",
  },
  "Talk to Obvee": {
    fa: "صحبت با Obvee",
    ar: "تحدث إلى Obvee",
  },
  "Double-tap {key} and say what you need. Obvee does it and answers out loud.":
    {
      fa: "دو بار {key} را بزنید و بگویید چه می‌خواهید. Obvee انجامش می‌دهد و با صدا جواب می‌دهد.",
      ar: "انقر {key} مرتين وقل ما تحتاجه. ينفّذه Obvee ويجيب بصوت مسموع.",
    },
  "Open Keyboard settings": {
    fa: "باز کردن تنظیمات Keyboard",
    ar: "فتح إعدادات Keyboard",
  },
  "Press to start talking. Press again to finish.": {
    fa: "برای شروع صحبت بزنید. برای پایان دوباره بزنید.",
    ar: "اضغط لبدء الكلام. اضغط مرة أخرى للإنهاء.",
  },
  Shortcut: { fa: "میان‌بر", ar: "الاختصار" },
  "Speak into whatever field your cursor is in.": {
    fa: "در هر کادری که مکان‌نما هست صحبت کنید.",
    ar: "تحدّث في أي حقل يوجد فيه المؤشر.",
  },
  "Start and finish": { fa: "شروع و پایان", ar: "البدء والإنهاء" },
  "Clean-up": { fa: "مرتب‌سازی", ar: "التنقيح" },
  "Clean up as I talk": {
    fa: "مرتب‌سازی هم‌زمان با صحبت",
    ar: "التنقيح أثناء الكلام",
  },
  "AI removes filler words and fixes punctuation while you speak, so pasting stays instant. Off: only quick fixes on this Mac.":
    {
      fa: "هوش مصنوعی هم‌زمان با صحبت شما کلمه‌های اضافه را حذف و نشانه‌گذاری را درست می‌کند تا چسباندن فوری بماند. خاموش: فقط اصلاح‌های سریع روی همین مک.",
      ar: "يحذف الذكاء الاصطناعي كلمات الحشو ويصحّح علامات الترقيم أثناء كلامك، فيبقى اللصق فوريًا. عند الإيقاف: تصحيحات سريعة على هذا الماك فقط.",
    },
  "Learn from my corrections": {
    fa: "یادگیری از اصلاح‌های من",
    ar: "التعلّم من تصحيحاتي",
  },
  "When you fix a name or word right after dictating it, it's added to your dictionary. The text in the field is read only on this Mac.":
    {
      fa: "وقتی نام یا کلمه‌ای را درست بعد از دیکته اصلاح کنید، به واژه‌نامه‌تان اضافه می‌شود. متن داخل کادر فقط روی همین مک خوانده می‌شود.",
      ar: "عندما تصحّح اسمًا أو كلمة مباشرة بعد إملائها، تُضاف إلى قاموسك. يُقرأ النص الموجود في الحقل على هذا الماك فقط.",
    },
  "Current shortcut {keys}": {
    fa: "میان‌بر فعلی {keys}",
    ar: "الاختصار الحالي {keys}",
  },
  "Nothing dictated yet": { fa: "هنوز چیزی دیکته نشده", ar: "لم يُملَ شيء بعد" },
  "What you dictate shows up here for a while, so you can copy it again.": {
    fa: "آنچه دیکته می‌کنید مدتی اینجا می‌ماند تا بتوانید دوباره کپی‌اش کنید.",
    ar: "يظهر ما تمليه هنا لفترة، لتتمكن من نسخه مرة أخرى.",
  },

  // Notifications and AI behavior
  "Failed to save notification preferences": {
    fa: "ذخیره تنظیمات اعلان انجام نشد",
    ar: "فشل حفظ تفضيلات الإشعارات",
  },
  "Unable to load notification preferences.": {
    fa: "تنظیمات اعلان بارگذاری نشد.",
    ar: "تعذّر تحميل تفضيلات الإشعارات.",
  },
  Delivery: { fa: "نحوه ارسال", ar: "التسليم" },
  "Right away, gathered into a digest, or not at all. Applies to your inbox and digests.":
    {
      fa: "فوری، در یک خلاصه، یا اصلاً. روی صندوق ورودی و خلاصه‌هایتان اعمال می‌شود.",
      ar: "فورًا، أو ضمن ملخص، أو لا شيء. ينطبق على بريدك الوارد وملخصاتك.",
    },
  "Meeting summaries": { fa: "خلاصه جلسه‌ها", ar: "ملخصات الاجتماعات" },
  "Completed summaries, transcripts, and meeting overviews.": {
    fa: "خلاصه‌ها، رونوشت‌ها و مرور کلی جلسه‌های تکمیل‌شده.",
    ar: "الملخصات والنصوص ونظرات الاجتماعات العامة المكتملة.",
  },
  "Ticket updates": { fa: "به‌روزرسانی تیکت‌ها", ar: "تحديثات التذاكر" },
  "Task suggestions, approvals, and provider ticket changes.": {
    fa: "پیشنهادهای کار، تأییدها و تغییرات تیکت در سرویس‌ها.",
    ar: "اقتراحات المهام والموافقات وتغييرات التذاكر لدى المزوّدين.",
  },
  "Blocker alerts": { fa: "هشدار موانع", ar: "تنبيهات العوائق" },
  "Important blockers found in meetings and follow-up work.": {
    fa: "موانع مهمی که در جلسه‌ها و کارهای پیگیری پیدا می‌شوند.",
    ar: "العوائق المهمة المكتشفة في الاجتماعات وأعمال المتابعة.",
  },
  Connectors: { fa: "اتصال‌ها", ar: "الموصلات" },
  "Connections and disconnections for Slack, Teams, Google, Microsoft, and Notion.":
    {
      fa: "وصل و قطع شدن Slack، Teams، Google، Microsoft و Notion.",
      ar: "عمليات الربط والفصل لـ Slack وTeams وGoogle وMicrosoft وNotion.",
    },
  "Messages from agents": { fa: "پیام‌های عامل‌ها", ar: "رسائل من الوكلاء" },
  "Notes Flow and your coding agents send you.": {
    fa: "یادداشت‌هایی که Flow و عامل‌های کدنویسی‌تان برایتان می‌فرستند.",
    ar: "ملاحظات يرسلها لك Flow ووكلاء البرمجة لديك.",
  },
  Immediate: { fa: "فوری", ar: "فوري" },
  "Show as soon as it is ready.": {
    fa: "به‌محض آماده شدن نمایش بده.",
    ar: "اعرضه فور جاهزيته.",
  },
  Batched: { fa: "دسته‌ای", ar: "مجمّع" },
  "Collect into an hourly digest.": {
    fa: "در یک خلاصه ساعتی جمع کن.",
    ar: "اجمعه في ملخص كل ساعة.",
  },
  "Do not create notifications.": {
    fa: "اعلانی ایجاد نکن.",
    ar: "لا تُنشئ إشعارات.",
  },
  "Failed to save AI behavior preferences": {
    fa: "ذخیره تنظیمات رفتار هوش مصنوعی انجام نشد",
    ar: "فشل حفظ تفضيلات سلوك الذكاء الاصطناعي",
  },
  "Unable to load AI behavior preferences.": {
    fa: "تنظیمات رفتار هوش مصنوعی بارگذاری نشد.",
    ar: "تعذّر تحميل تفضيلات سلوك الذكاء الاصطناعي.",
  },
  "How it works with you": { fa: "چطور با شما کار می‌کند", ar: "كيف يعمل معك" },
  "Speaking up": { fa: "پیش‌قدم شدن", ar: "المبادرة" },
  "AI proactivity level": {
    fa: "میزان پیش‌قدمی هوش مصنوعی",
    ar: "مستوى مبادرة الذكاء الاصطناعي",
  },
  Answers: { fa: "پاسخ‌ها", ar: "الإجابات" },
  "Default AI response style": {
    fa: "سبک پیش‌فرض پاسخ هوش مصنوعی",
    ar: "أسلوب الرد الافتراضي للذكاء الاصطناعي",
  },
  "What to focus on": { fa: "روی چه تمرکز کند", ar: "على ماذا يركّز" },
  "Pre-meeting prep stays on until you pick your own focuses.": {
    fa: "آمادگی پیش از جلسه تا وقتی تمرکزهای خودتان را انتخاب نکنید روشن می‌ماند.",
    ar: "يبقى التحضير قبل الاجتماع مفعّلًا حتى تختار محاور تركيزك.",
  },
  "How much Collabute does on its own": {
    fa: "Collabute چقدر خودش کار انجام دهد",
    ar: "إلى أي حد يعمل Collabute من تلقاء نفسه",
  },
  "Collabute's confidence with you: {level} — here's why.": {
    fa: "اطمینان Collabute به شما: {level}؛ دلیلش این است.",
    ar: "ثقة Collabute بك: {level} — وإليك السبب.",
  },
  "{score}/100 · {policy}": {
    fa: "{score}/۱۰۰ · {policy}",
    ar: "{score}/100 · {policy}",
  },
  "Loading your review history.": {
    fa: "در حال بارگذاری تاریخچه بازبینی شما.",
    ar: "جارٍ تحميل سجل مراجعاتك.",
  },
  "Review suggestions in chat and task previews to build a score.": {
    fa: "برای ساختن امتیاز، پیشنهادها را در گفتگو و پیش‌نمایش کارها بازبینی کنید.",
    ar: "راجع الاقتراحات في المحادثة ومعاينات المهام لبناء درجة.",
  },
  Edited: { fa: "ویرایش‌شده", ar: "معدّل" },
  "Built-in browser": { fa: "مرورگر داخلی", ar: "المتصفح المدمج" },
  Learning: { fa: "در حال یادگیری", ar: "قيد التعلّم" },
  "Ask first": { fa: "اول بپرس", ar: "اسأل أولًا" },
  "Show a preview before acting": {
    fa: "پیش از اقدام پیش‌نمایش نشان بده",
    ar: "اعرض معاينة قبل التنفيذ",
  },
  "Can act on reversible task changes": {
    fa: "می‌تواند تغییرات برگشت‌پذیر کار را انجام دهد",
    ar: "يمكنه تنفيذ تغييرات المهام القابلة للتراجع",
  },
  "1 more reviewed suggestion needed for a stable score.": {
    fa: "برای امتیاز پایدار ۱ پیشنهاد بازبینی‌شده دیگر لازم است.",
    ar: "يلزم اقتراح مراجَع واحد آخر للحصول على درجة مستقرة.",
  },
  "{count} more reviewed suggestions needed for a stable score.": {
    fa: "برای امتیاز پایدار {count} پیشنهاد بازبینی‌شده دیگر لازم است.",
    ar: "يلزم {count} اقتراحات مراجَعة أخرى للحصول على درجة مستقرة.",
  },
  "Only when asked": { fa: "فقط وقتی خواسته شود", ar: "عند الطلب فقط" },
  "Wait for direct prompts before suggesting next steps.": {
    fa: "پیش از پیشنهاد قدم بعدی منتظر درخواست مستقیم بمان.",
    ar: "انتظر طلبًا مباشرًا قبل اقتراح الخطوات التالية.",
  },
  Suggest: { fa: "پیشنهاد بده", ar: "اقترح" },
  "Offer relevant next steps while keeping review in your hands.": {
    fa: "قدم‌های بعدی مرتبط را پیشنهاد بده و بازبینی را به شما بسپار.",
    ar: "اقترح خطوات تالية مناسبة مع إبقاء المراجعة بيدك.",
  },
  Proactive: { fa: "پیش‌قدم", ar: "مبادر" },
  "Surface useful next steps and risks when they matter.": {
    fa: "قدم‌های مفید بعدی و ریسک‌ها را در زمان مناسب مطرح کن.",
    ar: "أبرز الخطوات التالية المفيدة والمخاطر حين تهم.",
  },
  Concise: { fa: "مختصر", ar: "موجز" },
  "Short, direct answers by default.": {
    fa: "پاسخ‌های کوتاه و مستقیم به‌طور پیش‌فرض.",
    ar: "إجابات قصيرة ومباشرة افتراضيًا.",
  },
  Detailed: { fa: "مفصل", ar: "مفصّل" },
  "More context and reasoning by default.": {
    fa: "زمینه و استدلال بیشتر به‌طور پیش‌فرض.",
    ar: "سياق وتعليل أكثر افتراضيًا.",
  },
  "Pre-meeting prep": { fa: "آمادگی پیش از جلسه", ar: "التحضير قبل الاجتماع" },
  "The note before a meeting, and the message that sends it.": {
    fa: "یادداشت پیش از جلسه و پیامی که آن را می‌فرستد.",
    ar: "الملاحظة قبل الاجتماع، والرسالة التي ترسلها.",
  },
  "Post-meeting share": { fa: "اشتراک پس از جلسه", ar: "المشاركة بعد الاجتماع" },
  "Follow-ups, summaries, and stakeholder updates.": {
    fa: "پیگیری‌ها، خلاصه‌ها و به‌روزرسانی برای ذی‌نفعان.",
    ar: "المتابعات والملخصات وتحديثات أصحاب المصلحة.",
  },
  "Meeting quality": { fa: "کیفیت جلسه", ar: "جودة الاجتماعات" },
  "Signals that improve recurring meeting outcomes.": {
    fa: "نشانه‌هایی که نتیجه جلسه‌های تکراری را بهتر می‌کنند.",
    ar: "إشارات تحسّن نتائج الاجتماعات المتكررة.",
  },
  "Task triage": { fa: "مرتب‌سازی کارها", ar: "فرز المهام" },
  "Priorities, owners, due dates, and task cleanup.": {
    fa: "اولویت‌ها، مسئولان، سررسیدها و مرتب کردن کارها.",
    ar: "الأولويات والمسؤولون وتواريخ الاستحقاق وتنظيف المهام.",
  },
  "Stale tasks": { fa: "کارهای عقب‌افتاده", ar: "المهام الراكدة" },
  "Old or blocked work that needs attention.": {
    fa: "کارهای قدیمی یا متوقفی که نیاز به توجه دارند.",
    ar: "عمل قديم أو معطّل يحتاج إلى انتباه.",
  },
  "Decision to task": { fa: "تصمیم به کار", ar: "من القرار إلى المهمة" },
  "Turning decisions into concrete tracked work.": {
    fa: "تبدیل تصمیم‌ها به کارهای مشخص و پیگیری‌شده.",
    ar: "تحويل القرارات إلى عمل ملموس ومتتبَّع.",
  },
  "Weekly digest": { fa: "خلاصه هفتگی", ar: "الملخص الأسبوعي" },
  "Trends, summaries, and week-level review.": {
    fa: "روندها، خلاصه‌ها و مرور هفتگی.",
    ar: "الاتجاهات والملخصات والمراجعة الأسبوعية.",
  },
  "Decision tracking": { fa: "پیگیری تصمیم‌ها", ar: "تتبّع القرارات" },
  "Open decisions, owners, and follow-through.": {
    fa: "تصمیم‌های باز، مسئولان و پیگیری اجرا.",
    ar: "القرارات المفتوحة والمسؤولون والمتابعة.",
  },
  "Topic intelligence": { fa: "هوشمندی موضوعات", ar: "ذكاء الموضوعات" },
  "Recurring themes across meetings and tasks.": {
    fa: "موضوعات تکرارشونده در جلسه‌ها و کارها.",
    ar: "المحاور المتكررة عبر الاجتماعات والمهام.",
  },
  // Agents on this Mac
  "Couldn’t do that. Try again.": {
    fa: "انجام نشد. دوباره امتحان کنید.",
    ar: "تعذّر ذلك. حاول مرة أخرى.",
  },
  "Agents on this Mac": { fa: "عامل‌های این Mac", ar: "الوكلاء على هذا الـMac" },
  "Ask Flow for coding work and it hands it to one of these. They run on this Mac with your own plan, and ask you before anything risky.":
    {
      fa: "کار برنامه‌نویسی را از Flow بخواهید تا آن را به یکی از این‌ها بسپارد. روی همین Mac و با اشتراک خودتان اجرا می‌شوند و پیش از هر کار پرخطری از شما می‌پرسند.",
      ar: "اطلب من Flow عملًا برمجيًا فيسلّمه إلى أحد هؤلاء. يعملون على هذا الـMac باشتراكك الخاص، ويسألونك قبل أي خطوة محفوفة بالمخاطر.",
    },
  "Use first for code": { fa: "اول برای کد", ar: "الأول للبرمجة" },
  "When you don’t name an agent.": {
    fa: "وقتی نام عاملی را نمی‌برید.",
    ar: "عندما لا تذكر اسم وكيل.",
  },
  Any: { fa: "هر کدام", ar: "أيّ منها" },
  "Ask me before": { fa: "پیش از این‌ها بپرس", ar: "اسألني قبل" },
  "Edits inside the project go ahead. Reading files never asks.": {
    fa: "ویرایش‌های داخل پروژه انجام می‌شوند. خواندن فایل‌ها هرگز نمی‌پرسد.",
    ar: "التعديلات داخل المشروع تُنفَّذ مباشرة. قراءة الملفات لا تحتاج إذنًا أبدًا.",
  },
  "Every change and command waits for your OK.": {
    fa: "هر تغییر و فرمانی منتظر تأیید شما می‌ماند.",
    ar: "كل تغيير وأمر ينتظر موافقتك.",
  },
  "Agents work without stopping to ask. Flow still checks with you before anything is sent, posted, paid, booked or deleted for you.":
    {
      fa: "عامل‌ها بدون توقف برای پرسیدن کار می‌کنند. Flow فقط پیش از ارسال، انتشار، پرداخت، رزرو یا حذف چیزی از طرف شما، با شما هماهنگ می‌کند.",
      ar: "يعمل الوكلاء دون التوقف للسؤال. يتحقق Flow معك فقط قبل إرسال أو نشر أو دفع أو حجز أو حذف أي شيء نيابةً عنك.",
    },
  "Sending or paying": { fa: "ارسال یا پرداخت", ar: "الإرسال أو الدفع" },
  "Commands, pushes and PRs": {
    fa: "فرمان‌ها، push و PR",
    ar: "الأوامر والدفع وطلبات الدمج",
  },
  "Edits and commands": { fa: "ویرایش‌ها و فرمان‌ها", ar: "التعديلات والأوامر" },
  "Folders the agents work in. Say a project’s name to Flow, like “fix the login test in the desktop app”.":
    {
      fa: "پوشه‌هایی که عامل‌ها در آن‌ها کار می‌کنند. نام پروژه را به Flow بگویید، مثلاً «تست ورود را در اپ دسکتاپ درست کن».",
      ar: "المجلدات التي يعمل فيها الوكلاء. اذكر اسم المشروع لـFlow، مثل «أصلح اختبار تسجيل الدخول في تطبيق سطح المكتب».",
    },
  "Look in Documents": { fa: "جست‌وجو در Documents", ar: "ابحث في Documents" },
  "No projects yet. Add a folder with a git repo.": {
    fa: "هنوز پروژه‌ای نیست. پوشه‌ای با مخزن git اضافه کنید.",
    ar: "لا توجد مشاريع بعد. أضف مجلدًا فيه مستودع git.",
  },
  "Not installed": { fa: "نصب نشده", ar: "غير مثبّت" },
  "Signed out": { fa: "خارج شده", ar: "تم تسجيل الخروج" },
  Install: { fa: "نصب", ar: "تثبيت" },
  "Signing in…": { fa: "در حال ورود…", ar: "جارٍ تسجيل الدخول…" },
  "Sign in": { fa: "ورود", ar: "تسجيل الدخول" },
  "Let Flow use {name}": {
    fa: "اجازه به Flow برای استفاده از {name}",
    ar: "اسمح لـFlow باستخدام {name}",
  },
  // Dictation microphone
  "Your mic isn't picking up any sound": {
    fa: "میکروفون شما هیچ صدایی دریافت نمی‌کند",
    ar: "الميكروفون لا يلتقط أي صوت",
  },
  "Change mic": { fa: "تغییر میکروفون", ar: "تغيير الميكروفون" },
  "Change microphone": { fa: "تغییر میکروفون", ar: "تغيير الميكروفون" },
  "Automatic (system default)": {
    fa: "خودکار (پیش‌فرض سیستم)",
    ar: "تلقائي (الافتراضي للنظام)",
  },
  "Flow uses the highest one that's connected. Drag or use the arrows to reorder.": {
    fa: "Flow بالاترین موردی را که وصل است استفاده می‌کند. برای تغییر ترتیب بکشید یا از پیکان‌ها استفاده کنید.",
    ar: "يستخدم Flow أعلى جهاز متصل. اسحب أو استخدم الأسهم لإعادة الترتيب.",
  },
  "In use": { fa: "در حال استفاده", ar: "قيد الاستخدام" },
  "Move up": { fa: "انتقال به بالا", ar: "نقل لأعلى" },
  "Move down": { fa: "انتقال به پایین", ar: "نقل لأسفل" },
  "Mic names are hidden": {
    fa: "نام میکروفون‌ها پنهان است",
    ar: "أسماء الميكروفونات مخفية",
  },
  "Allow the mic once to see which is which.": {
    fa: "یک بار به میکروفون اجازه دهید تا ببینید کدام کدام است.",
    ar: "اسمح بالميكروفون مرة واحدة لترى أيّها أيّ.",
  },
  "Show names": { fa: "نمایش نام‌ها", ar: "إظهار الأسماء" },
  "Other devices": { fa: "دستگاه‌های دیگر", ar: "أجهزة أخرى" },
  "BlackHole, Loopback, Zoom and Teams devices carry app audio, not your voice. Flow only uses them if you rank them.": {
    fa: "دستگاه‌های BlackHole، Loopback، Zoom و Teams صدای برنامه‌ها را منتقل می‌کنند، نه صدای شما. Flow فقط وقتی از آن‌ها استفاده می‌کند که خودتان رتبه‌بندی‌شان کنید.",
    ar: "أجهزة BlackHole وLoopback وZoom وTeams تنقل صوت التطبيقات لا صوتك. لا يستخدمها Flow إلا إذا رتّبتها بنفسك.",
  },
  "Show other devices": { fa: "نمایش دستگاه‌های دیگر", ar: "إظهار الأجهزة الأخرى" },
  "Hide other devices": { fa: "پنهان کردن دستگاه‌های دیگر", ar: "إخفاء الأجهزة الأخرى" },
});
