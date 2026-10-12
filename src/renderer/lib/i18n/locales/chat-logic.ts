import { defineTranslations } from "@shared/i18n/translate";

export default defineTranslations({
  // Voice input
  "Microphone permission is required for voice input.": {
    fa: "برای ورودی صوتی به اجازهٔ دسترسی به میکروفون نیاز است.",
    ar: "يلزم منح إذن الميكروفون لاستخدام الإدخال الصوتي.",
  },
  "No microphone was found.": {
    fa: "میکروفونی پیدا نشد.",
    ar: "لم يتم العثور على ميكروفون.",
  },
  "Sign in again to use voice input.": {
    fa: "برای استفاده از ورودی صوتی دوباره وارد شوید.",
    ar: "سجّل الدخول مرة أخرى لاستخدام الإدخال الصوتي.",
  },
  "Voice input was blocked by security settings. Restart the app and try again.":
    {
      fa: "ورودی صوتی توسط تنظیمات امنیتی مسدود شد. برنامه را دوباره باز کنید و دوباره امتحان کنید.",
      ar: "حظرت إعدادات الأمان الإدخال الصوتي. أعد تشغيل التطبيق وحاول مرة أخرى.",
    },
  "AI voice transcription is temporarily unavailable.": {
    fa: "تبدیل گفتار به متن با هوش مصنوعی موقتاً در دسترس نیست.",
    ar: "تحويل الصوت إلى نص بالذكاء الاصطناعي غير متاح مؤقتًا.",
  },
  "Voice transcription dropped before it finished. Please try again.": {
    fa: "تبدیل گفتار به متن پیش از پایان قطع شد. لطفاً دوباره امتحان کنید.",
    ar: "انقطع تحويل الصوت إلى نص قبل اكتماله. يُرجى المحاولة مرة أخرى.",
  },
  "The voice service rejected the transcription session. Try again.": {
    fa: "سرویس صوتی جلسهٔ تبدیل گفتار را نپذیرفت. دوباره امتحان کنید.",
    ar: "رفضت خدمة الصوت جلسة التحويل إلى نص. حاول مرة أخرى.",
  },
  "AI voice transcription could not start. Please try again.": {
    fa: "تبدیل گفتار به متن با هوش مصنوعی شروع نشد. لطفاً دوباره امتحان کنید.",
    ar: "تعذّر بدء تحويل الصوت إلى نص بالذكاء الاصطناعي. يُرجى المحاولة مرة أخرى.",
  },
  "Live AI voice input is not supported in this environment.": {
    fa: "ورودی صوتی زندهٔ هوش مصنوعی در این محیط پشتیبانی نمی‌شود.",
    ar: "الإدخال الصوتي المباشر بالذكاء الاصطناعي غير مدعوم في هذه البيئة.",
  },
  "The final transcript took too long. Your captured draft was kept.": {
    fa: "متن نهایی بیش از حد طول کشید. پیش‌نویس ضبط‌شدهٔ شما حفظ شد.",
    ar: "استغرق النص النهائي وقتًا طويلًا. تم الاحتفاظ بالمسودة التي التقطتها.",
  },
  "Starting dictation...": {
    fa: "در حال شروع دیکته...",
    ar: "جارٍ بدء الإملاء...",
  },
  "Listening. Press Esc to stop.": {
    fa: "در حال گوش دادن. برای توقف Esc را بزنید.",
    ar: "جارٍ الاستماع. اضغط Esc للإيقاف.",
  },
  "Stopping dictation...": {
    fa: "در حال توقف دیکته...",
    ar: "جارٍ إيقاف الإملاء...",
  },
  "Speech input is unavailable while meeting recording is active.": {
    fa: "هنگام ضبط جلسه، ورودی گفتاری در دسترس نیست.",
    ar: "الإدخال الصوتي غير متاح أثناء تسجيل الاجتماع.",
  },

  // Chat stream errors
  "The response stopped making progress. Please send your message again.": {
    fa: "پاسخ متوقف شد. لطفاً پیامتان را دوباره بفرستید.",
    ar: "توقّف الرد عن التقدّم. يُرجى إرسال رسالتك مرة أخرى.",
  },
  "The response could not be completed.": {
    fa: "پاسخ کامل نشد.",
    ar: "تعذّر إكمال الرد.",
  },
  "Chat is not ready yet. Please try again in a moment.": {
    fa: "گفتگو هنوز آماده نیست. لطفاً چند لحظهٔ دیگر دوباره امتحان کنید.",
    ar: "المحادثة ليست جاهزة بعد. يُرجى المحاولة مرة أخرى بعد قليل.",
  },
  "Failed to get response": {
    fa: "دریافت پاسخ ناموفق بود",
    ar: "تعذّر الحصول على رد",
  },
  "Unknown error": {
    fa: "خطای ناشناخته",
    ar: "خطأ غير معروف",
  },
  "Retrieval contract validation failed: {error}": {
    fa: "اعتبارسنجی قرارداد بازیابی ناموفق بود: {error}",
    ar: "فشل التحقق من عقد الاسترجاع: {error}",
  },
  "Selection timed out. Please try again.": {
    fa: "زمان انتخاب به پایان رسید. لطفاً دوباره امتحان کنید.",
    ar: "انتهت مهلة الاختيار. يُرجى المحاولة مرة أخرى.",
  },
  "Failed to apply selection": {
    fa: "اعمال انتخاب ناموفق بود",
    ar: "تعذّر تطبيق الاختيار",
  },

  // Slash-command messages (shown as the user's chat bubble)
  "Show me meetings from {filter}": {
    fa: "جلسه‌های {filter} را نشانم بده",
    ar: "اعرض لي اجتماعات {filter}",
  },
  "Show me recent meetings": {
    fa: "جلسه‌های اخیر را نشانم بده",
    ar: "اعرض لي الاجتماعات الأخيرة",
  },
  "Which meeting would you like to open?": {
    fa: "کدام جلسه را می‌خواهید باز کنید؟",
    ar: "أي اجتماع تريد فتحه؟",
  },
  "Show me upcoming calendar events": {
    fa: "رویدادهای پیش‌روی تقویم را نشانم بده",
    ar: "اعرض لي أحداث التقويم القادمة",
  },
  "Extract tasks from this meeting": {
    fa: "کارهای این جلسه را استخراج کن",
    ar: "استخرج المهام من هذا الاجتماع",
  },
  "Show me my {filter} tasks": {
    fa: "کارهای {filter} من را نشانم بده",
    ar: "اعرض لي مهامي {filter}",
  },
  "Show me my tasks": {
    fa: "کارهایم را نشانم بده",
    ar: "اعرض لي مهامي",
  },
  "Show me my open tasks": {
    fa: "کارهای باز من را نشانم بده",
    ar: "اعرض لي مهامي المفتوحة",
  },
  "Create a task: {title}": {
    fa: "یک کار بساز: {title}",
    ar: "أنشئ مهمة: {title}",
  },
  "What task would you like to create?": {
    fa: "چه کاری می‌خواهید بسازید؟",
    ar: "ما المهمة التي تريد إنشاءها؟",
  },
  "Extract decisions from this meeting": {
    fa: "تصمیم‌های این جلسه را استخراج کن",
    ar: "استخرج القرارات من هذا الاجتماع",
  },
  "Show me decisions about {topic}": {
    fa: "تصمیم‌های مربوط به {topic} را نشانم بده",
    ar: "اعرض لي القرارات المتعلقة بـ {topic}",
  },
  "Show me recent decisions": {
    fa: "تصمیم‌های اخیر را نشانم بده",
    ar: "اعرض لي القرارات الأخيرة",
  },
  "Show me active topics across meetings": {
    fa: "موضوع‌های فعال در جلسه‌ها را نشانم بده",
    ar: "اعرض لي المواضيع النشطة عبر الاجتماعات",
  },
  "Show me organizational memory insights": {
    fa: "بینش‌های حافظهٔ سازمانی را نشانم بده",
    ar: "اعرض لي رؤى الذاكرة المؤسسية",
  },
  "Show me my folders": {
    fa: "پوشه‌هایم را نشانم بده",
    ar: "اعرض لي مجلداتي",
  },
  "Which folder would you like to open?": {
    fa: "کدام پوشه را می‌خواهید باز کنید؟",
    ar: "أي مجلد تريد فتحه؟",
  },
  "Search for: {query}": {
    fa: "جستجو برای: {query}",
    ar: "ابحث عن: {query}",
  },
  "What would you like to search for?": {
    fa: "دنبال چه می‌گردید؟",
    ar: "عمّ تريد البحث؟",
  },
  "Show me the meeting summary": {
    fa: "خلاصهٔ جلسه را نشانم بده",
    ar: "اعرض لي ملخص الاجتماع",
  },
  "Show me the full transcript": {
    fa: "متن کامل جلسه را نشانم بده",
    ar: "اعرض لي النص الكامل",
  },
  "Share this meeting to Slack": {
    fa: "این جلسه را در Slack به اشتراک بگذار",
    ar: "شارك هذا الاجتماع على Slack",
  },
  "Regenerate the meeting summary": {
    fa: "خلاصهٔ جلسه را دوباره بساز",
    ar: "أعد إنشاء ملخص الاجتماع",
  },
  "Export this meeting data": {
    fa: "داده‌های این جلسه را خروجی بگیر",
    ar: "صدّر بيانات هذا الاجتماع",
  },
  "What would you like to know about this meeting?": {
    fa: "دربارهٔ این جلسه چه می‌خواهید بدانید؟",
    ar: "ماذا تريد أن تعرف عن هذا الاجتماع؟",
  },
  "What are the key discussion points from this meeting?": {
    fa: "نکته‌های کلیدی گفتگو در این جلسه چه بود؟",
    ar: "ما أبرز نقاط النقاش في هذا الاجتماع؟",
  },
  "Who participated in this meeting and what did they contribute?": {
    fa: "چه کسانی در این جلسه شرکت کردند و هر کدام چه سهمی داشتند؟",
    ar: "من شارك في هذا الاجتماع وما الذي أسهم به كل منهم؟",
  },
  "Show me the meeting timeline with key moments": {
    fa: "خط زمانی جلسه را با لحظه‌های کلیدی نشانم بده",
    ar: "اعرض لي الخط الزمني للاجتماع مع اللحظات الرئيسية",
  },

  // Action confirmations
  "Failed to confirm action": {
    fa: "تأیید اقدام ناموفق بود",
    ar: "تعذّر تأكيد الإجراء",
  },
  "This interaction is not available.": {
    fa: "این تعامل در دسترس نیست.",
    ar: "هذا التفاعل غير متاح.",
  },
  "The action could not be completed.": {
    fa: "اقدام کامل نشد.",
    ar: "تعذّر إكمال الإجراء.",
  },
  "This action is still processing. Please retry shortly.": {
    fa: "این اقدام هنوز در حال پردازش است. لطفاً کمی بعد دوباره امتحان کنید.",
    ar: "لا يزال هذا الإجراء قيد المعالجة. يُرجى إعادة المحاولة بعد قليل.",
  },
  "This action is no longer available. Please try again.": {
    fa: "این اقدام دیگر در دسترس نیست. لطفاً دوباره امتحان کنید.",
    ar: "هذا الإجراء لم يعد متاحًا. يُرجى المحاولة مرة أخرى.",
  },
  "Action cancelled.": {
    fa: "اقدام لغو شد.",
    ar: "تم إلغاء الإجراء.",
  },
  "Action completed.": {
    fa: "اقدام انجام شد.",
    ar: "اكتمل الإجراء.",
  },
  "Removed the source from the company brain.": {
    fa: "منبع از حافظهٔ شرکت حذف شد.",
    ar: "تمت إزالة المصدر من عقل الشركة.",
  },
  "Updated company brain source: {title}.": {
    fa: "منبع حافظهٔ شرکت به‌روز شد: {title}.",
    ar: "تم تحديث مصدر عقل الشركة: {title}.",
  },
  "Updated the company brain source.": {
    fa: "منبع حافظهٔ شرکت به‌روز شد.",
    ar: "تم تحديث مصدر عقل الشركة.",
  },
  "Saved to company brain: {title}.": {
    fa: "در حافظهٔ شرکت ذخیره شد: {title}.",
    ar: "تم الحفظ في عقل الشركة: {title}.",
  },
  "Saved to company brain.": {
    fa: "در حافظهٔ شرکت ذخیره شد.",
    ar: "تم الحفظ في عقل الشركة.",
  },
  "Task action completed.": {
    fa: "اقدام روی کار انجام شد.",
    ar: "اكتمل إجراء المهمة.",
  },
  "Task actions completed.": {
    fa: "اقدام‌ها روی کارها انجام شد.",
    ar: "اكتملت إجراءات المهام.",
  },
  "Calendar action completed.": {
    fa: "اقدام تقویم انجام شد.",
    ar: "اكتمل إجراء التقويم.",
  },
  "Routine created.": {
    fa: "روال ساخته شد.",
    ar: "تم إنشاء الروتين.",
  },
  "Notion action completed.": {
    fa: "اقدام Notion انجام شد.",
    ar: "اكتمل إجراء Notion.",
  },
  "Email action completed.": {
    fa: "اقدام ایمیل انجام شد.",
    ar: "اكتمل إجراء البريد الإلكتروني.",
  },
  "This approval cannot be resumed safely after reload. Ask the assistant to regenerate the preview.":
    {
      fa: "این تأیید پس از بارگذاری دوباره، با اطمینان قابل ادامه نیست. از دستیار بخواهید پیش‌نمایش را دوباره بسازد.",
      ar: "لا يمكن استئناف هذه الموافقة بأمان بعد إعادة التحميل. اطلب من المساعد إعادة إنشاء المعاينة.",
    },
  "{count} pending items": {
    fa: "{count} مورد در انتظار",
    ar: "{count} عناصر معلّقة",
  },

  // Reasoning
  "Thought for a moment": {
    fa: "لحظه‌ای فکر کرد",
    ar: "فكّر للحظة",
  },
  "Thought for {seconds}s": {
    fa: "{seconds} ثانیه فکر کرد",
    ar: "فكّر لمدة {seconds} ث",
  },
  "Thought for {minutes}m": {
    fa: "{minutes} دقیقه فکر کرد",
    ar: "فكّر لمدة {minutes} د",
  },
  "Thought for {minutes}m {seconds}s": {
    fa: "{minutes} دقیقه و {seconds} ثانیه فکر کرد",
    ar: "فكّر لمدة {minutes} د و{seconds} ث",
  },

  // Connect prompts
  "Can't create events yet": {
    fa: "هنوز نمی‌تواند رویداد بسازد",
    ar: "لا يمكن إنشاء أحداث بعد",
  },
  "Connect to continue": {
    fa: "برای ادامه وصل کنید",
    ar: "اتصل للمتابعة",
  },

  // Work timeline
  "{count} tool calls": {
    fa: "{count} فراخوانی ابزار",
    ar: "{count} استدعاءات أدوات",
  },

  // Pasted text chip
  "Pasted text": {
    fa: "متن چسبانده‌شده",
    ar: "نص ملصوق",
  },

  // OpenMoji status icons (aria labels)
  Critical: { fa: "بحرانی", ar: "حرج" },
  "High priority": { fa: "اولویت بالا", ar: "أولوية عالية" },
  "Needs attention": { fa: "نیازمند توجه", ar: "يحتاج إلى انتباه" },
  "On track": { fa: "طبق برنامه", ar: "على المسار الصحيح" },
  Complete: { fa: "کامل", ar: "مكتمل" },
  Warning: { fa: "هشدار", ar: "تحذير" },
  Idea: { fa: "ایده", ar: "فكرة" },
  Highlight: { fa: "نکتهٔ برجسته", ar: "أبرز نقطة" },
  Blocked: { fa: "مسدود", ar: "متوقف" },
  Priority: { fa: "اولویت", ar: "أولوية" },
  Goal: { fa: "هدف", ar: "هدف" },
  Tasks: { fa: "کارها", ar: "المهام" },
  Review: { fa: "بازبینی", ar: "مراجعة" },

  // Task priority / status enums (humanizeEnum)
  Urgent: { fa: "فوری", ar: "عاجل" },
  High: { fa: "بالا", ar: "عالية" },
  Medium: { fa: "متوسط", ar: "متوسطة" },
  Low: { fa: "پایین", ar: "منخفضة" },
  None: { fa: "هیچ", ar: "لا شيء" },
  "No priority": { fa: "بدون اولویت", ar: "بدون أولوية" },
  Backlog: { fa: "بک‌لاگ", ar: "قائمة الانتظار" },
  Todo: { fa: "برای انجام", ar: "للتنفيذ" },
  "In progress": { fa: "در حال انجام", ar: "قيد التنفيذ" },
  "In review": { fa: "در حال بازبینی", ar: "قيد المراجعة" },
  Cancelled: { fa: "لغوشده", ar: "ملغاة" },
  Canceled: { fa: "لغوشده", ar: "ملغاة" },
});
