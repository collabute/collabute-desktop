import { defineTranslations } from "@shared/i18n/translate";

/** CalDAV (iCloud and others), Calendly, Cal.com, and booking details. */
export default defineTranslations({
  // Settings tiles
  Scheduling: { fa: "زمان‌بندی", ar: "الجدولة" },
  "Adds booking details — invitee answers, event type — to your meetings. Works with or without a connected calendar.":
    {
      fa: "جزئیات رزرو، یعنی پاسخ‌های مهمان و نوع رویداد، را به جلسه‌هایتان اضافه می‌کند. با تقویم متصل یا بدون آن کار می‌کند.",
      ar: "يضيف تفاصيل الحجز، مثل إجابات المدعوين ونوع الحدث، إلى اجتماعاتك. يعمل مع تقويم متصل أو بدونه.",
    },
  "Booking details and invitee answers on your meetings": {
    fa: "جزئیات رزرو و پاسخ‌های مهمان روی جلسه‌هایتان",
    ar: "تفاصيل الحجز وإجابات المدعوين في اجتماعاتك",
  },
  "Read and add events on your iCloud calendars": {
    fa: "خواندن و افزودن رویداد در تقویم‌های iCloud شما",
    ar: "قراءة الأحداث وإضافتها في تقويمات iCloud",
  },
  "Other calendar": { fa: "تقویم دیگر", ar: "تقويم آخر" },
  "Fastmail, Yahoo, Zoho, Nextcloud, or any CalDAV server": {
    fa: "Fastmail، Yahoo، Zoho، Nextcloud یا هر سرور CalDAV",
    ar: "Fastmail أو Yahoo أو Zoho أو Nextcloud أو أي خادم CalDAV",
  },
  "Couldn't load your accounts": {
    fa: "حساب‌هایتان بارگیری نشد",
    ar: "تعذّر تحميل حساباتك",
  },
  "{count} accounts": { fa: "{count} حساب", ar: "{count} حسابات" },

  // Provider picker
  "Pick where your calendar lives. We'll walk you through the rest.": {
    fa: "انتخاب کنید تقویمتان کجاست. بقیه‌اش را قدم‌به‌قدم با شما پیش می‌رویم.",
    ar: "اختر مكان تقويمك، وسنرشدك في بقية الخطوات.",
  },
  "Your own server": { fa: "سرور خودتان", ar: "خادمك الخاص" },
  "Any CalDAV server": { fa: "هر سرور CalDAV", ar: "أي خادم CalDAV" },
  "Other CalDAV": { fa: "CalDAV دیگر", ar: "CalDAV آخر" },

  // App password guide
  "Create an app-specific password": {
    fa: "یک رمز مخصوص برنامه بسازید",
    ar: "أنشئ كلمة مرور خاصة بالتطبيق",
  },
  "Create an app password": {
    fa: "یک رمز برنامه بسازید",
    ar: "أنشئ كلمة مرور للتطبيق",
  },
  "A one-time step that takes about a minute.": {
    fa: "یک مرحلهٔ یک‌باره که حدود یک دقیقه طول می‌کشد.",
    ar: "خطوة لمرة واحدة تستغرق دقيقة تقريبًا.",
  },
  "Apple requires an app-specific password for calendar apps. It only opens your calendars, you can revoke it anytime, and Collabute never sees your Apple ID password.":
    {
      fa: "Apple برای برنامه‌های تقویم رمز مخصوص برنامه می‌خواهد. این رمز فقط به تقویم‌هایتان دسترسی می‌دهد، هر وقت بخواهید می‌توانید لغوش کنید، و Collabute هرگز رمز Apple ID شما را نمی‌بیند.",
      ar: "تطلب Apple كلمة مرور خاصة بالتطبيق لتطبيقات التقويم. فهي تفتح تقويماتك فقط، ويمكنك إلغاؤها في أي وقت، ولا يرى Collabute كلمة مرور Apple ID أبدًا.",
    },
  "{provider} asks calendar apps to use an app password. It only opens your calendars, and you can revoke it anytime.":
    {
      fa: "{provider} از برنامه‌های تقویم می‌خواهد از رمز برنامه استفاده کنند. این رمز فقط به تقویم‌هایتان دسترسی می‌دهد و هر وقت بخواهید می‌توانید لغوش کنید.",
      ar: "تطلب {provider} من تطبيقات التقويم استخدام كلمة مرور للتطبيق. فهي تفتح تقويماتك فقط، ويمكنك إلغاؤها في أي وقت.",
    },
  "Sign in at account.apple.com": {
    fa: "در account.apple.com وارد شوید",
    ar: "سجّل الدخول في account.apple.com",
  },
  "Open Sign-In and Security, then App-Specific Passwords": {
    fa: "Sign-In and Security و سپس App-Specific Passwords را باز کنید",
    ar: "افتح Sign-In and Security ثم App-Specific Passwords",
  },
  "Create one named “Collabute”": {
    fa: "یکی با نام «Collabute» بسازید",
    ar: "أنشئ واحدة باسم «Collabute»",
  },
  "Copy the password it shows you": {
    fa: "رمزی را که نشان می‌دهد کپی کنید",
    ar: "انسخ كلمة المرور التي تظهر لك",
  },
  "Open Settings, then Privacy & Security": {
    fa: "Settings و سپس Privacy & Security را باز کنید",
    ar: "افتح Settings ثم Privacy & Security",
  },
  "Under Integrations, choose App passwords": {
    fa: "در بخش Integrations، گزینهٔ App passwords را انتخاب کنید",
    ar: "ضمن Integrations، اختر App passwords",
  },
  "Create one with “Calendars (CalDAV)” access": {
    fa: "یکی با دسترسی «Calendars (CalDAV)» بسازید",
    ar: "أنشئ واحدة بصلاحية «Calendars (CalDAV)»",
  },
  "Open Account security in your Yahoo account": {
    fa: "در حساب Yahoo بخش Account security را باز کنید",
    ar: "افتح Account security في حساب Yahoo",
  },
  "Choose Generate app password": {
    fa: "گزینهٔ Generate app password را انتخاب کنید",
    ar: "اختر Generate app password",
  },
  "Name it “Collabute”": {
    fa: "نامش را «Collabute» بگذارید",
    ar: "سمّها «Collabute»",
  },
  "Open Zoho Accounts, then Security": {
    fa: "Zoho Accounts و سپس Security را باز کنید",
    ar: "افتح Zoho Accounts ثم Security",
  },
  "Choose App passwords, then Generate new password": {
    fa: "App passwords و سپس Generate new password را انتخاب کنید",
    ar: "اختر App passwords ثم Generate new password",
  },
  "Open Settings, then Security": {
    fa: "Settings و سپس Security را باز کنید",
    ar: "افتح Settings ثم Security",
  },
  "Under Devices & sessions, type “Collabute”": {
    fa: "در بخش Devices & sessions، «Collabute» را بنویسید",
    ar: "ضمن Devices & sessions، اكتب «Collabute»",
  },
  "Choose Create new app password": {
    fa: "گزینهٔ Create new app password را انتخاب کنید",
    ar: "اختر Create new app password",
  },
  "Don't see App-Specific Passwords? Turn on two-factor authentication for your Apple Account first.":
    {
      fa: "App-Specific Passwords را نمی‌بینید؟ اول احراز هویت دومرحله‌ای را برای حساب Apple خود روشن کنید.",
      ar: "لا ترى App-Specific Passwords؟ فعّل المصادقة الثنائية لحساب Apple أولًا.",
    },
  "Open Apple Account": { fa: "باز کردن حساب Apple", ar: "فتح حساب Apple" },
  "Show me how": { fa: "نشانم بده چطور", ar: "أرني الطريقة" },
  "Open Yahoo account security": {
    fa: "باز کردن امنیت حساب Yahoo",
    ar: "فتح أمان حساب Yahoo",
  },
  "Open Zoho Accounts": {
    fa: "باز کردن Zoho Accounts",
    ar: "فتح Zoho Accounts",
  },
  "I already have one": { fa: "از قبل دارم", ar: "لديّ واحدة بالفعل" },

  // Credentials
  "Connect a CalDAV calendar": {
    fa: "اتصال یک تقویم CalDAV",
    ar: "ربط تقويم CalDAV",
  },
  "Use your Apple ID email and the app-specific password you just made.": {
    fa: "از ایمیل Apple ID و رمز مخصوص برنامه‌ای که همین الان ساختید استفاده کنید.",
    ar: "استخدم بريد Apple ID وكلمة المرور الخاصة بالتطبيق التي أنشأتها للتو.",
  },
  "Use the sign-in details your provider gives calendar apps.": {
    fa: "از اطلاعات ورودی استفاده کنید که سرویس‌دهنده‌تان به برنامه‌های تقویم می‌دهد.",
    ar: "استخدم بيانات الدخول التي يمنحها مزوّدك لتطبيقات التقويم.",
  },
  "Use your {provider} sign-in and the app password.": {
    fa: "از اطلاعات ورود {provider} و رمز برنامه استفاده کنید.",
    ar: "استخدم بيانات دخول {provider} وكلمة مرور التطبيق.",
  },
  "We opened {provider} in your browser. Paste the password here when you have it.":
    {
      fa: "{provider} را در مرورگرتان باز کردیم. وقتی رمز را گرفتید، اینجا جای‌گذاری کنید.",
      ar: "فتحنا {provider} في متصفحك. الصق كلمة المرور هنا عندما تحصل عليها.",
    },
  "Apple ID email": { fa: "ایمیل Apple ID", ar: "بريد Apple ID" },
  "Fastmail email": { fa: "ایمیل Fastmail", ar: "بريد Fastmail" },
  "Yahoo email": { fa: "ایمیل Yahoo", ar: "بريد Yahoo" },
  "Zoho email": { fa: "ایمیل Zoho", ar: "بريد Zoho" },
  "Nextcloud username": {
    fa: "نام کاربری Nextcloud",
    ar: "اسم مستخدم Nextcloud",
  },
  "Email or username": {
    fa: "ایمیل یا نام کاربری",
    ar: "البريد أو اسم المستخدم",
  },
  "Server address": { fa: "نشانی سرور", ar: "عنوان الخادم" },
  "The address you use to open Nextcloud in a browser.": {
    fa: "نشانی‌ای که با آن Nextcloud را در مرورگر باز می‌کنید.",
    ar: "العنوان الذي تفتح به Nextcloud في المتصفح.",
  },
  "Your provider lists this as the CalDAV or server address.": {
    fa: "سرویس‌دهنده‌تان این را با عنوان نشانی CalDAV یا نشانی سرور معرفی می‌کند.",
    ar: "يذكر مزوّدك هذا باسم عنوان CalDAV أو عنوان الخادم.",
  },
  "App-specific password": {
    fa: "رمز مخصوص برنامه",
    ar: "كلمة مرور خاصة بالتطبيق",
  },
  "App password": { fa: "رمز برنامه", ar: "كلمة مرور التطبيق" },
  Password: { fa: "رمز عبور", ar: "كلمة المرور" },
  "Paste your app password": {
    fa: "رمز برنامه را جای‌گذاری کنید",
    ar: "الصق كلمة مرور التطبيق",
  },
  "Paste it as shown. Spaces or dashes are fine.": {
    fa: "همان‌طور که نشان داده شده جای‌گذاری کنید. فاصله یا خط تیره مشکلی ندارد.",
    ar: "الصقها كما تظهر. لا بأس بالمسافات أو الشرطات.",
  },
  "Paste it as shown. Spaces are fine.": {
    fa: "همان‌طور که نشان داده شده جای‌گذاری کنید. فاصله مشکلی ندارد.",
    ar: "الصقها كما تظهر. لا بأس بالمسافات.",
  },
  "If your account uses two-step sign-in, use an app password.": {
    fa: "اگر حسابتان ورود دومرحله‌ای دارد، از رمز برنامه استفاده کنید.",
    ar: "إذا كان حسابك يستخدم تسجيل الدخول بخطوتين، فاستخدم كلمة مرور للتطبيق.",
  },
  "App-specific passwords look like xxxx-xxxx-xxxx-xxxx.": {
    fa: "رمزهای مخصوص برنامه شبیه xxxx-xxxx-xxxx-xxxx هستند.",
    ar: "تبدو كلمات المرور الخاصة بالتطبيقات هكذا: xxxx-xxxx-xxxx-xxxx.",
  },
  "Show password": { fa: "نمایش رمز", ar: "إظهار كلمة المرور" },
  "Hide password": { fa: "پنهان کردن رمز", ar: "إخفاء كلمة المرور" },
  "Collabute only uses this to read and add events on your calendars.": {
    fa: "Collabute فقط برای خواندن و افزودن رویداد در تقویم‌هایتان از این استفاده می‌کند.",
    ar: "يستخدم Collabute هذا فقط لقراءة الأحداث وإضافتها في تقويماتك.",
  },
  "Collabute only uses this to read and add events on your calendars. Revoke it anytime from your {provider} account.":
    {
      fa: "Collabute فقط برای خواندن و افزودن رویداد در تقویم‌هایتان از این استفاده می‌کند. هر وقت بخواهید از حساب {provider} لغوش کنید.",
      ar: "يستخدم Collabute هذا فقط لقراءة الأحداث وإضافتها في تقويماتك. يمكنك إلغاؤه في أي وقت من حساب {provider}.",
    },
  "Finding your calendars…": {
    fa: "در حال پیدا کردن تقویم‌هایتان…",
    ar: "جارٍ العثور على تقويماتك…",
  },

  // Validation and errors
  "Enter the email you use with {provider}.": {
    fa: "ایمیلی را که با {provider} استفاده می‌کنید وارد کنید.",
    ar: "أدخل البريد الذي تستخدمه مع {provider}.",
  },
  "Enter your username.": {
    fa: "نام کاربری‌تان را وارد کنید.",
    ar: "أدخل اسم المستخدم.",
  },
  "That's longer than any account name we can use.": {
    fa: "این از هر نام حسابی که بتوانیم استفاده کنیم طولانی‌تر است.",
    ar: "هذا أطول من أي اسم حساب يمكننا استخدامه.",
  },
  "Enter a server address like https://cloud.example.com.": {
    fa: "نشانی سروری مثل https://cloud.example.com وارد کنید.",
    ar: "أدخل عنوان خادم مثل https://cloud.example.com.",
  },
  "Paste the password to connect.": {
    fa: "برای اتصال، رمز را جای‌گذاری کنید.",
    ar: "الصق كلمة المرور للربط.",
  },
  "That password is longer than we can accept.": {
    fa: "این رمز طولانی‌تر از حدی است که می‌پذیریم.",
    ar: "كلمة المرور هذه أطول مما يمكننا قبوله.",
  },
  "Apple didn't accept that password. Make sure it's an app-specific password, not your Apple ID password.":
    {
      fa: "Apple این رمز را نپذیرفت. مطمئن شوید رمز مخصوص برنامه است، نه رمز Apple ID شما.",
      ar: "لم تقبل Apple كلمة المرور هذه. تأكد من أنها كلمة مرور خاصة بالتطبيق وليست كلمة مرور Apple ID.",
    },
  "{provider} didn't accept that password. Make sure it's an app password, not your account password.":
    {
      fa: "{provider} این رمز را نپذیرفت. مطمئن شوید رمز برنامه است، نه رمز حسابتان.",
      ar: "لم تقبل {provider} كلمة المرور هذه. تأكد من أنها كلمة مرور للتطبيق وليست كلمة مرور حسابك.",
    },
  "The server didn't accept that username and password. If your account uses two-step sign-in, use an app password.":
    {
      fa: "سرور این نام کاربری و رمز را نپذیرفت. اگر حسابتان ورود دومرحله‌ای دارد، از رمز برنامه استفاده کنید.",
      ar: "لم يقبل الخادم اسم المستخدم وكلمة المرور هذين. إذا كان حسابك يستخدم تسجيل الدخول بخطوتين، فاستخدم كلمة مرور للتطبيق.",
    },
  "We couldn't find your calendar server on our own. Add its address below and we'll try again.":
    {
      fa: "نتوانستیم سرور تقویمتان را خودمان پیدا کنیم. نشانی‌اش را پایین وارد کنید تا دوباره امتحان کنیم.",
      ar: "لم نتمكن من العثور على خادم تقويمك بأنفسنا. أضف عنوانه أدناه وسنحاول مرة أخرى.",
    },
  "We couldn't reach that server. Check the address and try again.": {
    fa: "به آن سرور دسترسی پیدا نکردیم. نشانی را بررسی کنید و دوباره امتحان کنید.",
    ar: "تعذّر الوصول إلى ذلك الخادم. تحقّق من العنوان وحاول مرة أخرى.",
  },
  "We couldn't reach {provider} right now. Try again in a minute.": {
    fa: "الان به {provider} دسترسی نداریم. یک دقیقهٔ دیگر دوباره امتحان کنید.",
    ar: "تعذّر الوصول إلى {provider} الآن. حاول مرة أخرى بعد دقيقة.",
  },
  "That address doesn't look like a CalDAV server. Check your provider's help for its CalDAV address.":
    {
      fa: "این نشانی شبیه سرور CalDAV نیست. نشانی CalDAV را در راهنمای سرویس‌دهنده‌تان پیدا کنید.",
      ar: "لا يبدو هذا العنوان خادم CalDAV. راجع مساعدة مزوّدك لمعرفة عنوان CalDAV.",
    },
  "{provider} is asking us to slow down. Wait a minute, then try again.": {
    fa: "{provider} از ما می‌خواهد آهسته‌تر پیش برویم. یک دقیقه صبر کنید و دوباره امتحان کنید.",
    ar: "تطلب منا {provider} التمهّل. انتظر دقيقة ثم حاول مرة أخرى.",
  },
  "You're offline. Reconnect to the internet and try again.": {
    fa: "آفلاین هستید. دوباره به اینترنت وصل شوید و امتحان کنید.",
    ar: "أنت غير متصل. أعد الاتصال بالإنترنت وحاول مرة أخرى.",
  },
  "Your Collabute session ended. Sign in again, then retry.": {
    fa: "نشست Collabute شما تمام شد. دوباره وارد شوید و امتحان کنید.",
    ar: "انتهت جلسة Collabute. سجّل الدخول مجددًا ثم أعد المحاولة.",
  },
  "Check the details above and try again.": {
    fa: "جزئیات بالا را بررسی کنید و دوباره امتحان کنید.",
    ar: "تحقّق من التفاصيل أعلاه وحاول مرة أخرى.",
  },
  "Something went wrong while connecting your calendar. Try again.": {
    fa: "هنگام اتصال تقویمتان مشکلی پیش آمد. دوباره امتحان کنید.",
    ar: "حدث خطأ أثناء ربط تقويمك. حاول مرة أخرى.",
  },

  // Calendar picker
  "Choose calendars": { fa: "انتخاب تقویم‌ها", ar: "اختر التقويمات" },
  "Manage calendars": { fa: "مدیریت تقویم‌ها", ar: "إدارة التقويمات" },
  "Pick what Collabute should see from {account}.": {
    fa: "انتخاب کنید Collabute چه چیزهایی از {account} را ببیند.",
    ar: "اختر ما يراه Collabute من {account}.",
  },
  "Connected as {account}.": {
    fa: "با {account} متصل شد.",
    ar: "تم الربط باسم {account}.",
  },
  "Calendars to sync": {
    fa: "تقویم‌های همگام‌سازی",
    ar: "التقويمات المراد مزامنتها",
  },
  "Untitled calendar": { fa: "تقویم بدون عنوان", ar: "تقويم بلا عنوان" },
  "Read-only": { fa: "فقط خواندنی", ar: "للقراءة فقط" },
  "New events go to": {
    fa: "رویدادهای جدید به",
    ar: "تُضاف الأحداث الجديدة إلى",
  },
  "Choose a calendar": { fa: "یک تقویم انتخاب کنید", ar: "اختر تقويمًا" },
  "None of the selected calendars accept new events. Turn on a calendar that isn't read-only to pick one.":
    {
      fa: "هیچ‌کدام از تقویم‌های انتخاب‌شده رویداد جدید نمی‌پذیرند. برای انتخاب، تقویمی را روشن کنید که فقط خواندنی نیست.",
      ar: "لا يقبل أي من التقويمات المحددة أحداثًا جديدة. فعّل تقويمًا ليس للقراءة فقط لتختاره.",
    },
  "We connected the account but didn't find any calendars yet. New calendars show up here once they exist.":
    {
      fa: "حساب را وصل کردیم اما هنوز تقویمی پیدا نکردیم. تقویم‌های جدید به محض ساخته شدن اینجا نمایش داده می‌شوند.",
      ar: "ربطنا الحساب لكن لم نجد أي تقويمات بعد. ستظهر التقويمات الجديدة هنا فور إنشائها.",
    },

  // Success
  "You're all set": { fa: "همه‌چیز آماده است", ar: "كل شيء جاهز" },
  "Your events will show up in Collabute in about a minute.": {
    fa: "رویدادهایتان حدود یک دقیقهٔ دیگر در Collabute نمایش داده می‌شوند.",
    ar: "ستظهر أحداثك في Collabute خلال دقيقة تقريبًا.",
  },
  "Your calendar is connected.": {
    fa: "تقویمتان متصل شد.",
    ar: "تم ربط تقويمك.",
  },
  "1 calendar from {account} is syncing.": {
    fa: "۱ تقویم از {account} در حال همگام‌سازی است.",
    ar: "تتم مزامنة تقويم واحد من {account}.",
  },
  "{count} calendars from {account} are syncing.": {
    fa: "{count} تقویم از {account} در حال همگام‌سازی است.",
    ar: "تتم مزامنة {count} تقويمات من {account}.",
  },

  // Accounts and reconnect
  "1 calendar syncing": {
    fa: "۱ تقویم در حال همگام‌سازی",
    ar: "مزامنة تقويم واحد",
  },
  "{count} calendars syncing": {
    fa: "{count} تقویم در حال همگام‌سازی",
    ar: "مزامنة {count} تقويمات",
  },
  "Synced {when}": { fa: "همگام‌سازی {when}", ar: "تمت المزامنة {when}" },
  "{provider} stopped accepting the saved password.": {
    fa: "{provider} دیگر رمز ذخیره‌شده را نمی‌پذیرد.",
    ar: "توقفت {provider} عن قبول كلمة المرور المحفوظة.",
  },
  "Last sync had a problem. We'll keep retrying.": {
    fa: "آخرین همگام‌سازی با مشکل روبه‌رو شد. دوباره امتحان می‌کنیم.",
    ar: "واجهت آخر مزامنة مشكلة. سنواصل المحاولة.",
  },
  "Disconnect {name}?": {
    fa: "اتصال {name} قطع شود؟",
    ar: "قطع اتصال {name}؟",
  },
  "Events from this account stop syncing to Collabute.": {
    fa: "رویدادهای این حساب دیگر با Collabute همگام نمی‌شوند.",
    ar: "ستتوقف مزامنة أحداث هذا الحساب مع Collabute.",
  },
  "Add another account": { fa: "افزودن حساب دیگر", ar: "إضافة حساب آخر" },
  "Apple stopped accepting the saved password. Create a new app-specific password and paste it here.":
    {
      fa: "Apple دیگر رمز ذخیره‌شده را نمی‌پذیرد. یک رمز مخصوص برنامهٔ جدید بسازید و اینجا جای‌گذاری کنید.",
      ar: "توقفت Apple عن قبول كلمة المرور المحفوظة. أنشئ كلمة مرور جديدة خاصة بالتطبيق والصقها هنا.",
    },
  "{provider} stopped accepting the saved password. Paste a new one to keep your calendars syncing.":
    {
      fa: "{provider} دیگر رمز ذخیره‌شده را نمی‌پذیرد. برای ادامهٔ همگام‌سازی تقویم‌ها، رمز جدیدی جای‌گذاری کنید.",
      ar: "توقفت {provider} عن قبول كلمة المرور المحفوظة. الصق كلمة مرور جديدة لتستمر مزامنة تقويماتك.",
    },

  // Calendly / Cal.com
  "You chose not to give Collabute access to {provider}. Connect again whenever you're ready.":
    {
      fa: "تصمیم گرفتید به Collabute دسترسی {provider} ندهید. هر وقت آماده بودید دوباره وصل شوید.",
      ar: "اخترت عدم منح Collabute صلاحية الوصول إلى {provider}. أعد الربط متى كنت مستعدًا.",
    },
  "Updates every 15 minutes on Calendly's free plan.": {
    fa: "در طرح رایگان Calendly هر ۱۵ دقیقه به‌روز می‌شود.",
    ar: "يتم التحديث كل 15 دقيقة في خطة Calendly المجانية.",
  },

  // Booking details on meetings
  "Booking details": { fa: "جزئیات رزرو", ar: "تفاصيل الحجز" },
  "Booked via {source}": {
    fa: "رزروشده با {source}",
    ar: "محجوز عبر {source}",
  },
  "Booked by {names}": { fa: "رزرو توسط {names}", ar: "حجزه {names}" },
  "{first} and {second}": { fa: "{first} و {second}", ar: "{first} و{second}" },
  "{first} and {count} others": {
    fa: "{first} و {count} نفر دیگر",
    ar: "{first} و{count} آخرون",
  },
  "Booking answers ({count})": {
    fa: "پاسخ‌های رزرو ({count})",
    ar: "إجابات الحجز ({count})",
  },
  Reschedule: { fa: "تغییر زمان", ar: "إعادة الجدولة" },
  "Cancel booking": { fa: "لغو رزرو", ar: "إلغاء الحجز" },

  // Chat: CalDAV event cards
  "Adds to {calendar} · {source}": {
    fa: "افزودن به {calendar} · {source}",
    ar: "إضافة إلى {calendar} · {source}",
  },
  "{calendar} · {source}": {
    fa: "{calendar} · {source}",
    ar: "{calendar} · {source}",
  },
  "Delete event": { fa: "حذف رویداد", ar: "حذف الحدث" },
  "Delete series": { fa: "حذف کل مجموعه", ar: "حذف السلسلة" },
  "Failed to delete event": {
    fa: "حذف رویداد ناموفق بود",
    ar: "تعذّر حذف الحدث",
  },
  "Tell the assistant which calendar to use:": {
    fa: "به دستیار بگویید از کدام تقویم استفاده کند:",
    ar: "أخبر المساعد بالتقويم الذي يستخدمه:",
  },
  "Available calendars": { fa: "تقویم‌های موجود", ar: "التقويمات المتاحة" },
  "Deleting calendar event…": {
    fa: "در حال حذف رویداد تقویم…",
    ar: "جارٍ حذف حدث التقويم…",
  },
  "Delete every event in this repeating series from your calendar? This can't be undone.":
    {
      fa: "همهٔ رویدادهای این مجموعهٔ تکرارشونده از تقویمتان حذف شود؟ این کار برگشت‌پذیر نیست.",
      ar: "هل تريد حذف كل أحداث هذه السلسلة المتكررة من تقويمك؟ لا يمكن التراجع عن ذلك.",
    },
  "Delete this event from your calendar?": {
    fa: "این رویداد از تقویمتان حذف شود؟",
    ar: "هل تريد حذف هذا الحدث من تقويمك؟",
  },
  "Changes apply to every event in this repeating series.": {
    fa: "تغییرات روی همهٔ رویدادهای این مجموعهٔ تکرارشونده اعمال می‌شود.",
    ar: "تنطبق التغييرات على كل أحداث هذه السلسلة المتكررة.",
  },
  "Time zone: {zone}": {
    fa: "منطقهٔ زمانی: {zone}",
    ar: "المنطقة الزمنية: {zone}",
  },
  "Event deleted": { fa: "رویداد حذف شد", ar: "تم حذف الحدث" },
  "Event deletion cancelled": {
    fa: "حذف رویداد لغو شد",
    ar: "تم إلغاء حذف الحدث",
  },

  // Chat: Calendly / Cal.com booking cards
  "Book meeting": { fa: "رزرو جلسه", ar: "حجز اجتماع" },
  "Reschedule booking": { fa: "تغییر زمان رزرو", ar: "إعادة جدولة الحجز" },
  "Create scheduling link": {
    fa: "ساخت لینک زمان‌بندی",
    ar: "إنشاء رابط جدولة",
  },
  "Send a scheduling link instead": {
    fa: "به‌جایش لینک زمان‌بندی بفرست",
    ar: "أرسل رابط جدولة بدلًا من ذلك",
  },
  "Reusable link": { fa: "لینک چندبارمصرف", ar: "رابط قابل لإعادة الاستخدام" },
  "Single-use link: works for one booking": {
    fa: "لینک یک‌بارمصرف: فقط برای یک رزرو کار می‌کند",
    ar: "رابط لمرة واحدة: يصلح لحجز واحد",
  },
  "With {name} ({email})": {
    fa: "با {name} ({email})",
    ar: "مع {name} ({email})",
  },
  "With {email}": { fa: "با {email}", ar: "مع {email}" },
  "Their time: {time} ({zone})": {
    fa: "به وقت آن‌ها: {time} ({zone})",
    ar: "بتوقيتهم: {time} ({zone})",
  },
  Guests: { fa: "مهمانان", ar: "الضيوف" },
  "Cancel this booking? The invitee is notified and the time frees up.": {
    fa: "این رزرو لغو شود؟ به مهمان اطلاع داده می‌شود و آن زمان آزاد می‌شود.",
    ar: "هل تريد إلغاء هذا الحجز؟ سيُبلَّغ المدعو ويصبح الوقت متاحًا.",
  },
  "Reason: {reason}": { fa: "دلیل: {reason}", ar: "السبب: {reason}" },
  "Currently {time}": { fa: "الان: {time}", ar: "حاليًا: {time}" },
  "Booked meeting": { fa: "جلسهٔ رزروشده", ar: "اجتماع محجوز" },
  Booking: { fa: "رزرو", ar: "حجز" },
  "Move to {time}": { fa: "انتقال به {time}", ar: "نقل إلى {time}" },
  "Create link": { fa: "ساخت لینک", ar: "إنشاء الرابط" },
  "Booking the meeting…": {
    fa: "در حال رزرو جلسه…",
    ar: "جارٍ حجز الاجتماع…",
  },
  "Cancelling the booking…": {
    fa: "در حال لغو رزرو…",
    ar: "جارٍ إلغاء الحجز…",
  },
  "Rescheduling…": { fa: "در حال تغییر زمان…", ar: "جارٍ إعادة الجدولة…" },
  "Creating the link…": { fa: "در حال ساخت لینک…", ar: "جارٍ إنشاء الرابط…" },
  "Scheduling link ready": {
    fa: "لینک زمان‌بندی آماده است",
    ar: "رابط الجدولة جاهز",
  },
  "Meeting booked": { fa: "جلسه رزرو شد", ar: "تم حجز الاجتماع" },
  "Open meeting link": { fa: "باز کردن لینک جلسه", ar: "فتح رابط الاجتماع" },
  "Booked for {time}": { fa: "رزرو برای {time}", ar: "محجوز في {time}" },
  "Reschedule link ready": {
    fa: "لینک تغییر زمان آماده است",
    ar: "رابط إعادة الجدولة جاهز",
  },
  Rescheduled: { fa: "زمانش تغییر کرد", ar: "تمت إعادة الجدولة" },
  "Open reschedule page": {
    fa: "باز کردن صفحهٔ تغییر زمان",
    ar: "فتح صفحة إعادة الجدولة",
  },
  "Now {time}": { fa: "اکنون: {time}", ar: "الآن: {time}" },
  "Booking action cancelled": {
    fa: "اقدام رزرو لغو شد",
    ar: "تم إلغاء إجراء الحجز",
  },
  "Keep booking": { fa: "رزرو بماند", ar: "الإبقاء على الحجز" },
  "Calendly didn't return a reschedule link for this booking.": {
    fa: "Calendly برای این رزرو لینک تغییر زمان برنگرداند.",
    ar: "لم يُرجع Calendly رابط إعادة جدولة لهذا الحجز.",
  },
  "Calendly reschedules on its own page. Pick a new time there.": {
    fa: "Calendly تغییر زمان را در صفحهٔ خودش انجام می‌دهد. زمان جدید را آنجا انتخاب کنید.",
    ar: "يعيد Calendly الجدولة من صفحته الخاصة. اختر وقتًا جديدًا هناك.",
  },
  "Scheduling link": { fa: "لینک زمان‌بندی", ar: "رابط الجدولة" },
});
