import { defineTranslations } from "@shared/i18n/translate";

/** Chat thread, messages, composer, action tray, and feedback. */
export default defineTranslations({
  // Work timeline and thinking
  "Remove {name}": { fa: "حذف {name}", ar: "إزالة {name}" },
  Input: { fa: "ورودی", ar: "المُدخل" },
  Output: { fa: "خروجی", ar: "المُخرج" },
  "No details": { fa: "بدون جزئیات", ar: "لا توجد تفاصيل" },
  "{count} steps": { fa: "{count} مرحله", ar: "{count} خطوات" },
  Error: { fa: "خطا", ar: "خطأ" },
  "{count} actions need your review": {
    fa: "{count} اقدام نیاز به بازبینی شما دارد",
    ar: "{count} إجراءات تحتاج إلى مراجعتك",
  },
  "Waiting for your choice": {
    fa: "در انتظار انتخاب شما",
    ar: "بانتظار اختيارك",
  },
  "Waiting for your approval": {
    fa: "در انتظار تأیید شما",
    ar: "بانتظار موافقتك",
  },
  "Memory used": { fa: "حافظه استفاده‌شده", ar: "الذاكرة المستخدمة" },
  "max {score}": { fa: "حداکثر {score}", ar: "الحد الأقصى {score}" },
  "No memory evidence matched.": {
    fa: "شاهدی در حافظه پیدا نشد.",
    ar: "لم يتطابق أي دليل من الذاكرة.",
  },
  "Trace:": { fa: "ردگیری:", ar: "التتبع:" },
  Thinking: { fa: "در حال فکر کردن", ar: "يفكّر" },
  Preparing: { fa: "در حال آماده‌سازی", ar: "جارٍ التحضير" },
  "Keep going": { fa: "ادامه بده", ar: "تابِع" },

  // Messages
  "Copy message": { fa: "کپی پیام", ar: "نسخ الرسالة" },
  "Image attachment": { fa: "پیوست تصویر", ar: "مرفق صورة" },
  "PDF document": { fa: "سند PDF", ar: "مستند PDF" },
  File: { fa: "فایل", ar: "ملف" },
  "Show pasted text": { fa: "نمایش متن چسبانده‌شده", ar: "عرض النص الملصق" },
  "Suggested replies": { fa: "پاسخ‌های پیشنهادی", ar: "ردود مقترحة" },

  // Empty thread suggestions
  "Summarize the meeting": { fa: "جلسه را خلاصه کن", ar: "لخّص الاجتماع" },
  "What were the action items?": {
    fa: "اقدام‌های لازم چه بودند؟",
    ar: "ما الإجراءات المطلوبة؟",
  },
  "What were the key decisions made?": {
    fa: "تصمیم‌های اصلی چه بودند؟",
    ar: "ما القرارات الرئيسية التي اتُّخذت؟",
  },
  "Who participated in the discussion?": {
    fa: "چه کسانی در گفتگو شرکت داشتند؟",
    ar: "من شارك في النقاش؟",
  },
  "What's on my schedule today?": {
    fa: "برنامه امروزم چیست؟",
    ar: "ما جدولي اليوم؟",
  },
  "Show my recent meetings": {
    fa: "جلسه‌های اخیرم را نشان بده",
    ar: "اعرض اجتماعاتي الأخيرة",
  },
  "How can I help?": {
    fa: "چطور می‌توانم کمک کنم؟",
    ar: "كيف يمكنني المساعدة؟",
  },
  "Ask me about your schedule, meetings, or anything else.": {
    fa: "درباره برنامه، جلسه‌ها یا هر چیز دیگری از من بپرسید.",
    ar: "اسألني عن جدولك أو اجتماعاتك أو أي شيء آخر.",
  },

  // Action tray
  "{name} task": { fa: "کار {name}", ar: "مهمة {name}" },
  "{name} tasks": { fa: "کارهای {name}", ar: "مهام {name}" },
  "Untitled task": { fa: "کار بدون عنوان", ar: "مهمة بلا عنوان" },
  "New task": { fa: "کار جدید", ar: "مهمة جديدة" },
  Assignment: { fa: "واگذاری", ar: "الإسناد" },
  "{title} + {count} more": {
    fa: "{title} و {count} مورد دیگر",
    ar: "{title} و{count} أخرى",
  },
  "{count} tasks": { fa: "{count} کار", ar: "{count} مهام" },
  "{count} task updates": {
    fa: "{count} به‌روزرسانی کار",
    ar: "{count} تحديثات للمهام",
  },
  "{count} new tasks": { fa: "{count} کار جدید", ar: "{count} مهام جديدة" },
  "Untitled email": { fa: "ایمیل بدون عنوان", ar: "بريد بلا عنوان" },
  "1 recipient": { fa: "۱ گیرنده", ar: "مستلم واحد" },
  "{count} recipients": { fa: "{count} گیرنده", ar: "{count} مستلمين" },
  "Append content": { fa: "افزودن محتوا", ar: "إلحاق محتوى" },
  "New row": { fa: "ردیف جدید", ar: "صف جديد" },
  "New page": { fa: "صفحه جدید", ar: "صفحة جديدة" },
  "Approve assignment": { fa: "تأیید واگذاری", ar: "الموافقة على الإسناد" },
  "Approve changes": { fa: "تأیید تغییرات", ar: "الموافقة على التغييرات" },
  "Review details": { fa: "بازبینی جزئیات", ar: "مراجعة التفاصيل" },
  "Approve updates": { fa: "تأیید به‌روزرسانی‌ها", ar: "الموافقة على التحديثات" },
  "Create all": { fa: "ایجاد همه", ar: "إنشاء الكل" },
  "Approve update": { fa: "تأیید به‌روزرسانی", ar: "الموافقة على التحديث" },
  "Review the organization-wide memory change before continuing.": {
    fa: "پیش از ادامه، تغییر حافظه کل سازمان را بازبینی کنید.",
    ar: "راجع تغيير ذاكرة المؤسسة بالكامل قبل المتابعة.",
  },
  "to cancel": { fa: "برای لغو", ar: "للإلغاء" },

  // Feedback
  "Mark response as helpful": {
    fa: "این پاسخ مفید بود",
    ar: "تحديد الرد كمفيد",
  },
  "Mark response as unhelpful": {
    fa: "این پاسخ مفید نبود",
    ar: "تحديد الرد كغير مفيد",
  },
  "Thanks for the feedback.": {
    fa: "از بازخوردتان ممنونیم.",
    ar: "شكرًا على ملاحظاتك.",
  },
  "What went wrong?": { fa: "چه مشکلی بود؟", ar: "ما الخطأ الذي حدث؟" },
  "Tell us more": { fa: "بیشتر بگویید", ar: "أخبرنا بالمزيد" },
  "Send feedback": { fa: "ارسال بازخورد", ar: "إرسال الملاحظات" },
  "Thanks for the details.": {
    fa: "از توضیحاتتان ممنونیم.",
    ar: "شكرًا على التفاصيل.",
  },

  // Composer
  "Type a command...": { fa: "یک فرمان بنویسید...", ar: "اكتب أمرًا..." },
  "Ask about this meeting...": {
    fa: "درباره این جلسه بپرسید...",
    ar: "اسأل عن هذا الاجتماع...",
  },
  "Ask about meetings, tickets, decisions...": {
    fa: "درباره جلسه‌ها، تیکت‌ها، تصمیم‌ها بپرسید...",
    ar: "اسأل عن الاجتماعات والتذاكر والقرارات...",
  },
  "Pasted text is larger than the {limit} character limit. Split it into smaller sections.":
    {
      fa: "متن چسبانده‌شده از سقف {limit} نویسه بیشتر است. آن را به بخش‌های کوچک‌تر تقسیم کنید.",
      ar: "النص الملصق يتجاوز حد {limit} حرف. قسّمه إلى أجزاء أصغر.",
    },
  "You can add up to {count} pasted text sections.": {
    fa: "حداکثر {count} بخش متن چسبانده‌شده می‌توانید اضافه کنید.",
    ar: "يمكنك إضافة ما يصل إلى {count} أجزاء من النص الملصق.",
  },
  "Pasted text is limited to {limit} characters per message.": {
    fa: "متن چسبانده‌شده در هر پیام حداکثر {limit} نویسه است.",
    ar: "النص الملصق محدود بـ {limit} حرف لكل رسالة.",
  },
  "Document uploads are unavailable. Please retry shortly.": {
    fa: "بارگذاری سند فعلاً در دسترس نیست. کمی بعد دوباره امتحان کنید.",
    ar: "رفع المستندات غير متاح حاليًا. يُرجى المحاولة بعد قليل.",
  },
  "Drop files here to attach": {
    fa: "فایل‌ها را برای پیوست اینجا رها کنید",
    ar: "أفلت الملفات هنا لإرفاقها",
  },
  "Pasted text attachments": {
    fa: "پیوست‌های متن چسبانده‌شده",
    ar: "مرفقات النص الملصق",
  },
  "Upload files": { fa: "بارگذاری فایل", ar: "رفع ملفات" },
  "Choose from Documents": { fa: "انتخاب از اسناد", ar: "اختيار من المستندات" },
  "Add files or documents": {
    fa: "افزودن فایل یا سند",
    ar: "إضافة ملفات أو مستندات",
  },
  "Attach file": { fa: "پیوست فایل", ar: "إرفاق ملف" },
  Message: { fa: "پیام", ar: "رسالة" },
  "for commands": { fa: "برای فرمان‌ها", ar: "للأوامر" },
  "Shift + Enter for a new line": {
    fa: "Shift + Enter برای خط جدید",
    ar: "Shift + Enter لسطر جديد",
  },
  "1 command available": { fa: "۱ فرمان در دسترس", ar: "أمر واحد متاح" },
  "{count} commands available": {
    fa: "{count} فرمان در دسترس",
    ar: "{count} أوامر متاحة",
  },
  "to record": { fa: "برای ضبط", ar: "للتسجيل" },
  "Dismiss dictation error": { fa: "بستن خطای دیکته", ar: "إغلاق خطأ الإملاء" },
  "↑↓ navigate · Enter select · Esc cancel": {
    fa: "↑↓ جابه‌جایی · Enter انتخاب · Esc لغو",
    ar: "↑↓ تنقّل · Enter اختيار · Esc إلغاء",
  },
  "Show in text field": { fa: "نمایش در کادر متن", ar: "عرض في حقل النص" },
  "Remove pasted text: {label}": {
    fa: "حذف متن چسبانده‌شده: {label}",
    ar: "إزالة النص الملصق: {label}",
  },
  "Remove pasted text": { fa: "حذف متن چسبانده‌شده", ar: "إزالة النص الملصق" },
  "Stop recording": { fa: "توقف ضبط", ar: "إيقاف التسجيل" },
  "Start recording": { fa: "شروع ضبط", ar: "بدء التسجيل" },
  "Start recording ({shortcut})": {
    fa: "شروع ضبط ({shortcut})",
    ar: "بدء التسجيل ({shortcut})",
  },
  Stop: { fa: "توقف", ar: "إيقاف" },
  Record: { fa: "ضبط", ar: "تسجيل" },
  "Speech to text": { fa: "گفتار به متن", ar: "تحويل الكلام إلى نص" },
  "Stop generating": { fa: "توقف تولید", ar: "إيقاف الإنشاء" },
  "Send message": { fa: "ارسال پیام", ar: "إرسال الرسالة" },
  "{size} B": { fa: "{size} بایت", ar: "{size} بايت" },
  "{size} KB": { fa: "{size} کیلوبایت", ar: "{size} ك.ب" },
  "{size} MB": { fa: "{size} مگابایت", ar: "{size} م.ب" },
  "Remove attachment": { fa: "حذف پیوست", ar: "إزالة المرفق" },
  // Queued messages
  "Queued messages": { fa: "پیام‌های در صف", ar: "الرسائل في قائمة الانتظار" },
  "Sends when Collabute finishes replying": {
    fa: "وقتی پاسخ Collabute تمام شود ارسال می‌شود",
    ar: "تُرسل عندما ينتهي Collabute من الرد",
  },
  "Waiting to send": { fa: "در انتظار ارسال", ar: "في انتظار الإرسال" },
  "1 pasted text": { fa: "۱ متن چسبانده‌شده", ar: "نص ملصق واحد" },
  "{count} pasted texts": {
    fa: "{count} متن چسبانده‌شده",
    ar: "{count} نصوص ملصقة",
  },
  "Stop the current reply and send this now": {
    fa: "پاسخ فعلی را متوقف کن و این را همین حالا بفرست",
    ar: "أوقف الرد الحالي وأرسل هذه الرسالة الآن",
  },
  "Send now": { fa: "همین حالا بفرست", ar: "أرسل الآن" },
  "Edit queued message": {
    fa: "ویرایش پیام در صف",
    ar: "تعديل الرسالة في قائمة الانتظار",
  },
  "Remove queued message": {
    fa: "حذف پیام از صف",
    ar: "إزالة الرسالة من قائمة الانتظار",
  },
  Remove: { fa: "حذف", ar: "إزالة" },
  "Queue message": {
    fa: "افزودن پیام به صف",
    ar: "إضافة الرسالة إلى قائمة الانتظار",
  },
});
