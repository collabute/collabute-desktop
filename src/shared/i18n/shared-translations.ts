import { defineTranslations } from "./translate";

/**
 * Phrases built by `src/shared` helpers through `tShared()`. Both the
 * renderer and the main process include this table.
 */
export default defineTranslations({
  Queued: { fa: "در صف", ar: "في قائمة الانتظار" },
  Running: { fa: "در حال اجرا", ar: "قيد التشغيل" },
  "Opening pull request": {
    fa: "در حال باز کردن pull request",
    ar: "جارٍ فتح طلب السحب",
  },
  "Pull request opened": { fa: "Pull request باز شد", ar: "تم فتح طلب السحب" },
  "Ready for your review": { fa: "آماده بازبینی شما", ar: "جاهز لمراجعتك" },
  "Changes requested": { fa: "درخواست تغییر شده", ar: "طُلبت تغييرات" },
  Accepted: { fa: "پذیرفته شد", ar: "مقبول" },
  Failed: { fa: "ناموفق", ar: "فشل" },
  Stopped: { fa: "متوقف شد", ar: "متوقف" },
  "Cursor dashboard → API Keys → create a key.": {
    fa: "داشبورد Cursor ← API Keys ← ساخت کلید.",
    ar: "لوحة Cursor ← API Keys ← إنشاء مفتاح.",
  },
  "Tembo dashboard → Settings → API Keys → create a key.": {
    fa: "داشبورد Tembo ← Settings ← API Keys ← ساخت کلید.",
    ar: "لوحة Tembo ← Settings ← API Keys ← إنشاء مفتاح.",
  },
  "Cursor opens the PR through its own GitHub app, so that app needs access to the repository.":
    {
      fa: "Cursor از طریق برنامه GitHub خودش PR باز می‌کند، پس آن برنامه باید به مخزن دسترسی داشته باشد.",
      ar: "يفتح Cursor طلب السحب عبر تطبيق GitHub الخاص به، لذا يحتاج ذلك التطبيق إلى صلاحية الوصول إلى المستودع.",
    },
  "Tembo only works on repositories you've enabled in Tembo.": {
    fa: "Tembo فقط روی مخزن‌هایی کار می‌کند که در Tembo فعال کرده‌اید.",
    ar: "يعمل Tembo فقط على المستودعات التي فعّلتها فيه.",
  },
  "{agent} finished but hasn't opened the pull request yet. If none appears, this run is marked failed with the agent's explanation.":
    {
      fa: "{agent} کارش تمام شد اما هنوز pull request باز نکرده. اگر بازی نشد، این اجرا با توضیح عامل ناموفق ثبت می‌شود.",
      ar: "أنهى {agent} عمله لكنه لم يفتح طلب السحب بعد. إن لم يظهر، فسيُعلَّم هذا التشغيل كفاشل مع شرح الوكيل.",
    },
  "{agent} hasn't picked this up yet.": {
    fa: "{agent} هنوز این را شروع نکرده.",
    ar: "لم يبدأ {agent} العمل على هذا بعد.",
  },
  "This is taking longer than usual. Larger tasks can run for a while.": {
    fa: "این بیشتر از معمول طول کشیده. کارهای بزرگ‌تر ممکن است مدتی طول بکشند.",
    ar: "يستغرق هذا وقتًا أطول من المعتاد. قد تستغرق المهام الأكبر بعض الوقت.",
  },
  "{minutes} min": { fa: "{minutes} دقیقه", ar: "{minutes} د" },
  "{hours} h {minutes} min": {
    fa: "{hours} ساعت و {minutes} دقیقه",
    ar: "{hours} س و{minutes} د",
  },
  "{hours} h": { fa: "{hours} ساعت", ar: "{hours} س" },
  "Started {elapsed} ago": {
    fa: "{elapsed} پیش شروع شد",
    ar: "بدأ قبل {elapsed}",
  },
  "Started just now": { fa: "همین الان شروع شد", ar: "بدأ للتو" },
  "{agent}'s GitHub app can't reach this repository. Grant it access in {agent}, then try again.":
    {
      fa: "برنامه GitHub مربوط به {agent} به این مخزن دسترسی ندارد. در {agent} به آن دسترسی بدهید و دوباره امتحان کنید.",
      ar: "لا يستطيع تطبيق GitHub الخاص بـ {agent} الوصول إلى هذا المستودع. امنحه الصلاحية في {agent}، ثم حاول مرة أخرى.",
    },
  "Enable this repository in Tembo, then try again.": {
    fa: "این مخزن را در Tembo فعال کنید و دوباره امتحان کنید.",
    ar: "فعّل هذا المستودع في Tembo، ثم حاول مرة أخرى.",
  },
  "The {agent} API key no longer works. Replace it in Settings.": {
    fa: "کلید API مربوط به {agent} دیگر کار نمی‌کند. آن را در تنظیمات عوض کنید.",
    ar: "مفتاح API الخاص بـ {agent} لم يعد يعمل. استبدله من الإعدادات.",
  },
  "Add more detail to the task (what to change and where), then try again.": {
    fa: "جزئیات بیشتری به کار اضافه کنید (چه چیزی و کجا تغییر کند) و دوباره امتحان کنید.",
    ar: "أضف مزيدًا من التفاصيل إلى المهمة (ما الذي يتغير وأين)، ثم حاول مرة أخرى.",
  },
  "The agent ran out of time. Try again, ideally with a smaller task.": {
    fa: "وقت عامل تمام شد. دوباره امتحان کنید، ترجیحاً با کاری کوچک‌تر.",
    ar: "نفد وقت الوكيل. حاول مرة أخرى، ويفضّل بمهمة أصغر.",
  },
  "Use owner/name.": {
    fa: "به شکل owner/name بنویسید.",
    ar: "استخدم الصيغة owner/name.",
  },
  "Choose Cursor or Tembo.": {
    fa: "Cursor یا Tembo را انتخاب کنید.",
    ar: "اختر Cursor أو Tembo.",
  },
  "CI failing": { fa: "CI ناموفق", ar: "CI فاشل" },
  "CI passing": { fa: "CI موفق", ar: "CI ناجح" },
  "This was already approved, so the run has started.": {
    fa: "این قبلاً تأیید شده، پس اجرا شروع شده است.",
    ar: "تمت الموافقة على هذا مسبقًا، لذا بدأ التشغيل.",
  },
  "This was already dismissed.": {
    fa: "این قبلاً کنار گذاشته شده.",
    ar: "تم تجاهل هذا مسبقًا.",
  },
  "This implementation was already accepted.": {
    fa: "این پیاده‌سازی قبلاً پذیرفته شده.",
    ar: "تم قبول هذا التنفيذ مسبقًا.",
  },
  "This request is no longer waiting for approval.": {
    fa: "این درخواست دیگر منتظر تأیید نیست.",
    ar: "لم يعد هذا الطلب بانتظار الموافقة.",
  },
});
