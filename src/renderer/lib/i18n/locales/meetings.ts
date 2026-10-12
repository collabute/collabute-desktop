import { defineTranslations } from "@shared/i18n/translate";

/** Meetings list, filters, cards, participants, and the meeting trail. */
export default defineTranslations({
  // Participants
  "{count} more participants": {
    fa: "{count} شرکت‌کننده دیگر",
    ar: "{count} مشاركين آخرين",
  },
  "View 1 meeting participant": {
    fa: "مشاهده ۱ شرکت‌کننده جلسه",
    ar: "عرض مشارك واحد في الاجتماع",
  },
  "View {count} meeting participants": {
    fa: "مشاهده {count} شرکت‌کننده جلسه",
    ar: "عرض {count} مشاركين في الاجتماع",
  },
  "1 additional participant": {
    fa: "۱ شرکت‌کننده دیگر",
    ar: "مشارك إضافي واحد",
  },
  "{count} additional participants": {
    fa: "{count} شرکت‌کننده دیگر",
    ar: "{count} مشاركين إضافيين",
  },
  "No participants": { fa: "بدون شرکت‌کننده", ar: "لا يوجد مشاركون" },
  "Just you": { fa: "فقط شما", ar: "أنت فقط" },
  You: { fa: "شما", ar: "أنت" },
  "Speaker {number}": { fa: "گوینده {number}", ar: "المتحدث {number}" },
  Unknown: { fa: "نامشخص", ar: "غير معروف" },

  // Sorting and filters
  Smart: { fa: "هوشمند", ar: "ذكي" },
  Newest: { fa: "جدیدترین", ar: "الأحدث" },
  Oldest: { fa: "قدیمی‌ترین", ar: "الأقدم" },
  "Newest first": { fa: "اول جدیدترین", ar: "الأحدث أولًا" },
  "Oldest first": { fa: "اول قدیمی‌ترین", ar: "الأقدم أولًا" },
  "All dates": { fa: "همه تاریخ‌ها", ar: "كل التواريخ" },
  "Last 7 days": { fa: "۷ روز گذشته", ar: "آخر 7 أيام" },
  "Last 30 days": { fa: "۳۰ روز گذشته", ar: "آخر 30 يومًا" },
  "Upcoming only": { fa: "فقط پیش‌رو", ar: "القادمة فقط" },
  "All meetings": { fa: "همه جلسه‌ها", ar: "كل الاجتماعات" },
  "With tasks": { fa: "دارای کار", ar: "مع مهام" },
  "Without tasks": { fa: "بدون کار", ar: "بدون مهام" },
  "Filter meetings for today": {
    fa: "فیلتر جلسه‌های امروز",
    ar: "تصفية اجتماعات اليوم",
  },
  "Filter meetings with tasks": {
    fa: "فیلتر جلسه‌های دارای کار",
    ar: "تصفية الاجتماعات التي لها مهام",
  },
  "Sort meetings": { fa: "مرتب‌سازی جلسه‌ها", ar: "ترتيب الاجتماعات" },
  Sort: { fa: "مرتب‌سازی", ar: "ترتيب" },
  "Meeting filters": { fa: "فیلترهای جلسه", ar: "عوامل تصفية الاجتماعات" },
  Filters: { fa: "فیلترها", ar: "عوامل التصفية" },
  Date: { fa: "تاریخ", ar: "التاريخ" },
  "Date filter": { fa: "فیلتر تاریخ", ar: "تصفية التاريخ" },
  "Task presence filter": { fa: "فیلتر وجود کار", ar: "تصفية وجود المهام" },
  Labels: { fa: "برچسب‌ها", ar: "التصنيفات" },
  "No labels yet": { fa: "هنوز برچسبی نیست", ar: "لا توجد تصنيفات بعد" },
  People: { fa: "افراد", ar: "الأشخاص" },
  "No people yet": { fa: "هنوز کسی نیست", ar: "لا يوجد أشخاص بعد" },
  "Search meetings": { fa: "جستجوی جلسه‌ها", ar: "البحث في الاجتماعات" },
  "Search meetings by keyword": {
    fa: "جستجوی جلسه‌ها با کلیدواژه",
    ar: "البحث في الاجتماعات بكلمة مفتاحية",
  },
  "has tasks": { fa: "دارای کار", ar: "لها مهام" },
  "no tasks": { fa: "بدون کار", ar: "بلا مهام" },
  "Status: {status}": { fa: "وضعیت: {status}", ar: "الحالة: {status}" },
  "Source: {source}": { fa: "منبع: {source}", ar: "المصدر: {source}" },
  "Date: {value}": { fa: "تاریخ: {value}", ar: "التاريخ: {value}" },
  "Tasks: {value}": { fa: "کارها: {value}", ar: "المهام: {value}" },
  "Participant: {name}": { fa: "شرکت‌کننده: {name}", ar: "المشارك: {name}" },
  "{visible} of {total}": {
    fa: "{visible} از {total}",
    ar: "{visible} من {total}",
  },

  // Statuses
  "In Progress": { fa: "در جریان", ar: "قيد التقدم" },
  "Transcript ready": { fa: "رونوشت آماده است", ar: "النص المكتوب جاهز" },
  "Conference Room": { fa: "اتاق کنفرانس", ar: "قاعة المؤتمرات" },
  "Live now": { fa: "هم‌اکنون زنده", ar: "مباشر الآن" },
  "Writing up the notes": {
    fa: "در حال نوشتن یادداشت‌ها",
    ar: "جارٍ كتابة الملاحظات",
  },
  "Couldn't process": { fa: "پردازش انجام نشد", ar: "تعذّرت المعالجة" },
  "Prep is ready": { fa: "آمادگی جلسه حاضر است", ar: "التحضير جاهز" },
  "Shared with you": {
    fa: "با شما به اشتراک گذاشته شده",
    ar: "تمت مشاركته معك",
  },
  "All clear": { fa: "همه‌چیز مرتب است", ar: "كل شيء على ما يرام" },
  "in {minutes}m": { fa: "{minutes} دقیقه دیگر", ar: "بعد {minutes} د" },
  "in {hours}h {minutes}m": {
    fa: "{hours} ساعت و {minutes} دقیقه دیگر",
    ar: "بعد {hours} س و{minutes} د",
  },
  "in {hours}h": { fa: "{hours} ساعت دیگر", ar: "بعد {hours} س" },

  // List page
  "Meetings.": { fa: "جلسه‌ها.", ar: "الاجتماعات." },
  "Everything that was said.": { fa: "هر آنچه گفته شد.", ar: "كل ما قيل." },
  "Couldn't load your meetings.": {
    fa: "جلسه‌هایتان بارگذاری نشد.",
    ar: "تعذّر تحميل اجتماعاتك.",
  },
  "Check your connection, then try again.": {
    fa: "اتصال خود را بررسی کنید و دوباره امتحان کنید.",
    ar: "تحقق من اتصالك، ثم حاول مرة أخرى.",
  },
  "Up next": { fa: "بعدی", ar: "التالي" },
  Recent: { fa: "اخیر", ar: "الأخيرة" },
  "Show {count} more": {
    fa: "نمایش {count} مورد دیگر",
    ar: "عرض {count} أخرى",
  },
  "Loading your meetings": {
    fa: "در حال بارگذاری جلسه‌ها",
    ar: "جارٍ تحميل اجتماعاتك",
  },
  "1 meeting": { fa: "۱ جلسه", ar: "اجتماع واحد" },
  "{count} meetings": { fa: "{count} جلسه", ar: "{count} اجتماعات" },
  "1 hour": { fa: "۱ ساعت", ar: "ساعة واحدة" },
  "{count} hours": { fa: "{count} ساعت", ar: "{count} ساعات" },
  "{count} minutes": { fa: "{count} دقیقه", ar: "{count} دقائق" },
  "{total} · {recorded} remembered in {month}": {
    fa: "{total} · {recorded} به خاطر سپرده‌شده در {month}",
    ar: "{total} · {recorded} محفوظة في {month}",
  },
  "Nothing matches “{query}”.": {
    fa: "چیزی با «{query}» مطابقت ندارد.",
    ar: "لا شيء يطابق «{query}».",
  },
  "Try a name, a company or a word someone said.": {
    fa: "یک نام، یک شرکت یا کلمه‌ای که کسی گفته را امتحان کنید.",
    ar: "جرّب اسمًا أو شركة أو كلمة قالها أحدهم.",
  },
  "No meetings fit these filters.": {
    fa: "هیچ جلسه‌ای با این فیلترها جور نیست.",
    ar: "لا توجد اجتماعات تطابق عوامل التصفية هذه.",
  },
  "Clear a filter or two to see more.": {
    fa: "برای دیدن موارد بیشتر، یکی دو فیلتر را بردارید.",
    ar: "أزل عامل تصفية أو اثنين لرؤية المزيد.",
  },
  "Nothing recorded *yet.*": {
    fa: "*هنوز* چیزی ضبط نشده.",
    ar: "لم يُسجَّل شيء *بعد.*",
  },
  "Start a recording on your next call. Notes, decisions and follow-ups land here when it ends.":
    {
      fa: "در تماس بعدی ضبط را شروع کنید. یادداشت‌ها، تصمیم‌ها و پیگیری‌ها پس از پایان اینجا می‌آیند.",
      ar: "ابدأ التسجيل في مكالمتك القادمة. ستظهر الملاحظات والقرارات والمتابعات هنا عند انتهائها.",
    },
  Source: { fa: "منبع", ar: "المصدر" },
  Length: { fa: "مدت", ar: "المدة" },
  Outcome: { fa: "نتیجه", ar: "النتيجة" },
  "Open {title}": { fa: "باز کردن {title}", ar: "فتح {title}" },
  "Actions for {title}": { fa: "اقدام‌ها برای {title}", ar: "إجراءات {title}" },
  "1 task": { fa: "۱ کار", ar: "مهمة واحدة" },
  "View details": { fa: "مشاهده جزئیات", ar: "عرض التفاصيل" },
  "Chat with AI": {
    fa: "گفتگو با هوش مصنوعی",
    ar: "الدردشة مع الذكاء الاصطناعي",
  },

  // Meeting trail
  Decided: { fa: "تصمیم گرفته شد", ar: "تقرّر" },
  "Follow-up": { fa: "پیگیری", ar: "متابعة" },
  "Smart action": { fa: "اقدام هوشمند", ar: "إجراء ذكي" },
  "Queued to start": { fa: "در صف شروع", ar: "في قائمة الانتظار" },
  "Working on it": { fa: "در حال انجام", ar: "قيد العمل" },
  "Opening a pull request": {
    fa: "در حال باز کردن pull request",
    ar: "جارٍ فتح طلب سحب",
  },
  "Pull request ready": { fa: "Pull request آماده است", ar: "طلب السحب جاهز" },
  "Waiting for review": { fa: "در انتظار بازبینی", ar: "بانتظار المراجعة" },
  "Changes requested": { fa: "درخواست تغییر شده", ar: "طُلبت تغييرات" },
  Delivered: { fa: "تحویل شد", ar: "تم التسليم" },
  "Couldn't finish": { fa: "تمام نشد", ar: "تعذّر الإنهاء" },
  "same minute": { fa: "همان دقیقه", ar: "في الدقيقة نفسها" },
  "+{count} min": { fa: "+{count} دقیقه", ar: "+{count} د" },
  "+{count} h": { fa: "+{count} ساعت", ar: "+{count} س" },
  "+{count} d": { fa: "+{count} روز", ar: "+{count} ي" },
  "1 file": { fa: "۱ فایل", ar: "ملف واحد" },
  "{count} files": { fa: "{count} فایل", ar: "{count} ملفات" },
  "Scheduled from this meeting": {
    fa: "زمان‌بندی‌شده از این جلسه",
    ar: "مجدول من هذا الاجتماع",
  },
  Merged: { fa: "ادغام شد", ar: "تم الدمج" },
  "Closed without merging": { fa: "بدون ادغام بسته شد", ar: "أُغلق دون دمج" },
  "Pull request open": { fa: "Pull request باز است", ar: "طلب السحب مفتوح" },
  "PR #{number}": { fa: "PR #{number}", ar: "PR #{number}" },
  Link: { fa: "پیوند", ar: "رابط" },
  "Shared a public link": {
    fa: "پیوند عمومی به اشتراک گذاشته شد",
    ar: "تمت مشاركة رابط عام",
  },
  "Shared a private link": {
    fa: "پیوند خصوصی به اشتراک گذاشته شد",
    ar: "تمت مشاركة رابط خاص",
  },
  "Shared a {target}": {
    fa: "{target} به اشتراک گذاشته شد",
    ar: "تمت مشاركة {target}",
  },
  "Gmail draft to {target}": {
    fa: "پیش‌نویس Gmail برای {target}",
    ar: "مسودة Gmail إلى {target}",
  },
  "Posted to {target}": { fa: "در {target} منتشر شد", ar: "نُشر في {target}" },
  "Sent to {target}": { fa: "به {target} ارسال شد", ar: "أُرسل إلى {target}" },

  // Notetaker
  "Notetaker scheduled": {
    fa: "یادداشت‌بردار زمان‌بندی شد",
    ar: "تمت جدولة مدوّن الملاحظات",
  },
  "In meeting": { fa: "در جلسه", ar: "في الاجتماع" },
  "Processing notes": {
    fa: "در حال پردازش یادداشت‌ها",
    ar: "جارٍ معالجة الملاحظات",
  },
  "Notes ready": { fa: "یادداشت‌ها آماده است", ar: "الملاحظات جاهزة" },
  "Removing…": { fa: "در حال حذف…", ar: "جارٍ الإزالة…" },
  "Retry notetaker": {
    fa: "تلاش دوباره یادداشت‌بردار",
    ar: "إعادة محاولة مدوّن الملاحظات",
  },
  "Send notetaker": { fa: "ارسال یادداشت‌بردار", ar: "إرسال مدوّن الملاحظات" },

  // Highlight kinds and actions
  Commitment: { fa: "تعهد", ar: "التزام" },
  Decision: { fa: "تصمیم", ar: "قرار" },
  "Open question": { fa: "پرسش باز", ar: "سؤال مفتوح" },
  Reference: { fa: "ارجاع", ar: "مرجع" },
  Create: { fa: "ایجاد", ar: "إنشاء" },
  "Log decision": { fa: "ثبت تصمیم", ar: "تسجيل القرار" },
  Log: { fa: "ثبت", ar: "تسجيل" },
  "Ask AI": { fa: "پرسیدن از هوش مصنوعی", ar: "اسأل الذكاء الاصطناعي" },
  "Open in chat": { fa: "باز کردن در گفتگو", ar: "فتح في المحادثة" },
  Send: { fa: "ارسال", ar: "إرسال" },
  "Save as note": { fa: "ذخیره به‌عنوان یادداشت", ar: "حفظ كملاحظة" },
  "Create calendar event": {
    fa: "ایجاد رویداد تقویم",
    ar: "إنشاء حدث في التقويم",
  },
  Schedule: { fa: "زمان‌بندی", ar: "جدولة" },
  "Task created": { fa: "کار ایجاد شد", ar: "تم إنشاء المهمة" },
  "Message sent": { fa: "پیام ارسال شد", ar: "تم إرسال الرسالة" },
  "Decision logged": { fa: "تصمیم ثبت شد", ar: "تم تسجيل القرار" },
  "Note saved": { fa: "یادداشت ذخیره شد", ar: "تم حفظ الملاحظة" },
  "Event scheduled": { fa: "رویداد زمان‌بندی شد", ar: "تمت جدولة الحدث" },

  // Deletion errors
  "This meeting is still being finalized and can’t be deleted yet. Please try again shortly.":
    {
      fa: "این جلسه هنوز در حال نهایی شدن است و فعلاً حذف نمی‌شود. کمی بعد دوباره امتحان کنید.",
      ar: "لا يزال هذا الاجتماع قيد الإنهاء ولا يمكن حذفه بعد. يُرجى المحاولة بعد قليل.",
    },
  "You no longer have permission to delete this meeting.": {
    fa: "دیگر اجازه حذف این جلسه را ندارید.",
    ar: "لم تعد لديك صلاحية حذف هذا الاجتماع.",
  },
  "Connect to the internet, then try deleting this meeting again.": {
    fa: "به اینترنت وصل شوید و دوباره برای حذف این جلسه تلاش کنید.",
    ar: "اتصل بالإنترنت، ثم حاول حذف هذا الاجتماع مرة أخرى.",
  },
  "We couldn’t reach Collabute. The meeting is back in your list—please try again.":
    {
      fa: "به Collabute دسترسی پیدا نکردیم. جلسه به فهرست شما برگشت؛ دوباره امتحان کنید.",
      ar: "تعذّر الوصول إلى Collabute. عاد الاجتماع إلى قائمتك، يُرجى المحاولة مرة أخرى.",
    },
  "We couldn’t delete this meeting. It’s back in your list. Please try again.":
    {
      fa: "این جلسه حذف نشد و به فهرست شما برگشت. دوباره امتحان کنید.",
      ar: "تعذّر حذف هذا الاجتماع. عاد إلى قائمتك. يُرجى المحاولة مرة أخرى.",
    },

  // Meeting panels
  "Reading last notes and open work…": {
    fa: "در حال خواندن آخرین یادداشت‌ها و کارهای باز…",
    ar: "جارٍ قراءة آخر الملاحظات والعمل المفتوح…",
  },
  "Draft a follow-up": { fa: "نوشتن پیش‌نویس پیگیری", ar: "صياغة متابعة" },
  "Failed to load suggested tasks": {
    fa: "کارهای پیشنهادی بارگذاری نشد",
    ar: "فشل تحميل المهام المقترحة",
  },
  "Follow-ups": { fa: "پیگیری‌ها", ar: "المتابعات" },
  "Tasks drafted from what was said. Approve the ones that are right.": {
    fa: "کارهایی که از گفته‌ها پیش‌نویس شده‌اند. موارد درست را تأیید کنید.",
    ar: "مهام صيغت مما قيل. وافق على الصحيح منها.",
  },
  "Smart actions": { fa: "اقدام‌های هوشمند", ar: "الإجراءات الذكية" },
  "Spotted in the conversation. Confirm to act on them.": {
    fa: "در گفتگو پیدا شد. برای انجام، تأیید کنید.",
    ar: "رُصدت في المحادثة. أكّد لتنفيذها.",
  },
  "Working on it…": { fa: "در حال انجام…", ar: "جارٍ العمل عليه…" },
  "View source in transcript": {
    fa: "مشاهده منبع در رونوشت",
    ar: "عرض المصدر في النص",
  },
  "What you wanted from this meeting": {
    fa: "آنچه از این جلسه می‌خواستید",
    ar: "ما أردته من هذا الاجتماع",
  },
  "Did I get it?": { fa: "به آن رسیدم؟", ar: "هل حققته؟" },
  "Meeting trail": { fa: "مسیر جلسه", ar: "مسار الاجتماع" },
  Trail: { fa: "مسیر", ar: "المسار" },
  "Show this moment in the transcript": {
    fa: "نمایش این لحظه در رونوشت",
    ar: "عرض هذه اللحظة في النص",
  },
  "Also from this meeting": {
    fa: "همچنین از این جلسه",
    ar: "أيضًا من هذا الاجتماع",
  },
  "Sent about the meeting": {
    fa: "ارسال‌شده درباره جلسه",
    ar: "أُرسل بشأن الاجتماع",
  },
  "Decisions from memory couldn't load just now, so some moments may be missing.":
    {
      fa: "تصمیم‌ها از حافظه فعلاً بارگذاری نشدند، پس ممکن است بعضی لحظه‌ها نباشند.",
      ar: "تعذّر تحميل القرارات من الذاكرة الآن، لذا قد تنقص بعض اللحظات.",
    },
  "Before this meeting": { fa: "پیش از این جلسه", ar: "قبل هذا الاجتماع" },
  "Reading past meetings and open work…": {
    fa: "در حال خواندن جلسه‌های گذشته و کارهای باز…",
    ar: "جارٍ قراءة الاجتماعات السابقة والعمل المفتوح…",
  },
  "No prep yet.": { fa: "هنوز آمادگی‌ای نیست.", ar: "لا يوجد تحضير بعد." },
  "Prepare now": { fa: "الان آماده کن", ar: "حضّر الآن" },
  "Detection failed": { fa: "تشخیص انجام نشد", ar: "فشل الاكتشاف" },
  "What can I do with this?": {
    fa: "با این چه کار می‌توانم بکنم؟",
    ar: "ماذا يمكنني أن أفعل بهذا؟",
  },
  "Delete meeting?": { fa: "جلسه حذف شود؟", ar: "حذف الاجتماع؟" },
  "{title} and its stored content will be permanently removed. This can't be undone.":
    {
      fa: "{title} و محتوای ذخیره‌شده‌اش برای همیشه حذف می‌شود. این کار برگشت‌پذیر نیست.",
      ar: "سيُحذف {title} ومحتواه المخزّن نهائيًا. لا يمكن التراجع عن ذلك.",
    },
  "Loading meetings...": {
    fa: "در حال بارگذاری جلسه‌ها...",
    ar: "جارٍ تحميل الاجتماعات...",
  },
  Previous: { fa: "قبلی", ar: "السابق" },
  "Page {page} of {total}": {
    fa: "صفحه {page} از {total}",
    ar: "الصفحة {page} من {total}",
  },
  "No meetings yet. Start a recording to create your first meeting.": {
    fa: "هنوز جلسه‌ای نیست. برای ساختن اولین جلسه ضبط را شروع کنید.",
    ar: "لا توجد اجتماعات بعد. ابدأ تسجيلًا لإنشاء اجتماعك الأول.",
  },
  "No meetings match this filter.": {
    fa: "هیچ جلسه‌ای با این فیلتر جور نیست.",
    ar: "لا توجد اجتماعات تطابق عامل التصفية هذا.",
  },
  "No meetings": { fa: "جلسه‌ای نیست", ar: "لا توجد اجتماعات" },
  "Select text to ask": {
    fa: "برای پرسیدن متنی را انتخاب کنید",
    ar: "حدّد نصًا للسؤال",
  },
  "Not useful": { fa: "مفید نبود", ar: "غير مفيد" },
  "Your answer": { fa: "پاسخ شما", ar: "إجابتك" },
  "Not sent": { fa: "ارسال نشد", ar: "لم يُرسل" },
  "Sent via {app}": { fa: "ارسال از طریق {app}", ar: "أُرسل عبر {app}" },
  "Ask agent about this selection": {
    fa: "از عامل درباره این بخش بپرسید",
    ar: "اسأل الوكيل عن هذا التحديد",
  },
  "Ask agent": { fa: "پرسیدن از عامل", ar: "اسأل الوكيل" },
  Offline: { fa: "آفلاین", ar: "غير متصل" },
  "Sync error": { fa: "خطای همگام‌سازی", ar: "خطأ في المزامنة" },
  "Pending sync": { fa: "در انتظار همگام‌سازی", ar: "بانتظار المزامنة" },
  "Meeting notes": { fa: "یادداشت‌های جلسه", ar: "ملاحظات الاجتماع" },
  "Write notes...": { fa: "یادداشت بنویسید...", ar: "اكتب ملاحظات..." },
});
