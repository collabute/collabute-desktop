import { defineTranslations } from "@shared/i18n/translate";

export default defineTranslations({
  // Meeting detail: header, tabs, states
  Someone: { fa: "یک نفر", ar: "شخص ما" },
  "Participant {number}": { fa: "شرکت‌کننده {number}", ar: "المشارك {number}" },
  User: { fa: "کاربر", ar: "المستخدم" },
  Untitled: { fa: "بدون عنوان", ar: "بلا عنوان" },
  "Untitled meeting": { fa: "جلسه‌ی بدون عنوان", ar: "اجتماع بلا عنوان" },
  "Meeting not found": { fa: "جلسه پیدا نشد", ar: "لم يتم العثور على الاجتماع" },
  "{minutes}m": { fa: "{minutes} دقیقه", ar: "{minutes} دقيقة" },
  "{hours}h {minutes}m": {
    fa: "{hours} ساعت و {minutes} دقیقه",
    ar: "{hours} ساعة و{minutes} دقيقة",
  },
  "{hours}h": { fa: "{hours} ساعت", ar: "{hours} ساعة" },
  "Transcript is loading": {
    fa: "در حال بارگذاری رونوشت",
    ar: "جارٍ تحميل النص المكتوب",
  },
  "Transcript not available yet.": {
    fa: "رونوشت هنوز آماده نیست.",
    ar: "النص المكتوب غير متاح بعد.",
  },
  "Recap draft is ready. Share it now to Slack.": {
    fa: "پیش‌نویس خلاصه آماده است. همین حالا آن را در Slack به اشتراک بگذارید.",
    ar: "مسودة الملخص جاهزة. شاركها الآن على Slack.",
  },
  "Share recap now": { fa: "اشتراک‌گذاری خلاصه", ar: "شارك الملخص الآن" },
  "Single-device room mode — speaker labels are not assigned.": {
    fa: "حالت اتاق با یک دستگاه — برچسب گوینده‌ها تعیین نمی‌شود.",
    ar: "وضع الغرفة بجهاز واحد — لا يتم تعيين أسماء المتحدثين.",
  },
  "Meeting Room": { fa: "اتاق جلسه", ar: "غرفة الاجتماع" },
  "Shared by {name}": {
    fa: "به اشتراک گذاشته‌شده توسط {name}",
    ar: "شاركه {name}",
  },
  "No participant emails available for Slack matching.": {
    fa: "ایمیلی از شرکت‌کنندگان برای پیدا کردن آن‌ها در Slack وجود ندارد.",
    ar: "لا تتوفر رسائل بريد إلكتروني للمشاركين لمطابقتها مع Slack.",
  },
  "No participants found": {
    fa: "شرکت‌کننده‌ای پیدا نشد",
    ar: "لم يتم العثور على مشاركين",
  },
  "Folder: {name}": { fa: "پوشه: {name}", ar: "المجلد: {name}" },
  "Add to folder": { fa: "افزودن به پوشه", ar: "إضافة إلى مجلد" },
  "Delete meeting": { fa: "حذف جلسه", ar: "حذف الاجتماع" },
  Overview: { fa: "مرور کلی", ar: "نظرة عامة" },
  Notes: { fa: "یادداشت‌ها", ar: "الملاحظات" },
  Ask: { fa: "بپرسید", ar: "اسأل" },
  Transcript: { fa: "رونوشت", ar: "النص المكتوب" },
  "Meeting sections": { fa: "بخش‌های جلسه", ar: "أقسام الاجتماع" },
  "The short version": { fa: "خلاصه‌ی کوتاه", ar: "باختصار" },
  "Generating meeting brief…": {
    fa: "در حال آماده‌سازی خلاصه‌ی جلسه…",
    ar: "جارٍ إنشاء ملخص الاجتماع…",
  },
  "Summary is taking longer than expected.": {
    fa: "آماده شدن خلاصه بیشتر از حد انتظار طول کشیده است.",
    ar: "يستغرق الملخص وقتًا أطول من المتوقع.",
  },
  "Regenerating summary…": {
    fa: "در حال ساخت دوباره‌ی خلاصه…",
    ar: "جارٍ إعادة إنشاء الملخص…",
  },
  "Summary generation failed.": {
    fa: "ساخت خلاصه ناموفق بود.",
    ar: "تعذّر إنشاء الملخص.",
  },
  "Regenerate Summary": { fa: "ساخت دوباره‌ی خلاصه", ar: "إعادة إنشاء الملخص" },
  "Brief will be generated shortly…": {
    fa: "خلاصه به‌زودی آماده می‌شود…",
    ar: "سيتم إنشاء الملخص قريبًا…",
  },
  "No brief available for this meeting.": {
    fa: "خلاصه‌ای برای این جلسه وجود ندارد.",
    ar: "لا يوجد ملخص لهذا الاجتماع.",
  },
  "Ask about": { fa: "درباره‌ی", ar: "اسأل عن" },
  "this meeting.": { fa: "این جلسه بپرسید.", ar: "هذا الاجتماع." },
  "Answers come from what was actually said.": {
    fa: "پاسخ‌ها از همان چیزی می‌آیند که واقعاً گفته شده است.",
    ar: "الإجابات مستمدة مما قيل فعلًا.",
  },
  "What were the main decisions?": {
    fa: "تصمیم‌های اصلی چه بودند؟",
    ar: "ما القرارات الرئيسية؟",
  },
  "Summarize the action items": {
    fa: "کارهای پیگیری را خلاصه کن",
    ar: "لخّص بنود العمل",
  },
  "Key takeaways": { fa: "نکته‌های کلیدی", ar: "أهم النقاط" },
  "Ask about this meeting…": {
    fa: "درباره‌ی این جلسه بپرسید…",
    ar: "اسأل عن هذا الاجتماع…",
  },
  "1 word": { fa: "۱ کلمه", ar: "كلمة واحدة" },
  "{count} words": { fa: "{count} کلمه", ar: "{count} كلمة" },
  "1 speaker": { fa: "۱ گوینده", ar: "متحدث واحد" },
  "{count} speakers": { fa: "{count} گوینده", ar: "{count} متحدثين" },
  "1 person": { fa: "۱ نفر", ar: "شخص واحد" },
  "{count} people": { fa: "{count} نفر", ar: "{count} أشخاص" },
  Join: { fa: "پیوستن", ar: "انضمام" },
  Productive: { fa: "پربازده", ar: "مثمر" },
  Moderate: { fa: "متوسط", ar: "متوسط" },
  "Needs attention": { fa: "نیازمند توجه", ar: "يحتاج إلى اهتمام" },
  "Fallback used": { fa: "از روش جایگزین استفاده شد", ar: "تم استخدام البديل" },

  // Meeting detail: Ask chat and sharing feedback
  "Failed to get response": {
    fa: "دریافت پاسخ ناموفق بود",
    ar: "تعذّر الحصول على رد",
  },
  "Unknown error": { fa: "خطای ناشناخته", ar: "خطأ غير معروف" },
  "Retrieval contract validation failed: {message}": {
    fa: "اعتبارسنجی درخواست جست‌وجو ناموفق بود: {message}",
    ar: "فشل التحقق من طلب الاسترجاع: {message}",
  },
  "Shared with 1 teammate.": {
    fa: "با ۱ هم‌تیمی به اشتراک گذاشته شد.",
    ar: "تمت المشاركة مع زميل واحد.",
  },
  "Shared with {count} teammates.": {
    fa: "با {count} هم‌تیمی به اشتراک گذاشته شد.",
    ar: "تمت المشاركة مع {count} من الزملاء.",
  },
  "Everyone selected already has access.": {
    fa: "همه‌ی افراد انتخاب‌شده از قبل دسترسی دارند.",
    ar: "جميع من اخترتهم لديهم وصول بالفعل.",
  },
  "Failed to share meeting.": {
    fa: "اشتراک‌گذاری جلسه ناموفق بود.",
    ar: "تعذّرت مشاركة الاجتماع.",
  },
  "Shared with 1 teammate in the current organization snapshot.": {
    fa: "با ۱ هم‌تیمی در فهرست فعلی سازمان به اشتراک گذاشته شد.",
    ar: "تمت المشاركة مع زميل واحد في لقطة المؤسسة الحالية.",
  },
  "Shared with {count} teammates in the current organization snapshot.": {
    fa: "با {count} هم‌تیمی در فهرست فعلی سازمان به اشتراک گذاشته شد.",
    ar: "تمت المشاركة مع {count} من الزملاء في لقطة المؤسسة الحالية.",
  },
  "Everyone in this organization snapshot already has access.": {
    fa: "همه‌ی افراد این فهرست سازمان از قبل دسترسی دارند.",
    ar: "جميع من في لقطة المؤسسة هذه لديهم وصول بالفعل.",
  },
  "Share revoked.": { fa: "اشتراک لغو شد.", ar: "تم إلغاء المشاركة." },
  "Failed to revoke share.": {
    fa: "لغو اشتراک ناموفق بود.",
    ar: "تعذّر إلغاء المشاركة.",
  },
  "Failed to share meeting to Slack": {
    fa: "اشتراک‌گذاری جلسه در Slack ناموفق بود",
    ar: "تعذّرت مشاركة الاجتماع على Slack",
  },
  "Failed to share meeting to Teams": {
    fa: "اشتراک‌گذاری جلسه در Teams ناموفق بود",
    ar: "تعذّرت مشاركة الاجتماع على Teams",
  },
  "Could not create share link. Please try again.": {
    fa: "ساخت لینک اشتراک ممکن نشد. لطفاً دوباره تلاش کنید.",
    ar: "تعذّر إنشاء رابط المشاركة. يُرجى المحاولة مرة أخرى.",
  },
  "Failed to copy share link. Please try again.": {
    fa: "کپی لینک اشتراک ناموفق بود. لطفاً دوباره تلاش کنید.",
    ar: "تعذّر نسخ رابط المشاركة. يُرجى المحاولة مرة أخرى.",
  },

  // Transcript view
  Speaker: { fa: "گوینده", ar: "المتحدث" },
  Speakers: { fa: "گوینده‌ها", ar: "المتحدثون" },
  "Showing 30 seconds of context around this action item": {
    fa: "نمایش ۳۰ ثانیه از گفت‌وگوی پیرامون این کار",
    ar: "عرض ٣٠ ثانية من السياق حول بند العمل هذا",
  },
  "Showing 30 seconds of context around this decision": {
    fa: "نمایش ۳۰ ثانیه از گفت‌وگوی پیرامون این تصمیم",
    ar: "عرض ٣٠ ثانية من السياق حول هذا القرار",
  },
  "Showing 30 seconds of context around this match": {
    fa: "نمایش ۳۰ ثانیه از گفت‌وگوی پیرامون این مورد",
    ar: "عرض ٣٠ ثانية من السياق حول هذه النتيجة",
  },
  "View full transcript": {
    fa: "دیدن رونوشت کامل",
    ar: "عرض النص المكتوب كاملًا",
  },
  "Dismiss suggestion": { fa: "رد کردن پیشنهاد", ar: "تجاهل الاقتراح" },
  Timeline: { fa: "خط زمانی", ar: "الخط الزمني" },
  "Couldn't complete the action": {
    fa: "انجام این کار ممکن نشد",
    ar: "تعذّر إكمال الإجراء",
  },
  "Getting ready…": { fa: "در حال آماده شدن…", ar: "جارٍ التجهيز…" },
  "Speak to begin the transcript": {
    fa: "برای شروع رونوشت صحبت کنید",
    ar: "تحدّث لبدء النص المكتوب",
  },

  // Share menus and cards
  "Failed to send to Slack": {
    fa: "ارسال به Slack ناموفق بود",
    ar: "تعذّر الإرسال إلى Slack",
  },
  "Failed to send to Teams": {
    fa: "ارسال به Teams ناموفق بود",
    ar: "تعذّر الإرسال إلى Teams",
  },
  "Failed to copy share link": {
    fa: "کپی لینک اشتراک ناموفق بود",
    ar: "تعذّر نسخ رابط المشاركة",
  },
  "Failed to copy public link": {
    fa: "کپی لینک عمومی ناموفق بود",
    ar: "تعذّر نسخ الرابط العام",
  },
  "Link copied": { fa: "لینک کپی شد", ar: "تم نسخ الرابط" },
  "Copy share link": { fa: "کپی لینک اشتراک", ar: "نسخ رابط المشاركة" },
  "Copy private share link": {
    fa: "کپی لینک اشتراک خصوصی",
    ar: "نسخ رابط المشاركة الخاص",
  },
  "Create a public share link": {
    fa: "ساخت لینک اشتراک عمومی",
    ar: "إنشاء رابط مشاركة عام",
  },
  Public: { fa: "عمومی", ar: "عام" },
  "Share via Gmail": { fa: "اشتراک‌گذاری با Gmail", ar: "المشاركة عبر Gmail" },
  "Share via Slack": { fa: "اشتراک‌گذاری در Slack", ar: "المشاركة عبر Slack" },
  "Share via Microsoft Teams": {
    fa: "اشتراک‌گذاری در Microsoft Teams",
    ar: "المشاركة عبر Microsoft Teams",
  },
  "Email address": { fa: "نشانی ایمیل", ar: "عنوان البريد الإلكتروني" },
  "Recipient email": { fa: "ایمیل گیرنده", ar: "بريد المستلم" },
  "Recipient email address": {
    fa: "نشانی ایمیل گیرنده",
    ar: "عنوان بريد المستلم الإلكتروني",
  },
  "Draft email": { fa: "نوشتن ایمیل", ar: "صياغة رسالة بريد" },
  "Share with": { fa: "اشتراک‌گذاری با", ar: "مشاركة مع" },
  "Match unavailable": { fa: "تطبیق در دسترس نیست", ar: "المطابقة غير متاحة" },
  "Not on Slack": { fa: "در Slack نیست", ar: "ليس على Slack" },
  "Not on Teams": { fa: "در Teams نیست", ar: "ليس على Teams" },
  Sent: { fa: "ارسال شد", ar: "تم الإرسال" },
  "Sending…": { fa: "در حال ارسال…", ar: "جارٍ الإرسال…" },
  "Send to Slack": { fa: "ارسال به Slack", ar: "إرسال إلى Slack" },
  "Send to Teams": { fa: "ارسال به Teams", ar: "إرسال إلى Teams" },
  "Share with organization members": {
    fa: "اشتراک‌گذاری با اعضای سازمان",
    ar: "المشاركة مع أعضاء المؤسسة",
  },
  "Share with team": { fa: "اشتراک‌گذاری با تیم", ar: "المشاركة مع الفريق" },
  "Share directly with teammates or expose it to the current organization snapshot.":
    {
      fa: "مستقیم با هم‌تیمی‌ها به اشتراک بگذارید یا آن را برای همه‌ی اعضای فعلی سازمان باز کنید.",
      ar: "شارك مباشرةً مع زملائك أو اجعله متاحًا للقطة المؤسسة الحالية.",
    },
  "Organization members": { fa: "اعضای سازمان", ar: "أعضاء المؤسسة" },
  "No additional organization members are available for sharing.": {
    fa: "عضو دیگری در سازمان برای اشتراک‌گذاری وجود ندارد.",
    ar: "لا يوجد أعضاء آخرون في المؤسسة متاحون للمشاركة.",
  },
  "Active shares": { fa: "اشتراک‌های فعال", ar: "المشاركات النشطة" },
  "Create a public meeting link?": {
    fa: "لینک عمومی برای جلسه ساخته شود؟",
    ar: "هل تريد إنشاء رابط عام للاجتماع؟",
  },
  "Anyone with this link can view the meeting overview without signing in. The link expires in seven days and must not be posted publicly.":
    {
      fa: "هر کسی که این لینک را داشته باشد، بدون ورود به حساب می‌تواند مرور کلی جلسه را ببیند. این لینک پس از هفت روز منقضی می‌شود و نباید به‌صورت عمومی منتشر شود.",
      ar: "يمكن لأي شخص لديه هذا الرابط عرض نظرة عامة على الاجتماع دون تسجيل الدخول. تنتهي صلاحية الرابط بعد سبعة أيام ويجب عدم نشره علنًا.",
    },
  "Creating…": { fa: "در حال ساخت…", ar: "جارٍ الإنشاء…" },
  "Create public link": { fa: "ساخت لینک عمومی", ar: "إنشاء رابط عام" },
  "Direct share": { fa: "اشتراک مستقیم", ar: "مشاركة مباشرة" },
  "1 member": { fa: "۱ عضو", ar: "عضو واحد" },
  "{count} members": { fa: "{count} عضو", ar: "{count} أعضاء" },
  "Org snapshot by {name}": {
    fa: "اشتراک سازمانی توسط {name}",
    ar: "لقطة المؤسسة بواسطة {name}",
  },
  Revoke: { fa: "لغو", ar: "إلغاء" },
  "No participants found. Enter an email to send the summary:": {
    fa: "شرکت‌کننده‌ای پیدا نشد. برای ارسال خلاصه، یک ایمیل وارد کنید:",
    ar: "لم يتم العثور على مشاركين. أدخل بريدًا إلكترونيًا لإرسال الملخص:",
  },
  "Share to Slack": { fa: "اشتراک‌گذاری در Slack", ar: "المشاركة على Slack" },
  "Send meeting summary to a team member": {
    fa: "خلاصه‌ی جلسه را برای یکی از اعضای تیم بفرستید",
    ar: "أرسل ملخص الاجتماع إلى أحد أعضاء الفريق",
  },
  Dismiss: { fa: "بستن", ar: "تجاهل" },
  Meeting: { fa: "جلسه", ar: "الاجتماع" },
  "Email Instead": { fa: "ارسال با ایمیل", ar: "إرسال بالبريد بدلًا من ذلك" },
  "Share with Slack": {
    fa: "اشتراک‌گذاری در Slack",
    ar: "المشاركة عبر Slack",
  },
  "Share with Email": {
    fa: "اشتراک‌گذاری با ایمیل",
    ar: "المشاركة عبر البريد الإلكتروني",
  },
});
