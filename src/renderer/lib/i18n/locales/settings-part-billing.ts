import { defineTranslations } from "@shared/i18n/translate";

/** Settings: billing, plans, and seats. */
export default defineTranslations({
  Free: { fa: "رایگان", ar: "مجاني" },
  "{price}/seat/yr": {
    fa: "{price} برای هر صندلی در سال",
    ar: "{price}/مقعد/سنة",
  },
  "{price}/seat/mo": {
    fa: "{price} برای هر صندلی در ماه",
    ar: "{price}/مقعد/شهر",
  },
  "Moves to {plan} on {date}.": {
    fa: "در {date} به {plan} منتقل می‌شود.",
    ar: "ينتقل إلى {plan} في {date}.",
  },
  "Moves to {plan} on your next renewal.": {
    fa: "در تمدید بعدی به {plan} منتقل می‌شود.",
    ar: "ينتقل إلى {plan} عند التجديد القادم.",
  },
  "Moving to {plan}.": {
    fa: "در حال انتقال به {plan}.",
    ar: "جارٍ الانتقال إلى {plan}.",
  },
  "Billed yearly.": { fa: "صورت‌حساب سالانه.", ar: "الفوترة سنوية." },
  "Billed monthly.": { fa: "صورت‌حساب ماهانه.", ar: "الفوترة شهرية." },
  "Update billing": { fa: "به‌روزرسانی صورت‌حساب", ar: "تحديث الفوترة" },
  "Start {plan} trial": {
    fa: "شروع دوره آزمایشی {plan}",
    ar: "بدء تجربة {plan}",
  },
  "Upgrade to {plan}": { fa: "ارتقا به {plan}", ar: "الترقية إلى {plan}" },
  "Manage plan": { fa: "مدیریت طرح", ar: "إدارة الخطة" },
  "Free plan · 1 seat · {days}-day {plan} trial · payment method required": {
    fa: "طرح رایگان · ۱ صندلی · {days} روز آزمایش {plan} · روش پرداخت لازم است",
    ar: "الخطة المجانية · مقعد واحد · تجربة {plan} لمدة {days} يومًا · طريقة الدفع مطلوبة",
  },
  "Legacy flat-rate plan · seats are not billed individually": {
    fa: "طرح قدیمی با نرخ ثابت · صندلی‌ها جداگانه حساب نمی‌شوند",
    ar: "خطة قديمة بسعر ثابت · لا تُحتسب المقاعد بشكل منفصل",
  },
  "Per seat · 1 seat billed · new members are added automatically": {
    fa: "به‌ازای هر صندلی · ۱ صندلی محاسبه شده · اعضای جدید خودکار اضافه می‌شوند",
    ar: "لكل مقعد · مقعد واحد محتسب · يُضاف الأعضاء الجدد تلقائيًا",
  },
  "Per seat · {count} seats billed · new members are added automatically": {
    fa: "به‌ازای هر صندلی · {count} صندلی محاسبه شده · اعضای جدید خودکار اضافه می‌شوند",
    ar: "لكل مقعد · {count} مقاعد محتسبة · يُضاف الأعضاء الجدد تلقائيًا",
  },
  "Per seat · new members are added automatically": {
    fa: "به‌ازای هر صندلی · اعضای جدید خودکار اضافه می‌شوند",
    ar: "لكل مقعد · يُضاف الأعضاء الجدد تلقائيًا",
  },
  "Choose monthly or yearly billing for your next plan.": {
    fa: "برای طرح بعدی صورت‌حساب ماهانه یا سالانه را انتخاب کنید.",
    ar: "اختر الفوترة الشهرية أو السنوية لخطتك القادمة.",
  },
  "Annual billing": { fa: "صورت‌حساب سالانه", ar: "فوترة سنوية" },
  "Monthly billing": { fa: "صورت‌حساب ماهانه", ar: "فوترة شهرية" },
  "Billing interval unavailable": {
    fa: "دوره صورت‌حساب در دسترس نیست",
    ar: "فترة الفوترة غير متاحة",
  },
  "Only organization admins or owners can manage billing.": {
    fa: "فقط مدیران یا مالکان سازمان می‌توانند صورت‌حساب را مدیریت کنند.",
    ar: "يمكن لمسؤولي المؤسسة أو مالكيها فقط إدارة الفوترة.",
  },
  "We couldn't open checkout. Try again.": {
    fa: "صفحه پرداخت باز نشد. دوباره امتحان کنید.",
    ar: "تعذّر فتح صفحة الدفع. حاول مرة أخرى.",
  },
  "Refresh billing status": {
    fa: "تازه‌سازی وضعیت صورت‌حساب",
    ar: "تحديث حالة الفوترة",
  },
  Current: { fa: "فعلی", ar: "الحالية" },
  "Billing for your next plan": {
    fa: "صورت‌حساب طرح بعدی شما",
    ar: "الفوترة لخطتك القادمة",
  },
  "1 seat · {price}": { fa: "۱ صندلی · {price}", ar: "مقعد واحد · {price}" },
  "{count} seats · {price}": {
    fa: "{count} صندلی · {price}",
    ar: "{count} مقاعد · {price}",
  },
  Monthly: { fa: "ماهانه", ar: "شهري" },
  Yearly: { fa: "سالانه", ar: "سنوي" },
  "Billing interval": { fa: "دوره صورت‌حساب", ar: "فترة الفوترة" },
  "Your team size needs {plan}": {
    fa: "اندازه تیم شما به {plan} نیاز دارد",
    ar: "حجم فريقك يتطلب {plan}",
  },
  "Plan change scheduled": {
    fa: "تغییر طرح زمان‌بندی شد",
    ar: "تمت جدولة تغيير الخطة",
  },
  "Stripe handles billing.": {
    fa: "صورت‌حساب‌ها را Stripe مدیریت می‌کند.",
    ar: "تتولى Stripe الفوترة.",
  },
  "Billing portal": { fa: "درگاه صورت‌حساب", ar: "بوابة الفوترة" },
  "Your admin manages billing.": {
    fa: "مدیر شما صورت‌حساب را مدیریت می‌کند.",
    ar: "يدير المسؤول الفوترة.",
  },
  Seats: { fa: "صندلی‌ها", ar: "المقاعد" },
  "Counted from active members and pending invites.": {
    fa: "بر اساس اعضای فعال و دعوت‌های در انتظار شمرده می‌شود.",
    ar: "تُحتسب من الأعضاء النشطين والدعوات المعلّقة.",
  },
  Reserved: { fa: "رزروشده", ar: "محجوزة" },
  Active: { fa: "فعال", ar: "نشط" },
  Pending: { fa: "در انتظار", ar: "معلّق" },
  "Free plan usage": { fa: "مصرف طرح رایگان", ar: "استخدام الخطة المجانية" },
  Meetings: { fa: "جلسه‌ها", ar: "الاجتماعات" },
  "AI actions": { fa: "اقدام‌های هوش مصنوعی", ar: "إجراءات الذكاء الاصطناعي" },
  "{used} / {limit}": { fa: "{used} / {limit}", ar: "{used} / {limit}" },
});
