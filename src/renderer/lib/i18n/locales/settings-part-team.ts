import { defineTranslations } from "@shared/i18n/translate";

/** Settings: team members, invitations, organization, and activity. */
export default defineTranslations({
  // Invitations and billing gates
  "This workspace needs {plan} for {count} reserved members. Ask your org admin to update billing.":
    {
      fa: "این فضای کاری برای {count} عضو رزروشده به {plan} نیاز دارد. از مدیر سازمان بخواهید صورت‌حساب را به‌روز کند.",
      ar: "تحتاج مساحة العمل هذه إلى {plan} لـ {count} أعضاء محجوزين. اطلب من مسؤول المؤسسة تحديث الفوترة.",
    },
  "This workspace needs {plan} for {count} reserved members.": {
    fa: "این فضای کاری برای {count} عضو رزروشده به {plan} نیاز دارد.",
    ar: "تحتاج مساحة العمل هذه إلى {plan} لـ {count} أعضاء محجوزين.",
  },
  "Invitation sent!": { fa: "دعوت‌نامه ارسال شد!", ar: "تم إرسال الدعوة!" },
  "Billing update required.": {
    fa: "به‌روزرسانی صورت‌حساب لازم است.",
    ar: "يلزم تحديث الفوترة.",
  },
  "Invite request submitted — awaiting admin approval.": {
    fa: "درخواست دعوت ثبت شد و در انتظار تأیید مدیر است.",
    ar: "تم إرسال طلب الدعوة، بانتظار موافقة المسؤول.",
  },
  "Failed to send invitation": {
    fa: "ارسال دعوت‌نامه انجام نشد",
    ar: "فشل إرسال الدعوة",
  },
  "Start a {plan} trial to continue inviting teammates.": {
    fa: "برای ادامه دعوت هم‌تیمی‌ها، دوره آزمایشی {plan} را شروع کنید.",
    ar: "ابدأ تجربة {plan} لمواصلة دعوة زملاء الفريق.",
  },
  "Upgrade to {plan} to continue inviting teammates.": {
    fa: "برای ادامه دعوت هم‌تیمی‌ها به {plan} ارتقا دهید.",
    ar: "قم بالترقية إلى {plan} لمواصلة دعوة زملاء الفريق.",
  },
  "We couldn't open billing. Try again.": {
    fa: "صفحه صورت‌حساب باز نشد. دوباره امتحان کنید.",
    ar: "تعذّر فتح الفوترة. حاول مرة أخرى.",
  },
  "Approved invitation for {email}": {
    fa: "دعوت {email} تأیید شد",
    ar: "تمت الموافقة على دعوة {email}",
  },
  "Failed to approve invitation": {
    fa: "تأیید دعوت انجام نشد",
    ar: "فشلت الموافقة على الدعوة",
  },
  "Upgrade to {plan} to approve this invitation.": {
    fa: "برای تأیید این دعوت به {plan} ارتقا دهید.",
    ar: "قم بالترقية إلى {plan} للموافقة على هذه الدعوة.",
  },
  "Billing updated": { fa: "صورت‌حساب به‌روز شد", ar: "تم تحديث الفوترة" },
  "Billing updated, but workspace limits are still syncing. Try again in a moment.":
    {
      fa: "صورت‌حساب به‌روز شد، اما محدودیت‌های فضای کاری هنوز در حال همگام‌سازی است. کمی بعد دوباره امتحان کنید.",
      ar: "تم تحديث الفوترة، لكن حدود مساحة العمل لا تزال قيد المزامنة. حاول بعد لحظات.",
    },
  "Billing updated. Sending invitation…": {
    fa: "صورت‌حساب به‌روز شد. در حال ارسال دعوت‌نامه…",
    ar: "تم تحديث الفوترة. جارٍ إرسال الدعوة…",
  },
  "Billing updated. Approving invitation…": {
    fa: "صورت‌حساب به‌روز شد. در حال تأیید دعوت…",
    ar: "تم تحديث الفوترة. جارٍ الموافقة على الدعوة…",
  },
  "Billing is updating. The invite to {email} goes out once the plan change finishes.":
    {
      fa: "صورت‌حساب در حال به‌روزرسانی است. دعوت {email} پس از پایان تغییر طرح ارسال می‌شود.",
      ar: "يجري تحديث الفوترة. ستُرسل الدعوة إلى {email} بعد اكتمال تغيير الخطة.",
    },
  "Invite a teammate": { fa: "دعوت از هم‌تیمی", ar: "دعوة زميل" },
  "{plan} plan · 1 reserved seat, counted from members and pending invites.": {
    fa: "طرح {plan} · ۱ صندلی رزروشده، بر اساس اعضا و دعوت‌های در انتظار.",
    ar: "خطة {plan} · مقعد محجوز واحد، محتسب من الأعضاء والدعوات المعلّقة.",
  },
  "{plan} plan · {count} reserved seats, counted from members and pending invites.":
    {
      fa: "طرح {plan} · {count} صندلی رزروشده، بر اساس اعضا و دعوت‌های در انتظار.",
      ar: "خطة {plan} · {count} مقاعد محجوزة، محتسبة من الأعضاء والدعوات المعلّقة.",
    },
  "Teammate email": { fa: "ایمیل هم‌تیمی", ar: "بريد الزميل" },
  "Opening billing…": {
    fa: "در حال باز کردن صورت‌حساب…",
    ar: "جارٍ فتح الفوترة…",
  },
  Invite: { fa: "دعوت", ar: "دعوة" },
  "Admins invite new members to the organization.": {
    fa: "مدیران اعضای جدید را به سازمان دعوت می‌کنند.",
    ar: "يدعو المسؤولون الأعضاء الجدد إلى المؤسسة.",
  },
  "Your workspace needs {plan} before inviting more members. Open Billing in Settings to continue.":
    {
      fa: "پیش از دعوت اعضای بیشتر، فضای کاری شما به {plan} نیاز دارد. برای ادامه، صورت‌حساب را در تنظیمات باز کنید.",
      ar: "تحتاج مساحة عملك إلى {plan} قبل دعوة المزيد من الأعضاء. افتح الفوترة من الإعدادات للمتابعة.",
    },
  "{message} Open Billing in Settings to continue.": {
    fa: "{message} برای ادامه، صورت‌حساب را در تنظیمات باز کنید.",
    ar: "{message} افتح الفوترة من الإعدادات للمتابعة.",
  },
  "Billing updated, but your workspace limits are still syncing. Try sending the invite again in a moment.":
    {
      fa: "صورت‌حساب به‌روز شد، اما محدودیت‌های فضای کاری هنوز همگام نشده. کمی بعد دوباره دعوت را ارسال کنید.",
      ar: "تم تحديث الفوترة، لكن حدود مساحة عملك لا تزال قيد المزامنة. أعد إرسال الدعوة بعد لحظات.",
    },
  "Email is required": { fa: "ایمیل الزامی است", ar: "البريد الإلكتروني مطلوب" },
  "Your workspace needs {plan} before inviting more members. Ask your org admin to update billing.":
    {
      fa: "پیش از دعوت اعضای بیشتر، فضای کاری شما به {plan} نیاز دارد. از مدیر سازمان بخواهید صورت‌حساب را به‌روز کند.",
      ar: "تحتاج مساحة عملك إلى {plan} قبل دعوة المزيد من الأعضاء. اطلب من مسؤول المؤسسة تحديث الفوترة.",
    },
  "Invite Teammate": { fa: "دعوت از هم‌تیمی", ar: "دعوة زميل" },
  "Current plan: {plan}. Reserved members: {count}": {
    fa: "طرح فعلی: {plan}. اعضای رزروشده: {count}",
    ar: "الخطة الحالية: {plan}. الأعضاء المحجوزون: {count}",
  },
  "Billing is updating. The invite will be sent after the plan change completes.":
    {
      fa: "صورت‌حساب در حال به‌روزرسانی است. دعوت پس از پایان تغییر طرح ارسال می‌شود.",
      ar: "يجري تحديث الفوترة. ستُرسل الدعوة بعد اكتمال تغيير الخطة.",
    },
  "Send Invite": { fa: "ارسال دعوت", ar: "إرسال الدعوة" },

  // Members
  "Members · {count}": { fa: "اعضا ({count})", ar: "الأعضاء · {count}" },
  "Only admins can change roles or remove people.": {
    fa: "فقط مدیران می‌توانند نقش‌ها را تغییر دهند یا افراد را حذف کنند.",
    ar: "يمكن للمسؤولين فقط تغيير الأدوار أو إزالة الأشخاص.",
  },
  "Loading members…": { fa: "در حال بارگذاری اعضا…", ar: "جارٍ تحميل الأعضاء…" },
  "No members yet": { fa: "هنوز عضوی نیست", ar: "لا يوجد أعضاء بعد" },
  "At least one admin is required": {
    fa: "دست‌کم یک مدیر لازم است",
    ar: "يلزم وجود مسؤول واحد على الأقل",
  },
  "You can’t remove yourself": {
    fa: "نمی‌توانید خودتان را حذف کنید",
    ar: "لا يمكنك إزالة نفسك",
  },
  "Remove member": { fa: "حذف عضو", ar: "إزالة العضو" },
  "Awaiting approval · {count}": {
    fa: "در انتظار تأیید ({count})",
    ar: "بانتظار الموافقة · {count}",
  },
  "Requested {date} by {name}": {
    fa: "درخواست‌شده در {date} توسط {name}",
    ar: "طلبه {name} في {date}",
  },
  "Requested {date}": { fa: "درخواست‌شده در {date}", ar: "طُلب في {date}" },
  "Decline {email}": { fa: "رد {email}", ar: "رفض {email}" },
  "Invited · {count}": { fa: "دعوت‌شده ({count})", ar: "المدعوون · {count}" },
  Invited: { fa: "دعوت‌شده", ar: "مدعو" },
  "Loading invitations…": {
    fa: "در حال بارگذاری دعوت‌ها…",
    ar: "جارٍ تحميل الدعوات…",
  },
  "Invited {date} by {name}": {
    fa: "دعوت‌شده در {date} توسط {name}",
    ar: "دعاه {name} في {date}",
  },
  "Invited {date}": { fa: "دعوت‌شده در {date}", ar: "دُعي في {date}" },
  "Removed invitation for {email}": {
    fa: "دعوت {email} حذف شد",
    ar: "تمت إزالة دعوة {email}",
  },
  "Failed to remove invitation": {
    fa: "حذف دعوت انجام نشد",
    ar: "فشلت إزالة الدعوة",
  },
  "Remove invitation for {email}": {
    fa: "حذف دعوت {email}",
    ar: "إزالة دعوة {email}",
  },
  "Remove invitation": { fa: "حذف دعوت", ar: "إزالة الدعوة" },
  "Are you sure you want to remove {name} from the organization? This action cannot be undone.":
    {
      fa: "مطمئنید می‌خواهید {name} را از سازمان حذف کنید؟ این کار برگشت‌پذیر نیست.",
      ar: "هل أنت متأكد من إزالة {name} من المؤسسة؟ لا يمكن التراجع عن هذا الإجراء.",
    },
  "Member removed": { fa: "عضو حذف شد", ar: "تمت إزالة العضو" },

  // Activity log
  System: { fa: "سیستم", ar: "النظام" },
  "Member invited": { fa: "عضو دعوت شد", ar: "تمت دعوة عضو" },
  "Invite requested": { fa: "درخواست دعوت ثبت شد", ar: "طُلبت دعوة" },
  "Invite approved": { fa: "دعوت تأیید شد", ar: "تمت الموافقة على الدعوة" },
  "Invite declined": { fa: "دعوت رد شد", ar: "رُفضت الدعوة" },
  "Invitation removed": { fa: "دعوت حذف شد", ar: "أُزيلت الدعوة" },
  "Member role changed": { fa: "نقش عضو تغییر کرد", ar: "تغيّر دور العضو" },
  "Organization settings updated": {
    fa: "تنظیمات سازمان به‌روز شد",
    ar: "تم تحديث إعدادات المؤسسة",
  },
  "Integration connected": { fa: "یکپارچه‌سازی وصل شد", ar: "تم ربط التكامل" },
  "Integration disconnected": {
    fa: "یکپارچه‌سازی قطع شد",
    ar: "تم فصل التكامل",
  },
  "Integration settings added": {
    fa: "تنظیمات یکپارچه‌سازی اضافه شد",
    ar: "أُضيفت إعدادات التكامل",
  },
  "Integration settings updated": {
    fa: "تنظیمات یکپارچه‌سازی به‌روز شد",
    ar: "تم تحديث إعدادات التكامل",
  },
  Invitation: { fa: "دعوت", ar: "دعوة" },
  Integration: { fa: "یکپارچه‌سازی", ar: "تكامل" },
  Activity: { fa: "فعالیت", ar: "النشاط" },
  "Loading activity…": {
    fa: "در حال بارگذاری فعالیت…",
    ar: "جارٍ تحميل النشاط…",
  },
  "Nothing yet": { fa: "هنوز چیزی نیست", ar: "لا شيء بعد" },
  "Joins, invites and settings changes show up here.": {
    fa: "پیوستن‌ها، دعوت‌ها و تغییرات تنظیمات اینجا نمایش داده می‌شوند.",
    ar: "تظهر هنا عمليات الانضمام والدعوات وتغييرات الإعدادات.",
  },

  // Organization
  "Failed to save organization settings": {
    fa: "ذخیره تنظیمات سازمان انجام نشد",
    ar: "فشل حفظ إعدادات المؤسسة",
  },
  "No organization settings found.": {
    fa: "تنظیمات سازمان پیدا نشد.",
    ar: "لم يتم العثور على إعدادات المؤسسة.",
  },
  "Only admins can change this.": {
    fa: "فقط مدیران می‌توانند این را تغییر دهند.",
    ar: "يمكن للمسؤولين فقط تغيير هذا.",
  },
  "Organization name": { fa: "نام سازمان", ar: "اسم المؤسسة" },
  Timezone: { fa: "منطقه زمانی", ar: "المنطقة الزمنية" },
  "Used for digests and reminders.": {
    fa: "برای خلاصه‌ها و یادآوری‌ها استفاده می‌شود.",
    ar: "تُستخدم للملخصات والتذكيرات.",
  },
  "Select timezone": { fa: "انتخاب منطقه زمانی", ar: "اختر المنطقة الزمنية" },
  "Automatic ({timezone})": {
    fa: "خودکار ({timezone})",
    ar: "تلقائي ({timezone})",
  },
  "Where approved tasks go": {
    fa: "مقصد کارهای تأییدشده",
    ar: "وجهة المهام المعتمدة",
  },
  "Follow-ups people approve are filed here unless they pick another place.": {
    fa: "پیگیری‌هایی که افراد تأیید می‌کنند اینجا ثبت می‌شوند، مگر جای دیگری انتخاب کنند.",
    ar: "تُحفظ المتابعات التي يوافق عليها الأشخاص هنا ما لم يختاروا مكانًا آخر.",
  },
  "Default task destination": {
    fa: "مقصد پیش‌فرض کارها",
    ar: "الوجهة الافتراضية للمهام",
  },
  "Select destination": { fa: "انتخاب مقصد", ar: "اختر الوجهة" },
  "Meeting context": { fa: "زمینه جلسه", ar: "سياق الاجتماع" },
  "Share meeting context with teammates": {
    fa: "اشتراک زمینه جلسه با هم‌تیمی‌ها",
    ar: "مشاركة سياق الاجتماع مع الزملاء",
  },
  "Teammates can ask the agent about meetings they missed. Applies to past and future meetings.":
    {
      fa: "هم‌تیمی‌ها می‌توانند درباره جلسه‌هایی که نبودند از عامل بپرسند. برای جلسه‌های گذشته و آینده اعمال می‌شود.",
      ar: "يمكن للزملاء سؤال الوكيل عن الاجتماعات التي فاتتهم. ينطبق على الاجتماعات السابقة والقادمة.",
    },
  "Who gets access": { fa: "چه کسی دسترسی دارد", ar: "من يحصل على الوصول" },
  Everyone: { fa: "همه", ar: "الجميع" },
  "Chosen people": { fa: "افراد انتخاب‌شده", ar: "أشخاص محددون" },
  "Who gets meeting context": {
    fa: "چه کسی زمینه جلسه را می‌گیرد",
    ar: "من يحصل على سياق الاجتماع",
  },
  "Loading teammates…": {
    fa: "در حال بارگذاری هم‌تیمی‌ها…",
    ar: "جارٍ تحميل الزملاء…",
  },
  "No teammates yet.": { fa: "هنوز هم‌تیمی‌ای نیست.", ar: "لا يوجد زملاء بعد." },
  "Choose at least one person to turn this on.": {
    fa: "برای روشن کردن این گزینه دست‌کم یک نفر انتخاب کنید.",
    ar: "اختر شخصًا واحدًا على الأقل لتفعيل هذا.",
  },
  Invites: { fa: "دعوت‌ها", ar: "الدعوات" },
  "Members can invite": {
    fa: "اعضا می‌توانند دعوت کنند",
    ar: "يمكن للأعضاء الدعوة",
  },
  "Let anyone in the organization invite new people.": {
    fa: "به هر کسی در سازمان اجازه دهید افراد جدید را دعوت کند.",
    ar: "اسمح لأي شخص في المؤسسة بدعوة أشخاص جدد.",
  },
  "Admins approve invites": {
    fa: "مدیران دعوت‌ها را تأیید می‌کنند",
    ar: "يوافق المسؤولون على الدعوات",
  },
  "Has no effect while members can’t invite.": {
    fa: "تا وقتی اعضا نمی‌توانند دعوت کنند اثری ندارد.",
    ar: "لا تأثير لهذا ما دام الأعضاء لا يستطيعون الدعوة.",
  },
  "Invites from members wait for an admin before they’re sent.": {
    fa: "دعوت‌های اعضا پیش از ارسال منتظر تأیید مدیر می‌مانند.",
    ar: "تنتظر دعوات الأعضاء موافقة المسؤول قبل إرسالها.",
  },
});
