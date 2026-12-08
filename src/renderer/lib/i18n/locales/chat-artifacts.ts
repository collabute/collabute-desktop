import { defineTranslations } from "@shared/i18n/translate";

/** Chat artifact cards: task, email, calendar, Notion, routine, and connect prompts. */
export default defineTranslations({
  // Tasks and issues
  "That didn't go through. Try again.": {
    fa: "انجام نشد. دوباره امتحان کنید.",
    ar: "لم يتم ذلك. حاول مرة أخرى.",
  },
  "and {count} more": { fa: "و {count} مورد دیگر", ar: "و{count} أخرى" },
  "Not found: {keys}": { fa: "پیدا نشد: {keys}", ar: "غير موجود: {keys}" },
  "Updated {updated}; {failed} didn't change.": {
    fa: "{updated} مورد به‌روز شد؛ {failed} مورد تغییر نکرد.",
    ar: "تم تحديث {updated}؛ لم يتغير {failed}.",
  },
  "Updated {updated} tasks.": {
    fa: "{updated} کار به‌روز شد.",
    ar: "تم تحديث {updated} مهمة.",
  },
  Confirm: { fa: "تأیید", ar: "تأكيد" },
  "Create issue": { fa: "ایجاد ایشو", ar: "إنشاء مشكلة" },
  "Create task": { fa: "ایجاد کار", ar: "إنشاء مهمة" },
  "Update issue": { fa: "به‌روزرسانی ایشو", ar: "تحديث المشكلة" },
  "Update task": { fa: "به‌روزرسانی کار", ar: "تحديث المهمة" },
  "Assign issue": { fa: "واگذاری ایشو", ar: "إسناد المشكلة" },
  "Assign task": { fa: "واگذاری کار", ar: "إسناد المهمة" },
  "Create 1 issue": { fa: "ایجاد ۱ ایشو", ar: "إنشاء مشكلة واحدة" },
  "Create {count} issues": {
    fa: "ایجاد {count} ایشو",
    ar: "إنشاء {count} مشكلات",
  },
  "Create 1 task": { fa: "ایجاد ۱ کار", ar: "إنشاء مهمة واحدة" },
  "Create {count} tasks": { fa: "ایجاد {count} کار", ar: "إنشاء {count} مهام" },
  "Updated {key}": { fa: "{key} به‌روزرسانی شد", ar: "تم تحديث {key}" },
  Updated: { fa: "به‌روزرسانی شد", ar: "تم التحديث" },
  "Assigned {key}": { fa: "{key} واگذار شد", ar: "تم إسناد {key}" },
  Assigned: { fa: "واگذار شد", ar: "تم الإسناد" },
  "Created {key} in {provider}": {
    fa: "{key} در {provider} ایجاد شد",
    ar: "تم إنشاء {key} في {provider}",
  },
  "Created {key}": { fa: "{key} ایجاد شد", ar: "تم إنشاء {key}" },
  "Created in {provider}": {
    fa: "در {provider} ایجاد شد",
    ar: "تم الإنشاء في {provider}",
  },
  Created: { fa: "ایجاد شد", ar: "تم الإنشاء" },
  "View in {provider}": { fa: "مشاهده در {provider}", ar: "عرض في {provider}" },
  "View task": { fa: "مشاهده کار", ar: "عرض المهمة" },
  "{created} of {total} tasks created": {
    fa: "{created} از {total} کار ایجاد شد",
    ar: "تم إنشاء {created} من {total} مهام",
  },
  "1 task created": { fa: "۱ کار ایجاد شد", ar: "تم إنشاء مهمة واحدة" },
  "{count} tasks created": {
    fa: "{count} کار ایجاد شد",
    ar: "تم إنشاء {count} مهام",
  },
  "Retry failed": {
    fa: "تلاش دوباره برای ناموفق‌ها",
    ar: "إعادة محاولة الفاشلة",
  },
  Task: { fa: "کار", ar: "مهمة" },
  "Due {date}": { fa: "سررسید {date}", ar: "الاستحقاق {date}" },
  "Task creation cancelled": {
    fa: "ایجاد کار لغو شد",
    ar: "تم إلغاء إنشاء المهمة",
  },
  "{current} of {total} done": {
    fa: "{current} از {total} انجام شد",
    ar: "اكتمل {current} من {total}",
  },
  "To do": { fa: "برای انجام", ar: "للتنفيذ" },
  Unassigned: { fa: "بدون مسئول", ar: "غير مُسنَدة" },
  "Missing task": { fa: "کار پیدا نشد", ar: "المهمة مفقودة" },

  // Company brain
  "Remove source": { fa: "حذف منبع", ar: "إزالة المصدر" },
  "Apply correction": { fa: "اعمال اصلاح", ar: "تطبيق التصحيح" },
  "Add source": { fa: "افزودن منبع", ar: "إضافة مصدر" },
  "Company brain": { fa: "حافظه شرکت", ar: "ذاكرة الشركة" },
  "Remove source from the company brain?": {
    fa: "منبع از حافظه شرکت حذف شود؟",
    ar: "هل تريد إزالة المصدر من ذاكرة الشركة؟",
  },
  "Apply this company brain correction?": {
    fa: "این اصلاح در حافظه شرکت اعمال شود؟",
    ar: "هل تريد تطبيق هذا التصحيح على ذاكرة الشركة؟",
  },
  "Add this source to the company brain?": {
    fa: "این منبع به حافظه شرکت اضافه شود؟",
    ar: "هل تريد إضافة هذا المصدر إلى ذاكرة الشركة؟",
  },
  "Applying company brain change…": {
    fa: "در حال اعمال تغییر در حافظه شرکت…",
    ar: "جارٍ تطبيق التغيير على ذاكرة الشركة…",
  },
  "Company brain change failed": {
    fa: "تغییر حافظه شرکت انجام نشد",
    ar: "فشل تغيير ذاكرة الشركة",
  },
  "Company brain change cancelled": {
    fa: "تغییر حافظه شرکت لغو شد",
    ar: "تم إلغاء تغيير ذاكرة الشركة",
  },
  "Removed from company brain": {
    fa: "از حافظه شرکت حذف شد",
    ar: "تمت الإزالة من ذاكرة الشركة",
  },
  "Company brain source updated": {
    fa: "منبع حافظه شرکت به‌روزرسانی شد",
    ar: "تم تحديث مصدر ذاكرة الشركة",
  },
  "Saved to company brain": {
    fa: "در حافظه شرکت ذخیره شد",
    ar: "تم الحفظ في ذاكرة الشركة",
  },
  "No organization memory was changed.": {
    fa: "هیچ تغییری در حافظه سازمان ایجاد نشد.",
    ar: "لم يتم تغيير ذاكرة المؤسسة.",
  },
  "The change could not be applied.": {
    fa: "تغییر اعمال نشد.",
    ar: "تعذّر تطبيق التغيير.",
  },

  // Statuses
  Completed: { fa: "تکمیل شد", ar: "مكتمل" },
  Processing: { fa: "در حال پردازش", ar: "قيد المعالجة" },
  Scheduled: { fa: "زمان‌بندی‌شده", ar: "مجدول" },
  Failed: { fa: "ناموفق", ar: "فشل" },
  Working: { fa: "در حال انجام", ar: "قيد التنفيذ" },
  "Needs approval": { fa: "نیاز به تأیید", ar: "بحاجة إلى موافقة" },
  Expired: { fa: "منقضی شده", ar: "منتهي الصلاحية" },
  Stopped: { fa: "متوقف شد", ar: "متوقف" },
  "to approve": { fa: "برای تأیید", ar: "للموافقة" },

  // A job started on the user's Mac
  "Working · {elapsed}": {
    fa: "در حال انجام · {elapsed}",
    ar: "قيد التنفيذ · {elapsed}",
  },
  "No longer available": { fa: "دیگر در دسترس نیست", ar: "لم يعد متاحًا" },
  "Work on your Mac": { fa: "کار روی Mac شما", ar: "عمل على الـMac الخاص بك" },
  "In {project}": { fa: "در {project}", ar: "في {project}" },
  "Continues “{title}”": {
    fa: "ادامهٔ «{title}»",
    ar: "متابعة «{title}»",
  },
  "This job isn't in the app any more.": {
    fa: "این کار دیگر در برنامه نیست.",
    ar: "لم تعد هذه المهمة موجودة في التطبيق.",
  },
  "The agent is waiting for you.": {
    fa: "عامل منتظر شماست.",
    ar: "الوكيل بانتظارك.",
  },
  "Reply here with your answer.": {
    fa: "پاسخ خود را همین‌جا بنویسید.",
    ar: "اكتب إجابتك هنا.",
  },
  "Approve {title}": { fa: "تأیید {title}", ar: "الموافقة على {title}" },
  "Deny {title}": { fa: "رد کردن {title}", ar: "رفض {title}" },
  "Stop {title}": { fa: "توقف {title}", ar: "إيقاف {title}" },
  "Open the job to answer it.": {
    fa: "برای پاسخ دادن، کار را باز کنید.",
    ar: "افتح المهمة للرد عليها.",
  },
  "You stopped this job.": {
    fa: "این کار را متوقف کردید.",
    ar: "لقد أوقفت هذه المهمة.",
  },
  Agent: { fa: "عامل", ar: "الوكيل" },
  "on your Mac": { fa: "روی Mac شما", ar: "على الـMac الخاص بك" },
  "View job": { fa: "مشاهدهٔ کار", ar: "عرض المهمة" },

  // Meeting summary
  "Unknown date": { fa: "تاریخ نامشخص", ar: "تاريخ غير معروف" },
  "Today at {time}": { fa: "امروز ساعت {time}", ar: "اليوم في {time}" },
  "Yesterday at {time}": { fa: "دیروز ساعت {time}", ar: "أمس في {time}" },
  "Meeting summary": { fa: "خلاصه جلسه", ar: "ملخص الاجتماع" },
  "1 participant": { fa: "۱ شرکت‌کننده", ar: "مشارك واحد" },
  "{count} participants": { fa: "{count} شرکت‌کننده", ar: "{count} مشاركين" },
  "This meeting is still being processed. The summary will be available soon.":
    {
      fa: "این جلسه هنوز در حال پردازش است. خلاصه به‌زودی آماده می‌شود.",
      ar: "لا يزال هذا الاجتماع قيد المعالجة. سيتوفر الملخص قريبًا.",
    },
  "No summary available for this meeting.": {
    fa: "برای این جلسه خلاصه‌ای وجود ندارد.",
    ar: "لا يوجد ملخص لهذا الاجتماع.",
  },
  "View full meeting": { fa: "مشاهده کامل جلسه", ar: "عرض الاجتماع كاملًا" },

  // Notion
  "In database “{name}”": {
    fa: "در پایگاه داده «{name}»",
    ar: "في قاعدة البيانات «{name}»",
  },
  "In page “{name}”": { fa: "در صفحه «{name}»", ar: "في الصفحة «{name}»" },
  "In a Notion database": {
    fa: "در یک پایگاه داده Notion",
    ar: "في قاعدة بيانات Notion",
  },
  "In a Notion page": { fa: "در یک صفحه Notion", ar: "في صفحة Notion" },
  "Page: {title}": { fa: "صفحه: {title}", ar: "الصفحة: {title}" },
  "Failed to write to Notion": {
    fa: "نوشتن در Notion انجام نشد",
    ar: "فشلت الكتابة في Notion",
  },
  "Failed to cancel Notion action": {
    fa: "لغو عملیات Notion انجام نشد",
    ar: "فشل إلغاء إجراء Notion",
  },
  "Append to page": { fa: "افزودن به صفحه", ar: "إلحاق بالصفحة" },
  "Update properties": { fa: "به‌روزرسانی ویژگی‌ها", ar: "تحديث الخصائص" },
  "Add row": { fa: "افزودن ردیف", ar: "إضافة صف" },
  "Create page": { fa: "ایجاد صفحه", ar: "إنشاء صفحة" },
  "Writing to Notion…": {
    fa: "در حال نوشتن در Notion…",
    ar: "جارٍ الكتابة في Notion…",
  },
  "Notion page updated": {
    fa: "صفحه Notion به‌روزرسانی شد",
    ar: "تم تحديث صفحة Notion",
  },
  "Created in Notion": { fa: "در Notion ایجاد شد", ar: "تم الإنشاء في Notion" },
  "Content appended in Notion": {
    fa: "محتوا به Notion اضافه شد",
    ar: "تمت إضافة المحتوى في Notion",
  },
  "Properties updated in Notion": {
    fa: "ویژگی‌ها در Notion به‌روزرسانی شد",
    ar: "تم تحديث الخصائص في Notion",
  },
  "Open in Notion": { fa: "باز کردن در Notion", ar: "فتح في Notion" },
  "Notion action cancelled.": {
    fa: "عملیات Notion لغو شد.",
    ar: "تم إلغاء إجراء Notion.",
  },
  "Untitled page": { fa: "صفحه بدون عنوان", ar: "صفحة بلا عنوان" },
  Append: { fa: "افزودن", ar: "إلحاق" },
  Update: { fa: "به‌روزرسانی", ar: "تحديث" },
  "This page will be archived": {
    fa: "این صفحه بایگانی می‌شود",
    ar: "ستتم أرشفة هذه الصفحة",
  },

  // Routines
  "Routine cancelled": { fa: "روال لغو شد", ar: "تم إلغاء الروتين" },
  "No changes were made.": {
    fa: "هیچ تغییری اعمال نشد.",
    ar: "لم يتم إجراء أي تغييرات.",
  },
  "Failed to start routine": {
    fa: "شروع روال انجام نشد",
    ar: "فشل بدء الروتين",
  },
  "Starting routine…": { fa: "در حال شروع روال…", ar: "جارٍ بدء الروتين…" },
  "Pick a time": { fa: "یک زمان انتخاب کنید", ar: "اختر وقتًا" },
  Recurring: { fa: "تکرارشونده", ar: "متكرر" },
  "One-shot": { fa: "یک‌باره", ar: "لمرة واحدة" },
  "Untitled routine": { fa: "روال بدون عنوان", ar: "روتين بلا عنوان" },
  "Start routine": { fa: "شروع روال", ar: "بدء الروتين" },
  Name: { fa: "نام", ar: "الاسم" },
  "Routine name": { fa: "نام روال", ar: "اسم الروتين" },
  When: { fa: "زمان", ar: "متى" },
  Cadence: { fa: "تکرار", ar: "التكرار" },
  Trust: { fa: "سطح اعتماد", ar: "مستوى الثقة" },
  Prompt: { fa: "دستور", ar: "التعليمات" },
  "Delivery: {delivery}": {
    fa: "ارسال: {delivery}",
    ar: "التسليم: {delivery}",
  },
  Routines: { fa: "روال‌ها", ar: "الروتينات" },
  Routine: { fa: "روال", ar: "روتين" },
  "Routine started": { fa: "روال شروع شد", ar: "بدأ الروتين" },
  "View routine": { fa: "مشاهده روال", ar: "عرض الروتين" },

  // Approvals
  "Approval not configured": {
    fa: "تأیید پیکربندی نشده است",
    ar: "لم يتم إعداد الموافقة",
  },
  "Modify not configured": {
    fa: "ویرایش پیکربندی نشده است",
    ar: "لم يتم إعداد التعديل",
  },
  "Hide details": { fa: "پنهان کردن جزئیات", ar: "إخفاء التفاصيل" },
  "Edit details": { fa: "ویرایش جزئیات", ar: "تعديل التفاصيل" },
  Approve: { fa: "تأیید", ar: "موافقة" },
  // Mac actions held for the user's OK
  "On your Mac": { fa: "روی مک شما", ar: "على جهاز Mac" },
  "Done on your Mac.": { fa: "روی مک شما انجام شد.", ar: "تم على جهاز Mac." },
  "Nothing was done on your Mac.": {
    fa: "روی مک شما کاری انجام نشد.",
    ar: "لم يتم أي شيء على جهاز Mac.",
  },
  "Your review": { fa: "بازبینی شما", ar: "مراجعتك" },

  // Suggested tasks
  "1 action item": { fa: "۱ اقدام", ar: "إجراء واحد" },
  "{count} action items": { fa: "{count} اقدام", ar: "{count} إجراءات" },
  "Suggested tasks": { fa: "کارهای پیشنهادی", ar: "المهام المقترحة" },
  "{count} to review": {
    fa: "{count} مورد برای بازبینی",
    ar: "{count} للمراجعة",
  },
  "No action items found.": {
    fa: "اقدامی پیدا نشد.",
    ar: "لم يتم العثور على إجراءات.",
  },

  // Linear errors
  "Reconnect Linear to continue": {
    fa: "برای ادامه، Linear را دوباره وصل کنید",
    ar: "أعد ربط Linear للمتابعة",
  },
  "Set a default Linear team": {
    fa: "یک تیم پیش‌فرض Linear تعیین کنید",
    ar: "حدّد فريق Linear الافتراضي",
  },
  "Task not found": { fa: "کار پیدا نشد", ar: "لم يتم العثور على المهمة" },
  "Cannot assign task": {
    fa: "واگذاری کار ممکن نیست",
    ar: "تعذّر إسناد المهمة",
  },
  "Review the task details": {
    fa: "جزئیات کار را بازبینی کنید",
    ar: "راجع تفاصيل المهمة",
  },
  "Some tasks need attention": {
    fa: "چند کار نیاز به بررسی دارند",
    ar: "بعض المهام تحتاج إلى مراجعة",
  },
  "Action expired": { fa: "مهلت این عملیات تمام شد", ar: "انتهت صلاحية الإجراء" },
  "Linear workspace not connected.": {
    fa: "فضای کاری Linear وصل نیست.",
    ar: "مساحة عمل Linear غير مرتبطة.",
  },
  "Choose a default Linear team in Settings > Connectors before retrying.": {
    fa: "پیش از تلاش دوباره، در تنظیمات > اتصال‌ها یک تیم پیش‌فرض Linear انتخاب کنید.",
    ar: "اختر فريق Linear الافتراضي من الإعدادات > الموصلات قبل إعادة المحاولة.",
  },
  "Could not find task “{task}” in Linear.": {
    fa: "کار «{task}» در Linear پیدا نشد.",
    ar: "تعذّر العثور على المهمة «{task}» في Linear.",
  },
  "Could not find the task in Linear.": {
    fa: "کار در Linear پیدا نشد.",
    ar: "تعذّر العثور على المهمة في Linear.",
  },
  "User {email} is not a member of your Linear workspace.": {
    fa: "کاربر {email} عضو فضای کاری Linear شما نیست.",
    ar: "المستخدم {email} ليس عضوًا في مساحة عمل Linear الخاصة بك.",
  },
  "The specified user is not in your Linear workspace.": {
    fa: "کاربر مشخص‌شده در فضای کاری Linear شما نیست.",
    ar: "المستخدم المحدد غير موجود في مساحة عمل Linear الخاصة بك.",
  },
  "One or more fields need to be corrected before the action can run.": {
    fa: "پیش از اجرای این عملیات، یک یا چند فیلد باید اصلاح شوند.",
    ar: "يجب تصحيح حقل واحد أو أكثر قبل تنفيذ الإجراء.",
  },
  "Some items succeeded and some failed. Review the failed rows and retry only those.":
    {
      fa: "بعضی موارد انجام شدند و بعضی نه. ردیف‌های ناموفق را بررسی کنید و فقط همان‌ها را دوباره امتحان کنید.",
      ar: "نجحت بعض العناصر وفشل بعضها. راجع الصفوف الفاشلة وأعد المحاولة لها فقط.",
    },
  "This action has expired. Please try again.": {
    fa: "مهلت این عملیات تمام شده است. دوباره امتحان کنید.",
    ar: "انتهت صلاحية هذا الإجراء. يُرجى المحاولة مرة أخرى.",
  },
  "An error occurred. Please try again.": {
    fa: "خطایی رخ داد. دوباره امتحان کنید.",
    ar: "حدث خطأ. يُرجى المحاولة مرة أخرى.",
  },
  "Connect Linear": { fa: "اتصال Linear", ar: "ربط Linear" },

  // Calendar
  "Update event": { fa: "به‌روزرسانی رویداد", ar: "تحديث الحدث" },
  "Create event": { fa: "ایجاد رویداد", ar: "إنشاء حدث" },
  "Calendar event": { fa: "رویداد تقویم", ar: "حدث التقويم" },
  "Event updated": { fa: "رویداد به‌روزرسانی شد", ar: "تم تحديث الحدث" },
  "Event created": { fa: "رویداد ایجاد شد", ar: "تم إنشاء الحدث" },
  "View in Google Calendar": {
    fa: "مشاهده در Google Calendar",
    ar: "عرض في Google Calendar",
  },
  "View in Outlook Calendar": {
    fa: "مشاهده در Outlook Calendar",
    ar: "عرض في Outlook Calendar",
  },
  "Failed to update event": {
    fa: "به‌روزرسانی رویداد انجام نشد",
    ar: "فشل تحديث الحدث",
  },
  "Failed to create event": {
    fa: "ایجاد رویداد انجام نشد",
    ar: "فشل إنشاء الحدث",
  },
  "Failed to cancel calendar action": {
    fa: "لغو عملیات تقویم انجام نشد",
    ar: "فشل إلغاء إجراء التقويم",
  },
  "Updating calendar event…": {
    fa: "در حال به‌روزرسانی رویداد تقویم…",
    ar: "جارٍ تحديث حدث التقويم…",
  },
  "Creating calendar event…": {
    fa: "در حال ایجاد رویداد تقویم…",
    ar: "جارٍ إنشاء حدث التقويم…",
  },
  "Untitled event": { fa: "رویداد بدون عنوان", ar: "حدث بلا عنوان" },
  "Choose a start and end time": {
    fa: "زمان شروع و پایان را انتخاب کنید",
    ar: "اختر وقت البدء والانتهاء",
  },
  "Event title": { fa: "عنوان رویداد", ar: "عنوان الحدث" },
  Start: { fa: "شروع", ar: "البدء" },
  End: { fa: "پایان", ar: "الانتهاء" },
  "Attendees (comma-separated emails)": {
    fa: "شرکت‌کنندگان (ایمیل‌ها با ویرگول جدا شوند)",
    ar: "الحضور (عناوين بريد مفصولة بفواصل)",
  },
  Location: { fa: "مکان", ar: "الموقع" },
  "Meeting room or address": {
    fa: "اتاق جلسه یا نشانی",
    ar: "قاعة الاجتماع أو العنوان",
  },
  "Add details…": { fa: "افزودن جزئیات…", ar: "إضافة تفاصيل…" },
  "+{count} more": { fa: "+{count} مورد دیگر", ar: "+{count} أخرى" },
  "Event creation cancelled": {
    fa: "ایجاد رویداد لغو شد",
    ar: "تم إلغاء إنشاء الحدث",
  },

  // Email
  "Email cancelled": { fa: "ایمیل لغو شد", ar: "تم إلغاء البريد" },
  "No email was sent.": {
    fa: "هیچ ایمیلی ارسال نشد.",
    ar: "لم يتم إرسال أي بريد.",
  },
  "Failed to send email": {
    fa: "ارسال ایمیل انجام نشد",
    ar: "فشل إرسال البريد",
  },
  "Failed to cancel email action": {
    fa: "لغو عملیات ایمیل انجام نشد",
    ar: "فشل إلغاء إجراء البريد",
  },
  "Sending email…": { fa: "در حال ارسال ایمیل…", ar: "جارٍ إرسال البريد…" },
  "No subject": { fa: "بدون موضوع", ar: "بلا موضوع" },
  "To {recipients} +{count}": {
    fa: "به {recipients} و {count} نفر دیگر",
    ar: "إلى {recipients} و{count} آخرين",
  },
  "To {recipients}": { fa: "به {recipients}", ar: "إلى {recipients}" },
  "Add at least one recipient": {
    fa: "دست‌کم یک گیرنده اضافه کنید",
    ar: "أضف مستلمًا واحدًا على الأقل",
  },
  "Send email": { fa: "ارسال ایمیل", ar: "إرسال البريد" },
  To: { fa: "به", ar: "إلى" },
  Subject: { fa: "موضوع", ar: "الموضوع" },
  "Email subject": { fa: "موضوع ایمیل", ar: "موضوع البريد" },
  Body: { fa: "متن", ar: "النص" },
  "Email body…": { fa: "متن ایمیل…", ar: "نص البريد…" },
  Email: { fa: "ایمیل", ar: "البريد الإلكتروني" },
  recipients: { fa: "گیرنده", ar: "مستلمين" },
  "Email sent": { fa: "ایمیل ارسال شد", ar: "تم إرسال البريد" },
  "To: {recipients}": { fa: "به: {recipients}", ar: "إلى: {recipients}" },

  // Disambiguation
  "Failed to apply selection. Please retry.": {
    fa: "اعمال انتخاب انجام نشد. دوباره امتحان کنید.",
    ar: "فشل تطبيق الاختيار. يُرجى إعادة المحاولة.",
  },
  "Choose one": { fa: "یکی را انتخاب کنید", ar: "اختر واحدًا" },
  "Needs a choice": { fa: "نیاز به انتخاب", ar: "بحاجة إلى اختيار" },
  "{error} Choose an option to try again.": {
    fa: "{error} برای تلاش دوباره یک گزینه انتخاب کنید.",
    ar: "{error} اختر خيارًا للمحاولة مرة أخرى.",
  },
  "Applying your selection…": {
    fa: "در حال اعمال انتخاب شما…",
    ar: "جارٍ تطبيق اختيارك…",
  },

  // Suggestion editor
  "Failed to update suggestion": {
    fa: "به‌روزرسانی پیشنهاد انجام نشد",
    ar: "فشل تحديث الاقتراح",
  },
  "AI rewrite": {
    fa: "بازنویسی با هوش مصنوعی",
    ar: "إعادة الصياغة بالذكاء الاصطناعي",
  },
  "Shorten the title, remove the due date, and assign it to me.": {
    fa: "عنوان را کوتاه کن، سررسید را حذف کن و آن را به من واگذار کن.",
    ar: "اختصر العنوان، واحذف تاريخ الاستحقاق، وأسندها إليّ.",
  },
  "This updates the suggestion draft first. It does not approve the task.": {
    fa: "این فقط پیش‌نویس پیشنهاد را به‌روز می‌کند و کار را تأیید نمی‌کند.",
    ar: "يحدّث هذا مسودة الاقتراح أولًا، ولا يوافق على المهمة.",
  },
  "Update suggestion": { fa: "به‌روزرسانی پیشنهاد", ar: "تحديث الاقتراح" },
  "Manual edits": { fa: "ویرایش دستی", ar: "تعديلات يدوية" },
  Title: { fa: "عنوان", ar: "العنوان" },
  Description: { fa: "توضیحات", ar: "الوصف" },
  "Due date": { fa: "سررسید", ar: "تاريخ الاستحقاق" },
  Assignee: { fa: "مسئول", ar: "المسؤول" },
  "Manual edits stay local to this chat review until you approve the task.": {
    fa: "ویرایش‌های دستی تا وقتی کار را تأیید نکنید فقط در همین بازبینی گفتگو می‌مانند.",
    ar: "تبقى التعديلات اليدوية ضمن مراجعة هذه المحادثة حتى توافق على المهمة.",
  },
  Reset: { fa: "بازنشانی", ar: "إعادة تعيين" },
  "Save draft": { fa: "ذخیره پیش‌نویس", ar: "حفظ المسودة" },

  // Implementations
  Implement: { fa: "پیاده‌سازی", ar: "تنفيذ" },
  "Coding agent": { fa: "عامل کدنویسی", ar: "وكيل البرمجة" },
  "Couldn’t prepare": { fa: "آماده‌سازی انجام نشد", ar: "تعذّر التحضير" },
  "Couldn’t prepare implementation.": {
    fa: "آماده‌سازی پیاده‌سازی انجام نشد.",
    ar: "تعذّر تحضير التنفيذ.",
  },
  "No access": { fa: "بدون دسترسی", ar: "لا توجد صلاحية" },
  "Implement isn’t enabled for your role.": {
    fa: "پیاده‌سازی برای نقش شما فعال نیست.",
    ar: "ميزة التنفيذ غير مفعّلة لدورك.",
  },

  // Connect prompts
  "Your workspace admin needs to connect or enable this integration.": {
    fa: "مدیر فضای کاری شما باید این یکپارچه‌سازی را وصل یا فعال کند.",
    ar: "يجب على مسؤول مساحة العمل ربط هذا التكامل أو تفعيله.",
  },
  "Your current plan does not include this integration.": {
    fa: "طرح فعلی شما این یکپارچه‌سازی را شامل نمی‌شود.",
    ar: "خطتك الحالية لا تتضمن هذا التكامل.",
  },
  "Choose a PostHog project to continue.": {
    fa: "برای ادامه یک پروژه PostHog انتخاب کنید.",
    ar: "اختر مشروع PostHog للمتابعة.",
  },
  "Connect a calendar": { fa: "اتصال تقویم", ar: "ربط تقويم" },
  "Connect a task tracker": {
    fa: "اتصال ابزار مدیریت کار",
    ar: "ربط أداة تتبع المهام",
  },
  "Connect an app": { fa: "اتصال یک برنامه", ar: "ربط تطبيق" },
  "Skip connecting a calendar": {
    fa: "فعلاً تقویم وصل نکن",
    ar: "تخطي ربط التقويم",
  },
  "Skip connecting an app": {
    fa: "فعلاً برنامه‌ای وصل نکن",
    ar: "تخطي ربط التطبيق",
  },
  "Selecting…": { fa: "در حال انتخاب…", ar: "جارٍ الاختيار…" },
  "Connecting…": { fa: "در حال اتصال…", ar: "جارٍ الربط…" },
  Reconnect: { fa: "اتصال دوباره", ar: "إعادة الربط" },
  Connect: { fa: "اتصال", ar: "ربط" },
  "Connect {name}": { fa: "اتصال {name}", ar: "ربط {name}" },
  "Reconnect {name}": { fa: "اتصال دوباره {name}", ar: "إعادة ربط {name}" },
  "No PostHog projects were found. Reconnect PostHog or pick a project in Settings.":
    {
      fa: "پروژه‌ای در PostHog پیدا نشد. PostHog را دوباره وصل کنید یا در تنظیمات یک پروژه انتخاب کنید.",
      ar: "لم يتم العثور على مشاريع PostHog. أعد ربط PostHog أو اختر مشروعًا من الإعدادات.",
    },
  "Failed to load PostHog projects": {
    fa: "بارگذاری پروژه‌های PostHog انجام نشد",
    ar: "فشل تحميل مشاريع PostHog",
  },
  "Select a PostHog project to continue.": {
    fa: "برای ادامه یک پروژه PostHog انتخاب کنید.",
    ar: "اختر مشروع PostHog للمتابعة.",
  },
  "Could not continue": { fa: "ادامه ممکن نبود", ar: "تعذّرت المتابعة" },
  "Skip connecting {name}": {
    fa: "فعلاً {name} را وصل نکن",
    ar: "تخطي ربط {name}",
  },
  Skip: { fa: "رد شدن", ar: "تخطي" },
  "Upgrade required": { fa: "نیاز به ارتقا", ar: "الترقية مطلوبة" },
  "Ask an admin": { fa: "از مدیر بخواهید", ar: "اطلب من المسؤول" },
  "Finish setup": { fa: "تکمیل راه‌اندازی", ar: "إكمال الإعداد" },
  "Plan limit": { fa: "محدودیت طرح", ar: "حد الخطة" },
  "Admin only": { fa: "فقط مدیر", ar: "للمسؤول فقط" },
  "Not connected": { fa: "وصل نیست", ar: "غير مرتبط" },
  "Setup needed": { fa: "نیاز به راه‌اندازی", ar: "يلزم الإعداد" },
  Connected: { fa: "وصل است", ar: "مرتبط" },
  "PostHog project": { fa: "پروژه PostHog", ar: "مشروع PostHog" },

  // Task, Vercel, and renderer cards
  "Failed to create task": {
    fa: "ایجاد کار انجام نشد",
    ar: "فشل إنشاء المهمة",
  },
  Dismissed: { fa: "کنار گذاشته شد", ar: "تم التجاهل" },
  "Updating suggestion…": {
    fa: "در حال به‌روزرسانی پیشنهاد…",
    ar: "جارٍ تحديث الاقتراح…",
  },
  "Creating task…": { fa: "در حال ایجاد کار…", ar: "جارٍ إنشاء المهمة…" },
  "{field} edited": { fa: "{field} ویرایش شد", ar: "تم تعديل {field}" },
  "Updated from your prompt: “{prompt}”": {
    fa: "بر اساس درخواست شما به‌روز شد: «{prompt}»",
    ar: "حُدّث وفق طلبك: «{prompt}»",
  },
  "Updated from your prompt": {
    fa: "بر اساس درخواست شما به‌روز شد",
    ar: "حُدّث وفق طلبك",
  },
  "Open latest deployment": {
    fa: "باز کردن آخرین استقرار",
    ar: "فتح أحدث نشر",
  },
  Teams: { fa: "تیم‌ها", ar: "الفرق" },
  Projects: { fa: "پروژه‌ها", ar: "المشاريع" },
  "No results found.": {
    fa: "نتیجه‌ای پیدا نشد.",
    ar: "لم يتم العثور على نتائج.",
  },
  Deployment: { fa: "استقرار", ar: "النشر" },
  "No deployment details available.": {
    fa: "جزئیات استقرار در دسترس نیست.",
    ar: "لا تتوفر تفاصيل النشر.",
  },
  "Open deployment": { fa: "باز کردن استقرار", ar: "فتح النشر" },
  "Build logs": { fa: "گزارش‌های ساخت", ar: "سجلات البناء" },
  "{count} errors": { fa: "{count} خطا", ar: "{count} أخطاء" },
  Passed: { fa: "موفق", ar: "ناجح" },
  "{count} errors found during build": {
    fa: "{count} خطا هنگام ساخت پیدا شد",
    ar: "تم العثور على {count} أخطاء أثناء البناء",
  },
  "Build completed": { fa: "ساخت کامل شد", ar: "اكتمل البناء" },
  "Likely fix:": { fa: "راه‌حل احتمالی:", ar: "الإصلاح المرجّح:" },
  "{count} more lines": { fa: "{count} خط دیگر", ar: "{count} أسطر أخرى" },
  "Runtime incidents": { fa: "رخدادهای زمان اجرا", ar: "حوادث وقت التشغيل" },
  "Last 24h": { fa: "۲۴ ساعت گذشته", ar: "آخر 24 ساعة" },
  "{count} active": { fa: "{count} فعال", ar: "{count} نشطة" },
  "1 active incident": { fa: "۱ رخداد فعال", ar: "حادث نشط واحد" },
  "{count} active incidents": {
    fa: "{count} رخداد فعال",
    ar: "{count} حوادث نشطة",
  },
  "No active incidents": { fa: "رخداد فعالی نیست", ar: "لا توجد حوادث نشطة" },
  "1 occurrence": { fa: "۱ بار", ar: "مرة واحدة" },
  "{count} occurrences": { fa: "{count} بار", ar: "{count} مرات" },
  "No incident patterns detected.": {
    fa: "الگوی رخدادی شناسایی نشد.",
    ar: "لم يتم اكتشاف أنماط حوادث.",
  },
  "Usage and cost": { fa: "مصرف و هزینه", ar: "الاستخدام والتكلفة" },
  "Current estimated cost": {
    fa: "هزینه تخمینی فعلی",
    ar: "التكلفة التقديرية الحالية",
  },
  "Creating task in {provider}...": {
    fa: "در حال ایجاد کار در {provider}...",
    ar: "جارٍ إنشاء المهمة في {provider}...",
  },
  "Updating task in {provider}...": {
    fa: "در حال به‌روزرسانی کار در {provider}...",
    ar: "جارٍ تحديث المهمة في {provider}...",
  },
  "Assigning task in {provider}...": {
    fa: "در حال واگذاری کار در {provider}...",
    ar: "جارٍ إسناد المهمة في {provider}...",
  },
  "Creating task...": { fa: "در حال ایجاد کار...", ar: "جارٍ إنشاء المهمة..." },
  "Updating task...": {
    fa: "در حال به‌روزرسانی کار...",
    ar: "جارٍ تحديث المهمة...",
  },
  "Assigning task...": {
    fa: "در حال واگذاری کار...",
    ar: "جارٍ إسناد المهمة...",
  },
  "Not set": { fa: "تعیین نشده", ar: "غير محدد" },
  "Task title is required.": {
    fa: "عنوان کار الزامی است.",
    ar: "عنوان المهمة مطلوب.",
  },
  "Failed to confirm task": {
    fa: "تأیید کار انجام نشد",
    ar: "فشل تأكيد المهمة",
  },
  "Failed to cancel task action": {
    fa: "لغو عملیات کار انجام نشد",
    ar: "فشل إلغاء إجراء المهمة",
  },
  "I can help with that, but Linear isn't connected yet. Connect it and I'll continue.":
    {
      fa: "می‌توانم کمک کنم، اما Linear هنوز وصل نیست. وصلش کنید تا ادامه دهم.",
      ar: "يمكنني المساعدة في ذلك، لكن Linear غير مرتبط بعد. اربطه وسأتابع.",
    },
  "Assign to · {name}": { fa: "واگذاری به · {name}", ar: "إسناد إلى · {name}" },
  "Assignee · {name}": { fa: "مسئول · {name}", ar: "المسؤول · {name}" },
  "Optional context for the task": {
    fa: "زمینه اختیاری برای کار",
    ar: "سياق اختياري للمهمة",
  },
  "Select priority": { fa: "انتخاب اولویت", ar: "اختر الأولوية" },
  "Select status": { fa: "انتخاب وضعیت", ar: "اختر الحالة" },
  "Current vs proposed": {
    fa: "فعلی در برابر پیشنهادی",
    ar: "الحالي مقابل المقترح",
  },
  "This question expired. Ask again if you still need to continue.": {
    fa: "مهلت این پرسش تمام شد. اگر هنوز لازم است، دوباره بپرسید.",
    ar: "انتهت صلاحية هذا السؤال. اسأل مجددًا إن كنت لا تزال بحاجة إلى المتابعة.",
  },
  "Action could not be completed": {
    fa: "عملیات انجام نشد",
    ar: "تعذّر إكمال الإجراء",
  },
  "No meeting found.": {
    fa: "جلسه‌ای پیدا نشد.",
    ar: "لم يتم العثور على اجتماع.",
  },
  "Completed automatically based on your trust setting.": {
    fa: "بر اساس تنظیم اعتماد شما خودکار انجام شد.",
    ar: "اكتمل تلقائيًا وفق إعداد الثقة لديك.",
  },
  "Update 1 issue": { fa: "به‌روزرسانی ۱ ایشو", ar: "تحديث مشكلة واحدة" },
  "Update {count} issues": {
    fa: "به‌روزرسانی {count} ایشو",
    ar: "تحديث {count} مشكلات",
  },
  "Update 1 task": { fa: "به‌روزرسانی ۱ کار", ar: "تحديث مهمة واحدة" },
  "Update {count} tasks": {
    fa: "به‌روزرسانی {count} کار",
    ar: "تحديث {count} مهام",
  },
  "Task reference is missing": {
    fa: "ارجاع کار وجود ندارد",
    ar: "مرجع المهمة مفقود",
  },
  "Resolve the highlighted rows before continuing.": {
    fa: "پیش از ادامه، ردیف‌های مشخص‌شده را اصلاح کنید.",
    ar: "عالج الصفوف المميزة قبل المتابعة.",
  },
  "Failed to confirm tasks": {
    fa: "تأیید کارها انجام نشد",
    ar: "فشل تأكيد المهام",
  },
  "{completed} completed, {failed} still need attention": {
    fa: "{completed} انجام شد، {failed} هنوز نیاز به بررسی دارد",
    ar: "اكتمل {completed}، و{failed} لا تزال تحتاج إلى مراجعة",
  },
  "1 task completed": { fa: "۱ کار انجام شد", ar: "اكتملت مهمة واحدة" },
  "{count} tasks completed": {
    fa: "{count} کار انجام شد",
    ar: "اكتملت {count} مهام",
  },
  "1 task ready to review": {
    fa: "۱ کار آماده بازبینی",
    ar: "مهمة واحدة جاهزة للمراجعة",
  },
  "{count} tasks ready to review": {
    fa: "{count} کار آماده بازبینی",
    ar: "{count} مهام جاهزة للمراجعة",
  },
  "{count} need fixes": {
    fa: "{count} نیاز به اصلاح",
    ar: "{count} تحتاج إلى إصلاح",
  },
  "{count} unassigned": { fa: "{count} بدون مسئول", ar: "{count} غير مُسندة" },
  "{count} without due date": {
    fa: "{count} بدون سررسید",
    ar: "{count} بلا تاريخ استحقاق",
  },
  "{count} warnings": { fa: "{count} هشدار", ar: "{count} تحذيرات" },
  "Apply to every row": {
    fa: "اعمال روی همه ردیف‌ها",
    ar: "تطبيق على كل الصفوف",
  },
  "Assignee for unassigned rows": {
    fa: "مسئول برای ردیف‌های بی‌مسئول",
    ar: "المسؤول للصفوف غير المُسندة",
  },
  "Select assignee": { fa: "انتخاب مسئول", ar: "اختر المسؤول" },
  Apply: { fa: "اعمال", ar: "تطبيق" },
  "Priority for all rows": {
    fa: "اولویت برای همه ردیف‌ها",
    ar: "الأولوية لكل الصفوف",
  },
  "Due date for all rows": {
    fa: "سررسید برای همه ردیف‌ها",
    ar: "تاريخ الاستحقاق لكل الصفوف",
  },
  Set: { fa: "تنظیم", ar: "تعيين" },
  "This row failed to execute.": {
    fa: "اجرای این ردیف انجام نشد.",
    ar: "فشل تنفيذ هذا الصف.",
  },
  "Optional context": { fa: "زمینه اختیاری", ar: "سياق اختياري" },
  "to create all": { fa: "برای ایجاد همه", ar: "لإنشاء الكل" },
  "1 row still needs fixes": {
    fa: "۱ ردیف هنوز نیاز به اصلاح دارد",
    ar: "صف واحد لا يزال يحتاج إلى إصلاح",
  },
  "{count} rows still need fixes": {
    fa: "{count} ردیف هنوز نیاز به اصلاح دارند",
    ar: "{count} صفوف لا تزال تحتاج إلى إصلاح",
  },
  "{current} of {total} done…": {
    fa: "{current} از {total} انجام شد…",
    ar: "اكتمل {current} من {total}…",
  },
  "Applying task changes…": {
    fa: "در حال اعمال تغییرات کار…",
    ar: "جارٍ تطبيق تغييرات المهام…",
  },
  "Retry only the failed rows. Their reviewed details are kept.": {
    fa: "فقط ردیف‌های ناموفق را دوباره امتحان کنید. جزئیات بازبینی‌شده‌شان حفظ می‌شود.",
    ar: "أعد المحاولة للصفوف الفاشلة فقط. ستُحفظ تفاصيلها المراجَعة.",
  },
  "1 task done": { fa: "۱ کار انجام شد", ar: "اكتملت مهمة واحدة" },
  "{count} tasks done": {
    fa: "{count} کار انجام شد",
    ar: "اكتملت {count} مهام",
  },
  "Unknown error": { fa: "خطای ناشناخته", ar: "خطأ غير معروف" },
  "just now": { fa: "همین الان", ar: "الآن" },
  "{count}m ago": { fa: "{count} دقیقه پیش", ar: "قبل {count} د" },
  "{count}h ago": { fa: "{count} ساعت پیش", ar: "قبل {count} س" },
  "{count}d ago": { fa: "{count} روز پیش", ar: "قبل {count} ي" },
  // Connector actions (Linear writes through Flow's connector)
  "Connected app": { fa: "برنامهٔ متصل", ar: "التطبيق المتصل" },
  "Add comment": { fa: "افزودن نظر", ar: "إضافة تعليق" },
  "Create project": { fa: "ایجاد پروژه", ar: "إنشاء مشروع" },
  "Update project": { fa: "به‌روزرسانی پروژه", ar: "تحديث المشروع" },
  "Create label": { fa: "ایجاد برچسب", ar: "إنشاء تصنيف" },
  "Create document": { fa: "ایجاد سند", ar: "إنشاء مستند" },
  "Update document": { fa: "به‌روزرسانی سند", ar: "تحديث المستند" },
  "Run action": { fa: "اجرای اقدام", ar: "تنفيذ الإجراء" },
  Comment: { fa: "نظر", ar: "تعليق" },
  "Parent issue": { fa: "مسئلهٔ والد", ar: "المشكلة الأم" },
  Issue: { fa: "مسئله", ar: "المشكلة" },
  "Couldn't finish this in {provider}.": {
    fa: "انجام این کار در {provider} تمام نشد.",
    ar: "تعذّر إكمال هذا في {provider}.",
  },
  "Couldn't cancel. Try again.": {
    fa: "لغو نشد. دوباره امتحان کنید.",
    ar: "تعذّر الإلغاء. حاول مرة أخرى.",
  },
  "Working in {provider}…": {
    fa: "در حال انجام در {provider}…",
    ar: "جارٍ العمل في {provider}…",
  },
  "Done in {provider}.": {
    fa: "در {provider} انجام شد.",
    ar: "تم في {provider}.",
  },
  "Open in {provider}": { fa: "باز کردن در {provider}", ar: "فتح في {provider}" },
  "Nothing was changed in {provider}.": {
    fa: "چیزی در {provider} تغییر نکرد.",
    ar: "لم يتغير شيء في {provider}.",
  },
  "Also marks the meeting action item “{title}” as filed.": {
    fa: "مورد اقدام جلسه «{title}» هم ثبت‌شده علامت می‌خورد.",
    ar: "يضع أيضًا علامة على بند الإجراء «{title}» من الاجتماع كمُسجَّل.",
  },

  // Created files (createArtifact)
  Word: { fa: "ورد", ar: "وورد" },
  "Untitled file": { fa: "فایل بدون عنوان", ar: "ملف بلا عنوان" },
  "Writing…": { fa: "در حال نوشتن…", ar: "جارٍ الكتابة…" },
  "Generating image…": { fa: "در حال ساخت تصویر…", ar: "جارٍ إنشاء الصورة…" },
  "Loading preview…": {
    fa: "در حال بارگذاری پیش‌نمایش…",
    ar: "جارٍ تحميل المعاينة…",
  },
  "Preview of {title}": { fa: "پیش‌نمایش {title}", ar: "معاينة {title}" },
  "This file couldn't be created.": {
    fa: "این فایل ساخته نشد.",
    ar: "تعذّر إنشاء هذا الملف.",
  },
  "Ask me to try again, or change the request.": {
    fa: "از من بخواهید دوباره امتحان کنم، یا درخواست را تغییر دهید.",
    ar: "اطلب مني المحاولة مرة أخرى، أو غيّر الطلب.",
  },
  Expand: { fa: "بزرگ‌نمایی", ar: "توسيع" },
  "Save…": { fa: "ذخیره…", ar: "حفظ…" },
  "Add to Documents": { fa: "افزودن به اسناد", ar: "إضافة إلى المستندات" },
  "Added to Documents": {
    fa: "به اسناد اضافه شد",
    ar: "تمت الإضافة إلى المستندات",
  },
  Versions: { fa: "نسخه‌ها", ar: "الإصدارات" },
  "Version {number}": { fa: "نسخه {number}", ar: "الإصدار {number}" },
  "v{number}": { fa: "نسخه {number}", ar: "إصدار {number}" },
});
