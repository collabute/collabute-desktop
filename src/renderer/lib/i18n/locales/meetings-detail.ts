import { defineTranslations } from "@shared/i18n/translate";

export default defineTranslations({
  // Meeting detail: header, tabs, states
  Someone: { fa: "یک نفر", ar: "شخص ما" },
  "Jump to latest": { fa: "رفتن به آخرین", ar: "الانتقال إلى الأحدث" },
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
  "Recorded in a room on one device. Voices are labeled Speaker 1, Speaker 2, and named when people introduce themselves.":
    {
      fa: "در یک اتاق با یک دستگاه ضبط شده است. صداها با برچسب گوینده ۱، گوینده ۲ مشخص می‌شوند و وقتی افراد خودشان را معرفی می‌کنند، نامشان نمایش داده می‌شود.",
      ar: "سُجّل في غرفة بجهاز واحد. تظهر الأصوات باسم المتحدث 1 والمتحدث 2، ويظهر اسم كل شخص عندما يعرّف بنفسه.",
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
  Sent: { fa: "ارسال شد", ar: "تم الإرسال" },
  "Sending…": { fa: "در حال ارسال…", ar: "جارٍ الإرسال…" },
  "Send to Slack": { fa: "ارسال به Slack", ar: "إرسال إلى Slack" },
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
  // Meeting detail: share recap drawer
  "Uses the meeting's current public link.": {
    fa: "از پیوند عمومی فعلی جلسه استفاده می‌کند.",
    ar: "يستخدم الرابط العام الحالي للاجتماع.",
  },
  "Everyone here already has access.": {
    fa: "همه‌ی اعضا از قبل دسترسی دارند.",
    ar: "الجميع هنا لديهم وصول بالفعل.",
  },
  "Up to {count} people per email": {
    fa: "حداکثر {count} نفر در هر ایمیل",
    ar: "حتى {count} أشخاص لكل بريد",
  },
  "This turns off the current public link. Anyone you sent it to loses access.": {
    fa: "این کار پیوند عمومی فعلی را غیرفعال می‌کند. هر کسی که آن را برایش فرستاده‌اید دسترسی‌اش را از دست می‌دهد.",
    ar: "سيؤدي هذا إلى إيقاف الرابط العام الحالي. سيفقد كل من أرسلته إليه الوصول.",
  },
  "This turns off the current private link. Links you already sent stop working.": {
    fa: "این کار پیوند خصوصی فعلی را غیرفعال می‌کند. پیوندهایی که قبلاً فرستاده‌اید دیگر کار نمی‌کنند.",
    ar: "سيؤدي هذا إلى إيقاف الرابط الخاص الحالي. ستتوقف الروابط التي أرسلتها عن العمل.",
  },
  "You've sent a lot of recaps recently. Try again in a bit.": {
    fa: "اخیراً خلاصه‌های زیادی فرستاده‌اید. کمی بعد دوباره امتحان کنید.",
    ar: "لقد أرسلت ملخصات كثيرة مؤخرًا. حاول مرة أخرى بعد قليل.",
  },
  "Verify your email address before sending recaps.": {
    fa: "پیش از ارسال خلاصه، نشانی ایمیل خود را تأیید کنید.",
    ar: "تحقق من عنوان بريدك الإلكتروني قبل إرسال الملخصات.",
  },
  "Only the meeting owner or a workspace admin can share this meeting.": {
    fa: "فقط مالک جلسه یا مدیر فضای کاری می‌تواند این جلسه را به اشتراک بگذارد.",
    ar: "يمكن لمالك الاجتماع أو مسؤول مساحة العمل فقط مشاركة هذا الاجتماع.",
  },
  "The meeting link couldn't be found. Try again.": {
    fa: "پیوند جلسه پیدا نشد. دوباره امتحان کنید.",
    ar: "تعذّر العثور على رابط الاجتماع. حاول مرة أخرى.",
  },
  "Check the addresses. Up to 20 people per email.": {
    fa: "نشانی‌ها را بررسی کنید. حداکثر ۲۰ نفر در هر ایمیل.",
    ar: "تحقق من العناوين. حتى 20 شخصًا لكل بريد.",
  },
  "Recap emails aren't available right now.": {
    fa: "ایمیل خلاصه در حال حاضر در دسترس نیست.",
    ar: "رسائل الملخص غير متاحة الآن.",
  },
  "The email couldn't be sent. Try again in a moment.": {
    fa: "ایمیل ارسال نشد. چند لحظه دیگر دوباره امتحان کنید.",
    ar: "تعذّر إرسال البريد. حاول مرة أخرى بعد لحظات.",
  },
  "You're offline. Connect and try again.": {
    fa: "آفلاین هستید. وصل شوید و دوباره امتحان کنید.",
    ar: "أنت غير متصل. اتصل وحاول مرة أخرى.",
  },
  "Replies go to you": { fa: "پاسخ‌ها برای شما می‌آید", ar: "تصلك الردود" },
  "Links aren't available here.": {
    fa: "پیوند اینجا در دسترس نیست.",
    ar: "الروابط غير متاحة هنا.",
  },
  "Recap emailed.": {
    fa: "خلاصه ایمیل شد.",
    ar: "تم إرسال الملخص بالبريد الإلكتروني.",
  },
  "Recap emailed to {count} people.": {
    fa: "خلاصه برای {count} نفر ایمیل شد.",
    ar: "تم إرسال الملخص بالبريد إلى {count} أشخاص.",
  },
  "Create and copy public link": {
    fa: "ساخت و کپی پیوند عمومی",
    ar: "إنشاء الرابط العام ونسخه",
  },
  "Send email to {count}": {
    fa: "ارسال ایمیل به {count} نفر",
    ar: "إرسال بريد إلى {count}",
  },
  "Share via": { fa: "اشتراک‌گذاری از طریق", ar: "المشاركة عبر" },
  "Use Gmail": { fa: "استفاده از Gmail", ar: "استخدام Gmail" },
  "Meeting recap": { fa: "خلاصه‌ی جلسه", ar: "ملخص الاجتماع" },
  "Shared by {name} via Collabute": {
    fa: "به اشتراک گذاشته‌شده توسط {name} از طریق Collabute",
    ar: "شاركه {name} عبر Collabute",
  },
  "Open meeting notes": {
    fa: "باز کردن یادداشت‌های جلسه",
    ar: "فتح ملاحظات الاجتماع",
  },
  "Who can open the link": {
    fa: "چه کسی می‌تواند پیوند را باز کند",
    ar: "من يمكنه فتح الرابط",
  },
  "A public link is made when you copy it": {
    fa: "پیوند عمومی هنگام کپی ساخته می‌شود",
    ar: "يُنشأ الرابط العام عند نسخه",
  },
  "The link is made when you copy it": {
    fa: "پیوند هنگام کپی ساخته می‌شود",
    ar: "يُنشأ الرابط عند نسخه",
  },
  "Failed to send the recap email": {
    fa: "ارسال ایمیل خلاصه ناموفق بود",
    ar: "تعذّر إرسال بريد الملخص",
  },
  "Edit message": { fa: "ویرایش پیام", ar: "تعديل الرسالة" },
  "Recap sent on Slack.": {
    fa: "خلاصه در Slack ارسال شد.",
    ar: "تم إرسال الملخص على Slack.",
  },
  "Recap sent to {count} people on Slack.": {
    fa: "خلاصه برای {count} نفر در Slack ارسال شد.",
    ar: "تم إرسال الملخص إلى {count} أشخاص على Slack.",
  },
  "{count} couldn't be sent. Try them again.": {
    fa: "{count} مورد ارسال نشد. دوباره امتحان کنید.",
    ar: "تعذّر إرسال {count}. حاول مرة أخرى.",
  },
  "Recap: {title}": { fa: "خلاصه: {title}", ar: "ملخص: {title}" },
  "Opened a Gmail draft. Send it from there.": {
    fa: "پیش‌نویس Gmail باز شد. از همان‌جا ارسالش کنید.",
    ar: "تم فتح مسودة في Gmail. أرسلها من هناك.",
  },
  "Give access": { fa: "دادن دسترسی", ar: "منح الوصول" },
  "Give access to {count}": {
    fa: "دادن دسترسی به {count} نفر",
    ar: "منح الوصول إلى {count}",
  },
  "Draft email to {count}": {
    fa: "پیش‌نویس ایمیل به {count} نفر",
    ar: "مسودة بريد إلى {count}",
  },
  "Send to {count}": { fa: "ارسال به {count} نفر", ar: "إرسال إلى {count}" },
  "Share recap": { fa: "اشتراک‌گذاری خلاصه", ar: "مشاركة الملخص" },
  "Send via": { fa: "ارسال از طریق", ar: "إرسال عبر" },
  Slack: { fa: "Slack", ar: "Slack" },
  "To · attendees": { fa: "به · شرکت‌کنندگان", ar: "إلى · الحاضرين" },
  "No attendees with an email address.": {
    fa: "هیچ شرکت‌کننده‌ای نشانی ایمیل ندارد.",
    ar: "لا يوجد حاضرون لديهم عنوان بريد إلكتروني.",
  },
  "Not on Slack. Send by email instead.": {
    fa: "در Slack نیست. با ایمیل بفرستید.",
    ar: "ليس على Slack. أرسل عبر البريد الإلكتروني بدلاً من ذلك.",
  },
  "Added by you": { fa: "افزوده‌شده توسط شما", ar: "أضفته أنت" },
  "Add an email address": {
    fa: "افزودن نشانی ایمیل",
    ar: "إضافة عنوان بريد إلكتروني",
  },
  "Everyone in your organization": {
    fa: "همه‌ی اعضای سازمان شما",
    ar: "الجميع في مؤسستك",
  },
  "Everyone who's a member today can open it.": {
    fa: "همه‌ی کسانی که امروز عضو هستند می‌توانند بازش کنند.",
    ar: "يمكن لكل من هو عضو اليوم فتحه.",
  },
  "Or pick teammates": {
    fa: "یا هم‌تیمی‌ها را انتخاب کنید",
    ar: "أو اختر زملاء الفريق",
  },
  "Search teammates": { fa: "جستجوی هم‌تیمی‌ها", ar: "البحث عن زملاء الفريق" },
  "Everyone on your team already has it.": {
    fa: "همه‌ی اعضای تیم شما از قبل آن را دارند.",
    ar: "جميع أعضاء فريقك لديهم وصول بالفعل.",
  },
  "They'll find it in their meetings. Attendees already have access.": {
    fa: "آن را در جلسه‌هایشان پیدا می‌کنند. شرکت‌کنندگان از قبل دسترسی دارند.",
    ar: "سيجدونه في اجتماعاتهم. الحاضرون لديهم وصول بالفعل.",
  },
  "Add a link to the meeting": {
    fa: "افزودن پیوند جلسه",
    ar: "إضافة رابط إلى الاجتماع",
  },
  "Only people with access can open it.": {
    fa: "فقط افرادی که دسترسی دارند می‌توانند بازش کنند.",
    ar: "يمكن فقط للأشخاص الذين لديهم وصول فتحه.",
  },
  "{count} not on Slack": {
    fa: "{count} نفر در Slack نیستند",
    ar: "{count} ليسوا على Slack",
  },
  "Opens a Gmail draft": {
    fa: "یک پیش‌نویس Gmail باز می‌کند",
    ar: "يفتح مسودة في Gmail",
  },
  "Select all": { fa: "انتخاب همه", ar: "تحديد الكل" },
  "Already shared": {
    fa: "قبلاً به اشتراک گذاشته شده",
    ar: "تمت مشاركته بالفعل",
  },
  "Has access in Collabute · {date}": {
    fa: "دسترسی در Collabute · {date}",
    ar: "لديه وصول في Collabute · {date}",
  },
  "Sent on {channel} · {date}": {
    fa: "ارسال‌شده در {channel} · {date}",
    ar: "أُرسل على {channel} · {date}",
  },
  "Private link": { fa: "پیوند خصوصی", ar: "رابط خاص" },
  "Public link": { fa: "پیوند عمومی", ar: "رابط عام" },
  "Anyone with it can read the overview without signing in, for 7 days. Don't post it publicly.":
    {
      fa: "هر کسی که آن را داشته باشد تا ۷ روز بدون ورود می‌تواند خلاصه را بخواند. آن را عمومی منتشر نکنید.",
      ar: "يمكن لأي شخص لديه الرابط قراءة النظرة العامة دون تسجيل الدخول لمدة 7 أيام. لا تنشره علنًا.",
    },
  "No sign-in needed. Expires in 7 days.": {
    fa: "نیازی به ورود نیست. پس از ۷ روز منقضی می‌شود.",
    ar: "لا حاجة لتسجيل الدخول. تنتهي صلاحيته خلال 7 أيام.",
  },
  "Create and copy": { fa: "ساخت و کپی", ar: "إنشاء ونسخ" },
});
