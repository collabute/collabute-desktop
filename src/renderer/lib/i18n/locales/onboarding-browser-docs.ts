import { defineTranslations } from "@shared/i18n/translate";

/** Sign-in, onboarding, permissions, pricing gate, and the built-in browser. */
export default defineTranslations({
  // Sign in
  "Stay on": { fa: "همیشه", ar: "ابقَ" },
  "the same page": { fa: "در یک صفحه", ar: "على الصفحة نفسها" },
  "A teammate with a memory. Sign in and pick up where your team left off.": {
    fa: "هم‌تیمی‌ای با حافظه. وارد شوید و از همان جایی که تیمتان رها کرده ادامه دهید.",
    ar: "زميل بذاكرة. سجّل الدخول وتابع من حيث توقف فريقك.",
  },
  "Continue with Collabute": {
    fa: "ادامه با Collabute",
    ar: "المتابعة مع Collabute",
  },
  "Opening your browser…": {
    fa: "در حال باز کردن مرورگر…",
    ar: "جارٍ فتح متصفحك…",
  },
  "Waiting for your browser…": {
    fa: "در انتظار مرورگر…",
    ar: "بانتظار متصفحك…",
  },
  "Finish signing in in the browser window we opened.": {
    fa: "ورود را در پنجره مرورگری که باز کردیم کامل کنید.",
    ar: "أكمل تسجيل الدخول في نافذة المتصفح التي فتحناها.",
  },
  "Open it again": { fa: "دوباره باز کن", ar: "افتحها مجددًا" },
  "New here? The same button sets up your account.": {
    fa: "تازه‌وارد هستید؟ همین دکمه حسابتان را می‌سازد.",
    ar: "جديد هنا؟ الزر نفسه ينشئ حسابك.",
  },
  "By continuing you agree to the {terms} and {privacy}.": {
    fa: "با ادامه دادن، {terms} و {privacy} را می‌پذیرید.",
    ar: "بالمتابعة، أنت توافق على {terms} و{privacy}.",
  },
  Terms: { fa: "شرایط", ar: "الشروط" },
  "I agree to the {terms}.": {
    fa: "{terms} را می‌پذیرم.",
    ar: "أوافق على {terms}.",
  },

  // Onboarding
  "Setup steps": { fa: "مراحل راه‌اندازی", ar: "خطوات الإعداد" },
  "Failed to complete onboarding": {
    fa: "تکمیل آشنایی انجام نشد",
    ar: "فشل إكمال التهيئة",
  },
  "Connection failed. Please check your internet connection and try again.": {
    fa: "اتصال برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.",
    ar: "فشل الاتصال. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.",
  },
  "Please check your input and try again.": {
    fa: "ورودی را بررسی کنید و دوباره امتحان کنید.",
    ar: "تحقق من المدخلات وحاول مرة أخرى.",
  },
  "Something went wrong. Please try again in a moment.": {
    fa: "مشکلی پیش آمد. کمی بعد دوباره امتحان کنید.",
    ar: "حدث خطأ ما. يُرجى المحاولة بعد لحظات.",
  },
  "An error occurred": { fa: "خطایی رخ داد", ar: "حدث خطأ" },
  "“A teammate with a memory. It picks up what the team drops.”": {
    fa: "«هم‌تیمی‌ای با حافظه. آنچه از دست تیم می‌افتد را برمی‌دارد.»",
    ar: "«زميل بذاكرة. يلتقط ما يُسقطه الفريق.»",
  },
  "Welcome, {name}.": { fa: "خوش آمدید، {name}.", ar: "أهلًا بك، {name}." },
  "Welcome.": { fa: "خوش آمدید.", ar: "أهلًا بك." },
  "{team} is waiting.": { fa: "{team} منتظر است.", ar: "{team} بانتظارك." },
  "Your team is waiting.": { fa: "تیمتان منتظر است.", ar: "فريقك بانتظارك." },
  "Let's set up your desk.": {
    fa: "بیایید میزتان را آماده کنیم.",
    ar: "لنجهّز مكتبك.",
  },
  "A couple of details, so your teammates' Collabute knows who you are.": {
    fa: "چند جزئیات، تا Collabute هم‌تیمی‌هایتان بداند شما کیستید.",
    ar: "بعض التفاصيل، ليعرف Collabute الخاص بزملائك من أنت.",
  },
  "Three quick details, so your teammate knows who it's working with.": {
    fa: "سه جزئیات کوتاه، تا هم‌تیمی‌تان بداند با چه کسی کار می‌کند.",
    ar: "ثلاث تفاصيل سريعة، ليعرف زميلك مع من يعمل.",
  },
  CEO: { fa: "مدیرعامل", ar: "الرئيس التنفيذي" },
  CTO: { fa: "مدیر فنی", ar: "المدير التقني" },
  Founder: { fa: "بنیان‌گذار", ar: "مؤسس" },
  "Engineering Manager": { fa: "مدیر مهندسی", ar: "مدير هندسة" },
  "Product Manager": { fa: "مدیر محصول", ar: "مدير منتج" },
  Engineer: { fa: "مهندس", ar: "مهندس" },
  Designer: { fa: "طراح", ar: "مصمم" },
  Other: { fa: "سایر", ar: "أخرى" },
  "Your name": { fa: "نام شما", ar: "اسمك" },
  "{count}/{max}": { fa: "{count}/{max}", ar: "{count}/{max}" },
  "Your full name": { fa: "نام کامل شما", ar: "اسمك الكامل" },
  "Name must be at least 2 characters": {
    fa: "نام باید دست‌کم ۲ نویسه باشد",
    ar: "يجب أن يتكوّن الاسم من حرفين على الأقل",
  },
  Company: { fa: "شرکت", ar: "الشركة" },
  "Where you work": { fa: "محل کار شما", ar: "مكان عملك" },
  "Company name must be at least 2 characters": {
    fa: "نام شرکت باید دست‌کم ۲ نویسه باشد",
    ar: "يجب أن يتكوّن اسم الشركة من حرفين على الأقل",
  },
  "Your role": { fa: "نقش شما", ar: "دورك" },
  "What you do": { fa: "کاری که می‌کنید", ar: "ما تعمله" },
  "How did you hear about us?": {
    fa: "از کجا با ما آشنا شدید؟",
    ar: "كيف سمعت عنا؟",
  },
  "Where did you find us?": {
    fa: "کجا ما را پیدا کردید؟",
    ar: "أين وجدتنا؟",
  },
  ChatGPT: { fa: "ChatGPT", ar: "ChatGPT" },
  Claude: { fa: "Claude", ar: "Claude" },
  Perplexity: { fa: "Perplexity", ar: "Perplexity" },
  "Google search": { fa: "جستجوی گوگل", ar: "بحث Google" },
  Reddit: { fa: "Reddit", ar: "Reddit" },
  YouTube: { fa: "یوتیوب", ar: "يوتيوب" },
  "X / Twitter": { fa: "X / توییتر", ar: "X / تويتر" },
  "Product Hunt": { fa: "Product Hunt", ar: "Product Hunt" },
  "Hacker News": { fa: "Hacker News", ar: "Hacker News" },
  "Friend or colleague": { fa: "دوست یا همکار", ar: "صديق أو زميل" },
  "Please select or enter your role": {
    fa: "نقش خود را انتخاب یا وارد کنید",
    ar: "يُرجى اختيار دورك أو إدخاله",
  },
  "I agree to the {terms} and {privacy}.": {
    fa: "{terms} و {privacy} را می‌پذیرم.",
    ar: "أوافق على {terms} و{privacy}.",
  },
  "Terms and Conditions": { fa: "شرایط و ضوابط", ar: "الشروط والأحكام" },
  "Privacy Policy": { fa: "سیاست حریم خصوصی", ar: "سياسة الخصوصية" },
  "You must accept the Terms and Privacy Policy to continue.": {
    fa: "برای ادامه باید شرایط و سیاست حریم خصوصی را بپذیرید.",
    ar: "يجب قبول الشروط وسياسة الخصوصية للمتابعة.",
  },
  "Setting up…": { fa: "در حال راه‌اندازی…", ar: "جارٍ الإعداد…" },
  "Takes about a minute": {
    fa: "حدود یک دقیقه طول می‌کشد",
    ar: "يستغرق نحو دقيقة",
  },

  // Profile memory preview
  "{name} is an {role} at {company}.": {
    fa: "{name} {role} در {company} است.",
    ar: "{name} يعمل {role} في {company}.",
  },
  "{name} is a {role} at {company}.": {
    fa: "{name} {role} در {company} است.",
    ar: "{name} يعمل {role} في {company}.",
  },
  "{name} is an {role}.": {
    fa: "{name} {role} است.",
    ar: "{name} يعمل {role}.",
  },
  "{name} is a {role}.": {
    fa: "{name} {role} است.",
    ar: "{name} يعمل {role}.",
  },
  "{name} works at {company}.": {
    fa: "{name} در {company} کار می‌کند.",
    ar: "{name} يعمل في {company}.",
  },
  "{name} is setting up Collabute.": {
    fa: "{name} در حال راه‌اندازی Collabute است.",
    ar: "{name} يُعدّ Collabute.",
  },
  "You're an {role} at {company}.": {
    fa: "شما {role} در {company} هستید.",
    ar: "أنت {role} في {company}.",
  },
  "You're a {role} at {company}.": {
    fa: "شما {role} در {company} هستید.",
    ar: "أنت {role} في {company}.",
  },
  "You're an {role}.": { fa: "شما {role} هستید.", ar: "أنت {role}." },
  "You're a {role}.": { fa: "شما {role} هستید.", ar: "أنت {role}." },
  "You work at {company}.": {
    fa: "شما در {company} کار می‌کنید.",
    ar: "أنت تعمل في {company}.",
  },
  "Tell us who you are, and it stays with you.": {
    fa: "بگویید چه کسی هستید، و همراهتان می‌ماند.",
    ar: "أخبرنا من أنت، وسيبقى ذلك معك.",
  },
  "Collabute remembers": {
    fa: "Collabute به خاطر می‌سپارد",
    ar: "Collabute يتذكّر",
  },
  "from your profile · just now": {
    fa: "از پروفایل شما · همین الان",
    ar: "من ملفك الشخصي · الآن",
  },
  "{filled} of {total} details": {
    fa: "{filled} از {total} جزئیات",
    ar: "{filled} من {total} تفاصيل",
  },

  // Permissions
  Optional: { fa: "اختیاری", ar: "اختياري" },
  "Open Preferences": { fa: "باز کردن تنظیمات سیستم", ar: "فتح التفضيلات" },
  Enable: { fa: "فعال کردن", ar: "تفعيل" },
  "macOS controls the permission above. Collabute will ask first, then open System Settings only if you still need to enable it there.":
    {
      fa: "macOS این مجوز را کنترل می‌کند. Collabute اول می‌پرسد و فقط اگر لازم باشد تنظیمات سیستم را باز می‌کند.",
      ar: "يتحكم macOS في الإذن أعلاه. سيطلب Collabute أولًا، ثم يفتح إعدادات النظام فقط إذا كنت لا تزال بحاجة إلى تفعيله هناك.",
    },
  "If Collabute is not listed yet, click {plus} in Privacy & Security and add it from your Applications folder.":
    {
      fa: "اگر Collabute هنوز در فهرست نیست، در Privacy & Security روی {plus} بزنید و آن را از پوشه Applications اضافه کنید.",
      ar: "إذا لم يظهر Collabute بعد، انقر {plus} في Privacy & Security وأضفه من مجلد Applications.",
    },
  "I enabled it — re-check": {
    fa: "فعالش کردم؛ دوباره بررسی کن",
    ar: "فعّلته — أعد التحقق",
  },
  "Screen & System Audio Recording is still off for Collabute in System Settings. After turning it on, you may need to quit and reopen Collabute.":
    {
      fa: "Screen & System Audio Recording هنوز برای Collabute در تنظیمات سیستم خاموش است. پس از روشن کردن، شاید لازم باشد Collabute را ببندید و دوباره باز کنید.",
      ar: "لا يزال Screen & System Audio Recording متوقفًا لـ Collabute في إعدادات النظام. بعد تشغيله، قد تحتاج إلى إغلاق Collabute وإعادة فتحه.",
    },
  "macOS tracks notification permission per app. We opened System Settings — turn on notifications for {app} there. This screen updates automatically once it's on.":
    {
      fa: "macOS مجوز اعلان را برای هر برنامه جدا نگه می‌دارد. تنظیمات سیستم را باز کردیم؛ اعلان‌های {app} را آنجا روشن کنید. این صفحه پس از روشن شدن خودکار به‌روز می‌شود.",
      ar: "يتتبع macOS إذن الإشعارات لكل تطبيق. فتحنا إعدادات النظام — فعّل إشعارات {app} هناك. ستتحدّث هذه الشاشة تلقائيًا بعد التفعيل.",
    },
  "Dev builds can't register with macOS for notifications, so this stays off when running from source — use a packaged build to test notifications.":
    {
      fa: "نسخه‌های توسعه نمی‌توانند برای اعلان در macOS ثبت شوند، پس هنگام اجرا از سورس خاموش می‌ماند؛ برای آزمایش اعلان از نسخه بسته‌بندی‌شده استفاده کنید.",
      ar: "لا يمكن لإصدارات التطوير التسجيل في macOS للإشعارات، لذا يبقى هذا متوقفًا عند التشغيل من المصدر — استخدم إصدارًا مُجمّعًا لاختبار الإشعارات.",
    },
  "Allow these, then start your recording again.": {
    fa: "این‌ها را مجاز کنید و دوباره ضبط را شروع کنید.",
    ar: "اسمح بهذه، ثم ابدأ التسجيل مرة أخرى.",
  },
  "Allow meeting audio.": {
    fa: "صدای جلسه را مجاز کنید.",
    ar: "اسمح بصوت الاجتماع.",
  },
  "Let Collabute listen.": {
    fa: "بگذارید Collabute گوش دهد.",
    ar: "دع Collabute يستمع.",
  },
  "Then press record.": { fa: "سپس ضبط را بزنید.", ar: "ثم اضغط تسجيل." },
  "Only when you say so.": {
    fa: "فقط وقتی شما بخواهید.",
    ar: "فقط عندما تقرر ذلك.",
  },
  "Collabute needs these to capture and transcribe your meetings.": {
    fa: "Collabute برای ضبط و نوشتن رونوشت جلسه‌ها به این‌ها نیاز دارد.",
    ar: "يحتاج Collabute إلى هذه لالتقاط اجتماعاتك وتفريغها نصيًا.",
  },
  "Two permissions so Collabute can hear your calls and write them up. No bot joins your meetings.":
    {
      fa: "دو مجوز تا Collabute تماس‌هایتان را بشنود و بنویسد. هیچ رباتی به جلسه‌هایتان نمی‌پیوندد.",
      ar: "إذنان ليتمكن Collabute من سماع مكالماتك وتدوينها. لا ينضم أي روبوت إلى اجتماعاتك.",
    },
  "Hears your side of the call": {
    fa: "صدای شما در تماس را می‌شنود",
    ar: "يسمع جانبك من المكالمة",
  },
  "System audio": { fa: "صدای سیستم", ar: "صوت النظام" },
  "Enable desktop session audio capture when recording starts": {
    fa: "هنگام شروع ضبط، ضبط صدای دسکتاپ را فعال کن",
    ar: "تفعيل التقاط صوت سطح المكتب عند بدء التسجيل",
  },
  "Hears the other side of Zoom, Meet and Teams calls": {
    fa: "صدای طرف مقابل در تماس‌های Zoom، Meet و Teams را می‌شنود",
    ar: "يسمع الطرف الآخر في مكالمات Zoom وMeet وTeams",
  },
  "Get reminders before meetings start": {
    fa: "یادآوری پیش از شروع جلسه‌ها",
    ar: "تلقّي تذكيرات قبل بدء الاجتماعات",
  },
  "Allow the microphone and system audio to continue": {
    fa: "برای ادامه، میکروفون و صدای سیستم را مجاز کنید",
    ar: "اسمح بالميكروفون وصوت النظام للمتابعة",
  },

  // First steps
  "Connect your first workspace": {
    fa: "اولین فضای کاری‌تان را وصل کنید",
    ar: "اربط أول مساحة عمل لك",
  },
  "Start from Home. Use this to connect Linear or Slack, then come back here for meeting capture and chat.":
    {
      fa: "از خانه شروع کنید. با این، Linear یا Slack را وصل کنید و سپس برای ضبط جلسه و گفتگو به اینجا برگردید.",
      ar: "ابدأ من الرئيسية. استخدم هذا لربط Linear أو Slack، ثم عُد إلى هنا لالتقاط الاجتماعات والمحادثة.",
    },
  "Capture or replay a meeting": {
    fa: "یک جلسه را ضبط یا مرور کنید",
    ar: "التقط اجتماعًا أو أعد تشغيله",
  },
  "Use the record control for your first meeting. This step completes when capture starts or your first meeting is available to review.":
    {
      fa: "برای اولین جلسه از دکمه ضبط استفاده کنید. این مرحله وقتی ضبط شروع شود یا اولین جلسه برای مرور آماده باشد کامل می‌شود.",
      ar: "استخدم زر التسجيل لاجتماعك الأول. تكتمل هذه الخطوة عند بدء الالتقاط أو توفر أول اجتماع للمراجعة.",
    },
  "Ask Collabute": { fa: "از Collabute بپرسید", ar: "اسأل Collabute" },
  "Ask a question about your meetings, schedule, or next actions. This step completes after your first chat message.":
    {
      fa: "درباره جلسه‌ها، برنامه یا اقدام‌های بعدی سؤال کنید. این مرحله پس از اولین پیام شما کامل می‌شود.",
      ar: "اطرح سؤالًا عن اجتماعاتك أو جدولك أو خطواتك التالية. تكتمل هذه الخطوة بعد أول رسالة محادثة.",
    },
  "Step {current} of {total}": {
    fa: "مرحله {current} از {total}",
    ar: "الخطوة {current} من {total}",
  },

  // Pricing gate
  "Billing updated. Checking workspace access…": {
    fa: "صورت‌حساب به‌روز شد. در حال بررسی دسترسی فضای کاری…",
    ar: "تم تحديث الفوترة. جارٍ التحقق من الوصول إلى مساحة العمل…",
  },
  "Your team billing is past due. Update your payment method to restore access.":
    {
      fa: "صورت‌حساب تیم شما معوق است. برای بازگرداندن دسترسی، روش پرداخت را به‌روز کنید.",
      ar: "فوترة فريقك متأخرة. حدّث طريقة الدفع لاستعادة الوصول.",
    },
  "The Free plan is one seat. Add a payment method to start a {days}-day {plan} trial and invite teammates.":
    {
      fa: "طرح رایگان یک صندلی است. برای شروع {days} روز آزمایش {plan} و دعوت هم‌تیمی‌ها، روش پرداخت اضافه کنید.",
      ar: "الخطة المجانية لمقعد واحد. أضف طريقة دفع لبدء تجربة {plan} لمدة {days} يومًا ودعوة الزملاء.",
    },
  "Your current workspace size requires {plan}. Seats are billed for active members and pending invites.":
    {
      fa: "اندازه فعلی فضای کاری شما به {plan} نیاز دارد. صندلی‌ها برای اعضای فعال و دعوت‌های در انتظار محاسبه می‌شوند.",
      ar: "حجم مساحة عملك الحالي يتطلب {plan}. تُحتسب المقاعد للأعضاء النشطين والدعوات المعلّقة.",
    },
  "Trial ends {date}": {
    fa: "پایان آزمایش {date}",
    ar: "تنتهي التجربة {date}",
  },
  "{days} days free before billing starts. Seats are billed per active member plus pending invites.":
    {
      fa: "{days} روز رایگان پیش از شروع صورت‌حساب. صندلی‌ها به‌ازای هر عضو فعال و دعوت در انتظار محاسبه می‌شوند.",
      ar: "{days} يومًا مجانًا قبل بدء الفوترة. تُحتسب المقاعد لكل عضو نشط بالإضافة إلى الدعوات المعلّقة.",
    },
  "Billing changes will apply through your Stripe customer portal.": {
    fa: "تغییرات صورت‌حساب از طریق درگاه مشتری Stripe اعمال می‌شود.",
    ar: "ستُطبَّق تغييرات الفوترة عبر بوابة عملاء Stripe.",
  },
  "Update payment.": { fa: "پرداخت را به‌روز کنید.", ar: "حدّث الدفع." },
  "Keep the team going.": {
    fa: "تیم را در جریان نگه دارید.",
    ar: "حافظ على استمرار الفريق.",
  },
  "Start your trial.": { fa: "دوره آزمایشی را شروع کنید.", ar: "ابدأ تجربتك." },
  "{days} days of {plan}, on us.": {
    fa: "{days} روز {plan}، مهمان ما.",
    ar: "{days} يومًا من {plan}، على حسابنا.",
  },
  "Move to {plan}.": { fa: "به {plan} بروید.", ar: "انتقل إلى {plan}." },
  "Your team has grown.": { fa: "تیمتان بزرگ‌تر شده.", ar: "لقد كبر فريقك." },
  "Update payment": { fa: "به‌روزرسانی پرداخت", ar: "تحديث الدفع" },
  "Start {days}-day {plan} trial": {
    fa: "شروع {days} روز آزمایش {plan}",
    ar: "بدء تجربة {plan} لمدة {days} يومًا",
  },
  Pricing: { fa: "قیمت‌گذاری", ar: "الأسعار" },
  "Start free.": { fa: "رایگان شروع کنید.", ar: "ابدأ مجانًا." },
  "Pay as the team grows.": {
    fa: "با رشد تیم پرداخت کنید.",
    ar: "ادفع مع نمو الفريق.",
  },
  "One seat is free. Seats are added as you invite people, and you can cancel any time.":
    {
      fa: "یک صندلی رایگان است. با دعوت افراد صندلی اضافه می‌شود و هر وقت بخواهید می‌توانید لغو کنید.",
      ar: "مقعد واحد مجاني. تُضاف المقاعد عند دعوة الأشخاص، ويمكنك الإلغاء في أي وقت.",
    },
  "Seats count active members and pending invites.": {
    fa: "صندلی‌ها اعضای فعال و دعوت‌های در انتظار را می‌شمارند.",
    ar: "تُحتسب المقاعد للأعضاء النشطين والدعوات المعلّقة.",
  },
  "Only organization admins/owners can manage billing.": {
    fa: "فقط مدیران یا مالکان سازمان می‌توانند صورت‌حساب را مدیریت کنند.",
    ar: "يمكن لمسؤولي المؤسسة أو مالكيها فقط إدارة الفوترة.",
  },
  "I've updated billing": { fa: "صورت‌حساب را به‌روز کردم", ar: "حدّثتُ الفوترة" },
  "Ask your organization admin or owner to update billing, then refresh once the workspace plan changes.":
    {
      fa: "از مدیر یا مالک سازمان بخواهید صورت‌حساب را به‌روز کند و پس از تغییر طرح، صفحه را تازه کنید.",
      ar: "اطلب من مسؤول المؤسسة أو مالكها تحديث الفوترة، ثم حدّث الصفحة بعد تغيّر خطة مساحة العمل.",
    },
  "We couldn't check your role yet. You can still try, and we'll say so if you're not allowed to manage billing.":
    {
      fa: "هنوز نتوانستیم نقش شما را بررسی کنیم. می‌توانید امتحان کنید؛ اگر اجازه مدیریت صورت‌حساب نداشته باشید خبرتان می‌کنیم.",
      ar: "لم نتمكن من التحقق من دورك بعد. يمكنك المحاولة، وسنخبرك إن لم يكن مسموحًا لك بإدارة الفوترة.",
    },
  "Stripe handles billing securely. Cancel any time.": {
    fa: "Stripe صورت‌حساب را به‌صورت امن مدیریت می‌کند. هر وقت خواستید لغو کنید.",
    ar: "تتولى Stripe الفوترة بأمان. ألغِ في أي وقت.",
  },

  // Built-in browser
  "Collabute picks up automatically once you're in.": {
    fa: "پس از ورود شما، Collabute خودکار ادامه می‌دهد.",
    ar: "يتابع Collabute تلقائيًا بمجرد دخولك.",
  },
  "Collabute continues when you press I'm done.": {
    fa: "وقتی «تمام شد» را بزنید، Collabute ادامه می‌دهد.",
    ar: "يتابع Collabute عند الضغط على «انتهيت».",
  },
  "I'm done": { fa: "تمام شد", ar: "انتهيت" },
  "Collabute continues when you go to the next page or press I'm done.": {
    fa: "وقتی به صفحه بعد بروید یا «تمام شد» را بزنید، Collabute ادامه می‌دهد.",
    ar: "يتابع Collabute عند انتقالك إلى الصفحة التالية أو الضغط على «انتهيت».",
  },
  "You're in control": { fa: "کنترل دست شماست", ar: "أنت المتحكم الآن" },
  "Collabute continues when you go to the next page or press Hand back.": {
    fa: "وقتی به صفحه بعد بروید یا «واگذاری» را بزنید، Collabute ادامه می‌دهد.",
    ar: "يتابع Collabute عند انتقالك إلى الصفحة التالية أو الضغط على «أعِد التحكم».",
  },
  "Collabute continues when you press Hand back.": {
    fa: "وقتی «واگذاری» را بزنید، Collabute ادامه می‌دهد.",
    ar: "يتابع Collabute عند الضغط على «أعِد التحكم».",
  },
  "Continuing on this page in {seconds}s…": {
    fa: "ادامه در این صفحه تا {seconds} ثانیه دیگر…",
    ar: "المتابعة في هذه الصفحة خلال {seconds} ث…",
  },
  "Keep control": { fa: "کنترل را نگه دار", ar: "احتفظ بالتحكم" },
  "Hand back": { fa: "واگذاری", ar: "أعِد التحكم" },
  "Fill out the form on this page using what you know about me and the company.":
    {
      fa: "فرم این صفحه را با اطلاعاتی که درباره من و شرکت داری پر کن.",
      ar: "املأ النموذج في هذه الصفحة بما تعرفه عني وعن الشركة.",
    },
  "Fill this page": { fa: "پر کردن این صفحه", ar: "املأ هذه الصفحة" },
  "Hide browser": { fa: "پنهان کردن مرورگر", ar: "إخفاء المتصفح" },
  "Show browser": { fa: "نمایش مرورگر", ar: "عرض المتصفح" },
  Browser: { fa: "مرورگر", ar: "المتصفح" },
  "Resize browser": { fa: "تغییر اندازه مرورگر", ar: "تغيير حجم المتصفح" },
  Forward: { fa: "جلو", ar: "تقدّم" },
  Reload: { fa: "بارگذاری دوباره", ar: "إعادة التحميل" },
  Page: { fa: "صفحه", ar: "الصفحة" },
  "Open a form you want filled": {
    fa: "فرمی را که می‌خواهید پر شود باز کنید",
    ar: "افتح نموذجًا تريد ملأه",
  },
  "Paste the form's link": {
    fa: "پیوند فرم را بچسبانید",
    ar: "الصق رابط النموذج",
  },
  "Paste a link from an email": {
    fa: "پیوندی از یک ایمیل بچسبانید",
    ar: "الصق رابطًا من بريد إلكتروني",
  },
  "Paste a link": { fa: "یک پیوند بچسبانید", ar: "الصق رابطًا" },
  "Search the web": { fa: "جستجو در وب", ar: "البحث في الويب" },
  "Search Google": { fa: "جستجو در Google", ar: "البحث في Google" },
  "Search or enter a website": {
    fa: "جستجو کنید یا نشانی وب‌سایت را وارد کنید",
    ar: "ابحث أو أدخل موقعًا",
  },
  "Open a page for Collabute": {
    fa: "یک صفحه برای Collabute باز کنید",
    ar: "افتح صفحة لـ Collabute",
  },
  "It can read the page and fill in forms. You review every answer before it's typed, and you press Submit.":
    {
      fa: "می‌تواند صفحه را بخواند و فرم‌ها را پر کند. شما هر پاسخ را پیش از تایپ بازبینی می‌کنید و دکمه ارسال را خودتان می‌زنید.",
      ar: "يمكنه قراءة الصفحة وملء النماذج. تراجع كل إجابة قبل كتابتها، وأنت من يضغط «إرسال».",
    },
  "Collabute is working": {
    fa: "Collabute در حال کار است",
    ar: "Collabute يعمل",
  },
  "Take over": { fa: "در دست گرفتن", ar: "تولَّ الأمر" },
  "Couldn’t save that. Try again.": {
    fa: "ذخیره نشد. دوباره امتحان کنید.",
    ar: "تعذّر الحفظ. حاول مرة أخرى.",
  },
  "Browser agent (beta)": {
    fa: "عامل مرورگر (بتا)",
    ar: "وكيل المتصفح (تجريبي)",
  },
  "Let Collabute open pages and fill forms in a built-in browser. You review every answer before it’s typed, and you always press Submit.":
    {
      fa: "بگذارید Collabute در یک مرورگر داخلی صفحه باز کند و فرم پر کند. شما هر پاسخ را پیش از تایپ بازبینی می‌کنید و ارسال همیشه با شماست.",
      ar: "دع Collabute يفتح الصفحات ويملأ النماذج في متصفح مدمج. تراجع كل إجابة قبل كتابتها، وأنت دائمًا من يضغط «إرسال».",
    },
  Address: { fa: "نشانی", ar: "العنوان" },
  "New tab": { fa: "زبانه جدید", ar: "علامة تبويب جديدة" },
  "Browser tabs": { fa: "زبانه‌های مرورگر", ar: "علامات تبويب المتصفح" },
  "Close {title}": { fa: "بستن {title}", ar: "إغلاق {title}" },
  "Close browser": { fa: "بستن مرورگر", ar: "إغلاق المتصفح" },

  // Documents
  "Document source": { fa: "منبع سند", ar: "مصدر المستند" },
  "The document excerpt cited in this answer.": {
    fa: "بخشی از سند که در این پاسخ به آن استناد شده.",
    ar: "مقتطف المستند المستشهد به في هذه الإجابة.",
  },
  "{count} documents could not be updated. Retry those documents.": {
    fa: "{count} سند به‌روز نشد. همان‌ها را دوباره امتحان کنید.",
    ar: "تعذّر تحديث {count} مستندات. أعد المحاولة لها.",
  },
  "AI availability updated.": {
    fa: "دسترسی هوش مصنوعی به‌روز شد.",
    ar: "تم تحديث إتاحة الذكاء الاصطناعي.",
  },
  "Documents.": { fa: "اسناد.", ar: "المستندات." },
  "Everything your AI can read.": {
    fa: "هر آنچه هوش مصنوعی‌تان می‌تواند بخواند.",
    ar: "كل ما يمكن لذكائك الاصطناعي قراءته.",
  },
  "{documents} · {available} available to AI": {
    fa: "{documents} · {available} در دسترس هوش مصنوعی",
    ar: "{documents} · {available} متاحة للذكاء الاصطناعي",
  },
  "1 document": { fa: "۱ سند", ar: "مستند واحد" },
  "{count} documents": { fa: "{count} سند", ar: "{count} مستندات" },
  "Files you keep here are there in every conversation.": {
    fa: "فایل‌هایی که اینجا نگه می‌دارید در هر گفتگو در دسترس‌اند.",
    ar: "الملفات التي تحفظها هنا متاحة في كل محادثة.",
  },
  "Upload documents": { fa: "بارگذاری اسناد", ar: "رفع المستندات" },
  "All documents": { fa: "همه اسناد", ar: "كل المستندات" },
  Mine: { fa: "مال من", ar: "مستنداتي" },
  Shared: { fa: "اشتراکی", ar: "مشتركة" },
  "Document views": { fa: "نماهای اسناد", ar: "طرق عرض المستندات" },
  "Sort documents": { fa: "مرتب‌سازی اسناد", ar: "ترتيب المستندات" },
  "Recently added": { fa: "تازه اضافه‌شده", ar: "المضافة حديثًا" },
  "Recently updated": { fa: "تازه به‌روزشده", ar: "المحدّثة حديثًا" },
  "Search documents": { fa: "جستجوی اسناد", ar: "البحث في المستندات" },
  "File type": { fa: "نوع فایل", ar: "نوع الملف" },
  "All file types": { fa: "همه انواع فایل", ar: "كل أنواع الملفات" },
  "All owners": { fa: "همه مالکان", ar: "كل المالكين" },
  "AI availability": { fa: "دسترسی هوش مصنوعی", ar: "الإتاحة للذكاء الاصطناعي" },
  "All states": { fa: "همه وضعیت‌ها", ar: "كل الحالات" },
  Available: { fa: "در دسترس", ar: "متاح" },
  "Clear filters": { fa: "پاک کردن فیلترها", ar: "مسح عوامل التصفية" },
  "Uploads are unavailable right now. You can still use saved documents.": {
    fa: "بارگذاری فعلاً در دسترس نیست. همچنان می‌توانید از اسناد ذخیره‌شده استفاده کنید.",
    ar: "الرفع غير متاح حاليًا. لا يزال بإمكانك استخدام المستندات المحفوظة.",
  },
  "Check again": { fa: "بررسی دوباره", ar: "تحقق مجددًا" },
  "{count} selected": { fa: "{count} انتخاب‌شده", ar: "{count} محددة" },
  "Ask about selected": {
    fa: "پرسیدن درباره موارد انتخاب‌شده",
    ar: "اسأل عن المحدد",
  },
  "Enable AI": { fa: "فعال کردن هوش مصنوعی", ar: "تفعيل الذكاء الاصطناعي" },
  "Turn off AI": { fa: "خاموش کردن هوش مصنوعی", ar: "إيقاف الذكاء الاصطناعي" },
  Clear: { fa: "پاک کردن", ar: "مسح" },
  "Loading your documents": {
    fa: "در حال بارگذاری اسناد",
    ar: "جارٍ تحميل مستنداتك",
  },
  "Couldn't load your documents.": {
    fa: "اسنادتان بارگذاری نشد.",
    ar: "تعذّر تحميل مستنداتك.",
  },
  "No matching documents": {
    fa: "سند مطابقی نیست",
    ar: "لا توجد مستندات مطابقة",
  },
  "Getting Documents ready": {
    fa: "در حال آماده کردن اسناد",
    ar: "جارٍ تجهيز المستندات",
  },
  "Add your first document": {
    fa: "اولین سندتان را اضافه کنید",
    ar: "أضف مستندك الأول",
  },
  "Uploads are unavailable": {
    fa: "بارگذاری در دسترس نیست",
    ar: "الرفع غير متاح",
  },
  "Try another search or show all your documents.": {
    fa: "جستجوی دیگری امتحان کنید یا همه اسناد را نمایش دهید.",
    ar: "جرّب بحثًا آخر أو اعرض كل مستنداتك.",
  },
  "Checking whether files can be uploaded…": {
    fa: "در حال بررسی امکان بارگذاری فایل…",
    ar: "جارٍ التحقق من إمكانية رفع الملفات…",
  },
  "Keep files here to use across your AI conversations. Drop them here or choose files to upload.":
    {
      fa: "فایل‌ها را اینجا نگه دارید تا در گفتگوهای هوش مصنوعی استفاده شوند. آن‌ها را اینجا رها کنید یا برای بارگذاری انتخاب کنید.",
      ar: "احفظ الملفات هنا لاستخدامها في محادثات الذكاء الاصطناعي. أفلتها هنا أو اختر ملفات لرفعها.",
    },
  "New files can’t be uploaded right now. Check again in a moment.": {
    fa: "فعلاً نمی‌توان فایل جدید بارگذاری کرد. کمی بعد دوباره بررسی کنید.",
    ar: "لا يمكن رفع ملفات جديدة الآن. تحقق مجددًا بعد لحظات.",
  },
  "Show all documents": { fa: "نمایش همه اسناد", ar: "عرض كل المستندات" },
  "Only you · Available to AI in future chats": {
    fa: "فقط شما · در دسترس هوش مصنوعی در گفتگوهای بعدی",
    ar: "أنت فقط · متاح للذكاء الاصطناعي في المحادثات القادمة",
  },
  "{types} · Up to {size} MB per file": {
    fa: "{types} · حداکثر {size} مگابایت برای هر فایل",
    ar: "{types} · حتى {size} م.ب لكل ملف",
  },
  "Select visible documents": {
    fa: "انتخاب اسناد نمایش‌داده‌شده",
    ar: "تحديد المستندات الظاهرة",
  },
  Access: { fa: "دسترسی", ar: "الوصول" },
  AI: { fa: "هوش مصنوعی", ar: "الذكاء الاصطناعي" },
  "Select {name}": { fa: "انتخاب {name}", ar: "تحديد {name}" },
  "Only you": { fa: "فقط شما", ar: "أنت فقط" },
  Workspace: { fa: "فضای کاری", ar: "مساحة العمل" },
  "Drop to add": { fa: "رها کنید تا اضافه شود", ar: "أفلت للإضافة" },
  "to Documents.": { fa: "به اسناد.", ar: "إلى المستندات." },
  "Only you can see them until you share.": {
    fa: "تا وقتی به اشتراک نگذارید فقط شما آن‌ها را می‌بینید.",
    ar: "لا يراها أحد غيرك حتى تشاركها.",
  },
  "Saved to Documents": {
    fa: "در اسناد ذخیره شد",
    ar: "تم الحفظ في المستندات",
  },
  "Processing document…": {
    fa: "در حال پردازش سند…",
    ar: "جارٍ معالجة المستند…",
  },
  "Waiting to upload…": { fa: "در انتظار بارگذاری…", ar: "بانتظار الرفع…" },
  "Uploading {percent}%": {
    fa: "در حال بارگذاری ٪{percent}",
    ar: "جارٍ الرفع {percent}٪",
  },
  "Uploading {name}": { fa: "در حال بارگذاری {name}", ar: "جارٍ رفع {name}" },
  "Send without this file": {
    fa: "ارسال بدون این فایل",
    ar: "إرسال بدون هذا الملف",
  },
  Dismiss: { fa: "بستن", ar: "تجاهل" },
  "1 document could not be deleted. Retry to finish.": {
    fa: "۱ سند حذف نشد. برای پایان دوباره امتحان کنید.",
    ar: "تعذّر حذف مستند واحد. أعد المحاولة للإنهاء.",
  },
  "{count} documents could not be deleted. Retry to finish.": {
    fa: "{count} سند حذف نشد. برای پایان دوباره امتحان کنید.",
    ar: "تعذّر حذف {count} مستندات. أعد المحاولة للإنهاء.",
  },
  "Delete “{name}”?": { fa: "«{name}» حذف شود؟", ar: "هل تريد حذف «{name}»؟" },
  "Delete {count} documents?": {
    fa: "{count} سند حذف شود؟",
    ar: "هل تريد حذف {count} مستندات؟",
  },
  "The original files and their AI context will be removed.": {
    fa: "فایل‌های اصلی و زمینه هوش مصنوعی آن‌ها حذف می‌شود.",
    ar: "ستُزال الملفات الأصلية وسياقها في الذكاء الاصطناعي.",
  },
  "Workspace members will lose access.": {
    fa: "اعضای فضای کاری دسترسی را از دست می‌دهند.",
    ar: "سيفقد أعضاء مساحة العمل الوصول.",
  },
  "Previously sent messages and quoted information remain in chat history.": {
    fa: "پیام‌های ارسال‌شده و اطلاعات نقل‌شده در تاریخچه گفتگو باقی می‌مانند.",
    ar: "تبقى الرسائل المرسلة سابقًا والمعلومات المقتبسة في سجل المحادثة.",
  },
  "Delete documents": { fa: "حذف اسناد", ar: "حذف المستندات" },
  "Could not update this document.": {
    fa: "این سند به‌روز نشد.",
    ar: "تعذّر تحديث هذا المستند.",
  },
  "Document preview": { fa: "پیش‌نمایش سند", ar: "معاينة المستند" },
  Preview: { fa: "پیش‌نمایش", ar: "معاينة" },
  "Loading document…": { fa: "در حال بارگذاری سند…", ar: "جارٍ تحميل المستند…" },
  "This document is unavailable or you no longer have access.": {
    fa: "این سند در دسترس نیست یا دیگر به آن دسترسی ندارید.",
    ar: "هذا المستند غير متاح أو لم تعد لديك صلاحية الوصول إليه.",
  },
  "Uploaded in chat": { fa: "بارگذاری‌شده در گفتگو", ar: "مرفوع في المحادثة" },
  "Uploaded to Documents": {
    fa: "بارگذاری‌شده در اسناد",
    ar: "مرفوع إلى المستندات",
  },
  "Could not download this document. Please retry.": {
    fa: "این سند دانلود نشد. دوباره امتحان کنید.",
    ar: "تعذّر تنزيل هذا المستند. يُرجى إعادة المحاولة.",
  },
  Download: { fa: "دانلود", ar: "تنزيل" },
  "Document actions": { fa: "اقدام‌های سند", ar: "إجراءات المستند" },
  More: { fa: "بیشتر", ar: "المزيد" },
  Rename: { fa: "تغییر نام", ar: "إعادة التسمية" },
  "Share with workspace": {
    fa: "اشتراک با فضای کاری",
    ar: "المشاركة مع مساحة العمل",
  },
  "Stop sharing": { fa: "توقف اشتراک", ar: "إيقاف المشاركة" },
  "Delete document": { fa: "حذف سند", ar: "حذف المستند" },
  "Available to AI": { fa: "در دسترس هوش مصنوعی", ar: "متاح للذكاء الاصطناعي" },
  "AI can find relevant information in this document when answering your questions. Turning this off keeps the file for deliberate selection.":
    {
      fa: "هوش مصنوعی هنگام پاسخ به پرسش‌هایتان می‌تواند اطلاعات مرتبط را در این سند پیدا کند. با خاموش کردن، فایل فقط برای انتخاب آگاهانه می‌ماند.",
      ar: "يمكن للذكاء الاصطناعي إيجاد معلومات ذات صلة في هذا المستند عند الإجابة على أسئلتك. إيقاف ذلك يُبقي الملف للاختيار المتعمّد فقط.",
    },
  "Retry failed.": { fa: "تلاش دوباره انجام نشد.", ar: "فشلت إعادة المحاولة." },
  "Retry processing": { fa: "پردازش دوباره", ar: "إعادة المعالجة" },
  "Preparing a readable preview…": {
    fa: "در حال آماده کردن پیش‌نمایش خوانا…",
    ar: "جارٍ تحضير معاينة قابلة للقراءة…",
  },
  "No readable preview is available yet.": {
    fa: "هنوز پیش‌نمایش خوانایی نیست.",
    ar: "لا تتوفر معاينة قابلة للقراءة بعد.",
  },
  "Rename document": { fa: "تغییر نام سند", ar: "إعادة تسمية المستند" },
  "The file contents stay the same.": {
    fa: "محتوای فایل تغییری نمی‌کند.",
    ar: "يبقى محتوى الملف كما هو.",
  },
  "Document name": { fa: "نام سند", ar: "اسم المستند" },
  "Save name": { fa: "ذخیره نام", ar: "حفظ الاسم" },
  "Share with workspace?": {
    fa: "با فضای کاری به اشتراک گذاشته شود؟",
    ar: "المشاركة مع مساحة العمل؟",
  },
  "Stop sharing?": { fa: "اشتراک متوقف شود؟", ar: "إيقاف المشاركة؟" },
  "Workspace members will be able to read this document and use it in their AI chats. Your chat history stays private.":
    {
      fa: "اعضای فضای کاری می‌توانند این سند را بخوانند و در گفتگوهای هوش مصنوعی خود استفاده کنند. تاریخچه گفتگوی شما خصوصی می‌ماند.",
      ar: "سيتمكن أعضاء مساحة العمل من قراءة هذا المستند واستخدامه في محادثاتهم مع الذكاء الاصطناعي. يبقى سجل محادثتك خاصًا.",
    },
  "Workspace members will lose document access. Previously quoted information remains in their chat history.":
    {
      fa: "اعضای فضای کاری دسترسی به سند را از دست می‌دهند. اطلاعات نقل‌شده در تاریخچه گفتگویشان باقی می‌ماند.",
      ar: "سيفقد أعضاء مساحة العمل الوصول إلى المستند. تبقى المعلومات المقتبسة سابقًا في سجل محادثاتهم.",
    },
  "Share document": { fa: "اشتراک سند", ar: "مشاركة المستند" },
  "Remove {name} from this chat": {
    fa: "حذف {name} از این گفتگو",
    ar: "إزالة {name} من هذه المحادثة",
  },
  "Loading document sources…": {
    fa: "در حال بارگذاری منابع سند…",
    ar: "جارٍ تحميل مصادر المستندات…",
  },
  "Saved to Documents · Only you · Available in future chats": {
    fa: "ذخیره در اسناد · فقط شما · در دسترس در گفتگوهای بعدی",
    ar: "محفوظ في المستندات · أنت فقط · متاح في المحادثات القادمة",
  },
  "Select up to five documents to use in this chat.": {
    fa: "حداکثر پنج سند برای استفاده در این گفتگو انتخاب کنید.",
    ar: "اختر حتى خمسة مستندات لاستخدامها في هذه المحادثة.",
  },
  "Search saved documents": {
    fa: "جستجوی اسناد ذخیره‌شده",
    ar: "البحث في المستندات المحفوظة",
  },
  "Search documents…": { fa: "جستجوی اسناد…", ar: "البحث في المستندات…" },
  "Loading documents…": {
    fa: "در حال بارگذاری اسناد…",
    ar: "جارٍ تحميل المستندات…",
  },
  "Could not load documents.": {
    fa: "اسناد بارگذاری نشد.",
    ar: "تعذّر تحميل المستندات.",
  },
  Ready: { fa: "آماده", ar: "جاهز" },
  "Processing or needs attention": {
    fa: "در حال پردازش یا نیازمند بررسی",
    ar: "قيد المعالجة أو يحتاج إلى مراجعة",
  },
  "Upload a document to get started.": {
    fa: "برای شروع یک سند بارگذاری کنید.",
    ar: "ارفع مستندًا للبدء.",
  },
  "This document is no longer available. Remove it from this chat to continue.":
    {
      fa: "این سند دیگر در دسترس نیست. برای ادامه آن را از این گفتگو حذف کنید.",
      ar: "لم يعد هذا المستند متاحًا. أزله من هذه المحادثة للمتابعة.",
    },
  "Unavailable document": { fa: "سند در دسترس نیست", ar: "مستند غير متاح" },
  "Remove this document to continue.": {
    fa: "برای ادامه این سند را حذف کنید.",
    ar: "أزل هذا المستند للمتابعة.",
  },
  "Could not load this chat’s document sources. Reopen the chat to retry.": {
    fa: "منابع سند این گفتگو بارگذاری نشد. برای تلاش دوباره، گفتگو را دوباره باز کنید.",
    ar: "تعذّر تحميل مصادر مستندات هذه المحادثة. أعد فتح المحادثة للمحاولة مجددًا.",
  },
  "Processing…": { fa: "در حال پردازش…", ar: "جارٍ المعالجة…" },
  "Document uploads are not available yet.": {
    fa: "بارگذاری سند هنوز در دسترس نیست.",
    ar: "رفع المستندات غير متاح بعد.",
  },
  "Supported formats: {formats}.": {
    fa: "قالب‌های پشتیبانی‌شده: {formats}.",
    ar: "الصيغ المدعومة: {formats}.",
  },
  "This file is empty.": { fa: "این فایل خالی است.", ar: "هذا الملف فارغ." },
  "Choose a file smaller than {size} MB.": {
    fa: "فایلی کوچک‌تر از {size} مگابایت انتخاب کنید.",
    ar: "اختر ملفًا أصغر من {size} م.ب.",
  },
  "Upload failed. Please retry.": {
    fa: "بارگذاری انجام نشد. دوباره امتحان کنید.",
    ar: "فشل الرفع. يُرجى إعادة المحاولة.",
  },

  // Folders
  "Loading folder contents...": {
    fa: "در حال بارگذاری محتوای پوشه...",
    ar: "جارٍ تحميل محتويات المجلد...",
  },
  "Failed to load folder contents": {
    fa: "بارگذاری محتوای پوشه انجام نشد",
    ar: "فشل تحميل محتويات المجلد",
  },
  "All ({count})": { fa: "همه ({count})", ar: "الكل ({count})" },
  "Meetings ({count})": { fa: "جلسه‌ها ({count})", ar: "الاجتماعات ({count})" },
  "Tasks ({count})": { fa: "کارها ({count})", ar: "المهام ({count})" },
  "Events ({count})": { fa: "رویدادها ({count})", ar: "الأحداث ({count})" },
  "1 item": { fa: "۱ مورد", ar: "عنصر واحد" },
  "{count} items": { fa: "{count} مورد", ar: "{count} عناصر" },
  "1 attendee": { fa: "۱ شرکت‌کننده", ar: "حاضر واحد" },
  "{count} attendees": { fa: "{count} شرکت‌کننده", ar: "{count} حاضرين" },
  unknown: { fa: "نامشخص", ar: "غير معروف" },
  "No items in this folder yet.": {
    fa: "هنوز موردی در این پوشه نیست.",
    ar: "لا توجد عناصر في هذا المجلد بعد.",
  },
  "No meetings in this folder.": {
    fa: "جلسه‌ای در این پوشه نیست.",
    ar: "لا توجد اجتماعات في هذا المجلد.",
  },
  "No tasks in this folder.": {
    fa: "کاری در این پوشه نیست.",
    ar: "لا توجد مهام في هذا المجلد.",
  },
  "No events in this folder.": {
    fa: "رویدادی در این پوشه نیست.",
    ar: "لا توجد أحداث في هذا المجلد.",
  },
  "Empty folder": { fa: "پوشه خالی", ar: "مجلد فارغ" },
  "Remove from {name}": { fa: "حذف از {name}", ar: "إزالة من {name}" },
  "Couldn't delete the folder": { fa: "پوشه حذف نشد", ar: "تعذّر حذف المجلد" },
  "Delete folder?": { fa: "پوشه حذف شود؟", ar: "حذف المجلد؟" },
  "{name} will be removed. The meetings, tasks, and events in it stay where they are.":
    {
      fa: "{name} حذف می‌شود. جلسه‌ها، کارها و رویدادهای داخل آن سر جایشان می‌مانند.",
      ar: "ستتم إزالة {name}. تبقى الاجتماعات والمهام والأحداث التي بداخله في أماكنها.",
    },
  "Delete folder": { fa: "حذف پوشه", ar: "حذف المجلد" },
  "Name is required": { fa: "نام الزامی است", ar: "الاسم مطلوب" },
  "Failed to save folder": { fa: "ذخیره پوشه انجام نشد", ar: "فشل حفظ المجلد" },
  "Failed to create folder": {
    fa: "ایجاد پوشه انجام نشد",
    ar: "فشل إنشاء المجلد",
  },
  "Edit folder": { fa: "ویرایش پوشه", ar: "تعديل المجلد" },
  "Create folder": { fa: "ایجاد پوشه", ar: "إنشاء مجلد" },
  "Enter folder name": { fa: "نام پوشه را وارد کنید", ar: "أدخل اسم المجلد" },
  Color: { fa: "رنگ", ar: "اللون" },
  "{color} folder color": { fa: "رنگ پوشه {color}", ar: "لون المجلد {color}" },
  Icon: { fa: "نماد", ar: "الأيقونة" },
  "{name} icon": { fa: "نماد {name}", ar: "أيقونة {name}" },
  "Agent instructions": { fa: "دستورالعمل عامل", ar: "تعليمات الوكيل" },
  "e.g. These are sales calls with Acme. Keep follow-ups formal and flag any pricing questions.":
    {
      fa: "مثلاً: این‌ها تماس‌های فروش با Acme هستند. پیگیری‌ها رسمی باشند و هر سؤالی درباره قیمت را علامت بزن.",
      ar: "مثال: هذه مكالمات مبيعات مع Acme. اجعل المتابعات رسمية ونبّه إلى أي أسئلة عن التسعير.",
    },
  "The agent follows this whenever it chats about a meeting, task, or event in this folder.":
    {
      fa: "عامل هر وقت درباره جلسه، کار یا رویدادی در این پوشه گفتگو کند، این را رعایت می‌کند.",
      ar: "يتّبع الوكيل هذا كلما تحدّث عن اجتماع أو مهمة أو حدث في هذا المجلد.",
    },
  Star: { fa: "ستاره", ar: "نجمة" },
  Heart: { fa: "قلب", ar: "قلب" },
  Bookmark: { fa: "نشانک", ar: "إشارة مرجعية" },
  Flag: { fa: "پرچم", ar: "علم" },
  Bolt: { fa: "صاعقه", ar: "برق" },
  Fire: { fa: "آتش", ar: "نار" },
  Diamond: { fa: "الماس", ar: "ألماسة" },
  Work: { fa: "کار", ar: "العمل" },
  Globe: { fa: "کره زمین", ar: "الكرة الأرضية" },
  Camera: { fa: "دوربین", ar: "كاميرا" },
  Place: { fa: "مکان", ar: "مكان" },
  Private: { fa: "خصوصی", ar: "خاص" },
  Book: { fa: "کتاب", ar: "كتاب" },
  Music: { fa: "موسیقی", ar: "موسيقى" },
  Award: { fa: "جایزه", ar: "جائزة" },
  Announce: { fa: "اعلام", ar: "إعلان" },
  Launch: { fa: "پرتاب", ar: "إطلاق" },
  Smile: { fa: "لبخند", ar: "ابتسامة" },
  Puzzle: { fa: "پازل", ar: "أحجية" },
  Leaf: { fa: "برگ", ar: "ورقة" },
  Travel: { fa: "سفر", ar: "سفر" },
  Key: { fa: "کلید", ar: "مفتاح" },
  Shield: { fa: "سپر", ar: "درع" },
  Sky: { fa: "آسمانی", ar: "سماوي" },
  Mint: { fa: "نعنایی", ar: "نعناعي" },
  Lavender: { fa: "اسطوخودوسی", ar: "خزامى" },
  Rose: { fa: "گلی", ar: "وردي" },
  Sand: { fa: "شنی", ar: "رملي" },
  Teal: { fa: "سبزآبی", ar: "أزرق مخضر" },
  Lilac: { fa: "یاسی", ar: "ليلكي" },
  Peach: { fa: "هلویی", ar: "خوخي" },
  Goal: { fa: "هدف", ar: "هدف" },
  Idea: { fa: "ایده", ar: "فكرة" },
  Folder: { fa: "پوشه", ar: "مجلد" },
});
