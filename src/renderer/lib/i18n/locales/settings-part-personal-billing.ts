import { defineTranslations } from "@shared/i18n/translate";

/**
 * Per-user plans (personal_v2): Settings › Billing, the paywall, plan cards,
 * the sidebar card and the onboarding plan step. Flow, Obvee, Lite, Pro and
 * Ultra are product names and stay as they are.
 */
export default defineTranslations({
  // Plan cards and prices
  "{price}/month": { fa: "{price} در ماه", ar: "{price} شهريًا" },
  "/month": { fa: "/ماه", ar: "/شهر" },
  "{price} for {days} days": {
    fa: "{price} برای {days} روز",
    ar: "{price} لمدة {days} أيام",
  },
  "{minutes} min · {price}": {
    fa: "{minutes} دقیقه · {price}",
    ar: "{minutes} دقيقة · {price}",
  },
  "{plan} plan": { fa: "طرح {plan}", ar: "خطة {plan}" },
  "Try for {offer}": { fa: "امتحان با {offer}", ar: "جرّب مقابل {offer}" },
  "Try {plan} for {offer}": {
    fa: "{plan} را با {offer} امتحان کنید",
    ar: "جرّب {plan} مقابل {offer}",
  },
  "Or subscribe now": { fa: "یا همین حالا مشترک شوید", ar: "أو اشترك الآن" },
  "Choose {plan}": { fa: "انتخاب {plan}", ar: "اختيار {plan}" },
  "Switch to {plan}": { fa: "تغییر به {plan}", ar: "التبديل إلى {plan}" },
  Trial: { fa: "آزمایشی", ar: "تجريبي" },
  Plans: { fa: "طرح‌ها", ar: "الخطط" },
  "Unlimited Flow dictation": {
    fa: "دیکته نامحدود با Flow",
    ar: "إملاء غير محدود مع Flow",
  },
  "Unlimited meetings": { fa: "جلسه‌های نامحدود", ar: "اجتماعات غير محدودة" },
  "No meeting transcription": {
    fa: "بدون رونویسی جلسه",
    ar: "بدون نسخ الاجتماعات",
  },
  "{count} meetings a month": {
    fa: "{count} جلسه در ماه",
    ar: "{count} اجتماعًا شهريًا",
  },
  "Obvee voice assistant: {minutes} minutes a month": {
    fa: "دستیار صوتی Obvee: {minutes} دقیقه در ماه",
    ar: "المساعد الصوتي Obvee: {minutes} دقيقة شهريًا",
  },
  "No Obvee": { fa: "بدون Obvee", ar: "بدون Obvee" },
  "Buy more Obvee minutes: {price} per {minutes} minutes": {
    fa: "خرید دقیقه‌های بیشتر Obvee: {price} برای هر {minutes} دقیقه",
    ar: "شراء دقائق Obvee إضافية: {price} لكل {minutes} دقائق",
  },

  // Paywall headlines
  "Your payment didn't go through.": {
    fa: "پرداخت شما انجام نشد.",
    ar: "لم تتم عملية الدفع.",
  },
  "Update your payment method to get meeting notes and Obvee back. Flow dictation keeps working.":
    {
      fa: "روش پرداخت خود را به‌روز کنید تا یادداشت جلسه‌ها و Obvee برگردند. دیکته با Flow همچنان کار می‌کند.",
      ar: "حدّث طريقة الدفع لاستعادة ملاحظات الاجتماعات وObvee. يستمر الإملاء مع Flow في العمل.",
    },
  "Meeting notes start on Lite.": {
    fa: "یادداشت جلسه‌ها از طرح Lite شروع می‌شود.",
    ar: "تبدأ ملاحظات الاجتماعات من خطة Lite.",
  },
  "Every meeting, written up.": {
    fa: "هر جلسه، مکتوب.",
    ar: "كل اجتماع، مكتوبًا.",
  },
  "Lite transcribes {count} meetings a month for {price}. Flow dictation stays free on every plan.":
    {
      fa: "Lite ماهانه {count} جلسه را با {price} رونویسی می‌کند. دیکته با Flow در همه طرح‌ها رایگان می‌ماند.",
      ar: "تنسخ Lite {count} اجتماعات شهريًا مقابل {price}. يبقى الإملاء مع Flow مجانيًا في كل الخطط.",
    },
  Obvee: { fa: "Obvee", ar: "Obvee" },
  "Obvee is on the Pro plan.": {
    fa: "Obvee در طرح Pro است.",
    ar: "Obvee متاح في خطة Pro.",
  },
  "Ask out loud. Get it done.": {
    fa: "بلند بپرسید. انجامش بدهید.",
    ar: "اسأل بصوت عالٍ. وأنجز المهمة.",
  },
  "Pro includes {minutes} Obvee minutes and {count} meetings a month for {price}. Double-tap ⌘ to talk to Obvee.":
    {
      fa: "Pro ماهانه {minutes} دقیقه Obvee و {count} جلسه را با {price} شامل می‌شود. برای صحبت با Obvee دو بار ⌘ را بزنید.",
      ar: "تتضمن Pro شهريًا {minutes} دقيقة من Obvee و{count} اجتماعًا مقابل {price}. انقر ⌘ مرتين للتحدث إلى Obvee.",
    },
  "You've used this month's meetings.": {
    fa: "جلسه‌های این ماه را استفاده کرده‌اید.",
    ar: "لقد استخدمت اجتماعات هذا الشهر.",
  },
  "Your notes are safe.": {
    fa: "یادداشت‌های شما امن هستند.",
    ar: "ملاحظاتك في أمان.",
  },
  "Move to {plan} for more meetings, or wait until {date}.": {
    fa: "برای جلسه‌های بیشتر به {plan} بروید، یا تا {date} صبر کنید.",
    ar: "انتقل إلى {plan} لمزيد من الاجتماعات، أو انتظر حتى {date}.",
  },
  "Move to {plan} for more meetings.": {
    fa: "برای جلسه‌های بیشتر به {plan} بروید.",
    ar: "انتقل إلى {plan} لمزيد من الاجتماعات.",
  },
  "Your meetings reset on {date}.": {
    fa: "جلسه‌های شما در {date} از نو شروع می‌شوند.",
    ar: "تتجدد اجتماعاتك في {date}.",
  },
  "Your meetings reset next month.": {
    fa: "جلسه‌های شما ماه بعد از نو شروع می‌شوند.",
    ar: "تتجدد اجتماعاتك الشهر القادم.",
  },
  "Obvee minutes used up.": {
    fa: "دقیقه‌های Obvee تمام شد.",
    ar: "نفدت دقائق Obvee.",
  },
  "Top up, or move up.": {
    fa: "شارژ کنید، یا طرح را ارتقا دهید.",
    ar: "اشحن رصيدك، أو انتقل لخطة أعلى.",
  },
  "Buy more minutes ({price} per {minutes} minutes, they never expire) or move to {plan} for more each month.":
    {
      fa: "دقیقه بیشتر بخرید ({price} برای هر {minutes} دقیقه، و هرگز منقضی نمی‌شوند) یا برای دقیقه‌های بیشتر در هر ماه به {plan} بروید.",
      ar: "اشترِ دقائق إضافية ({price} لكل {minutes} دقائق، ولا تنتهي صلاحيتها أبدًا) أو انتقل إلى {plan} لمزيد كل شهر.",
    },
  "Buy more minutes: {price} per {minutes} minutes, and they never expire.": {
    fa: "دقیقه بیشتر بخرید: {price} برای هر {minutes} دقیقه، و هرگز منقضی نمی‌شوند.",
    ar: "اشترِ دقائق إضافية: {price} لكل {minutes} دقائق، ولا تنتهي صلاحيتها أبدًا.",
  },
  "Move to {plan} for more Obvee minutes each month.": {
    fa: "برای دقیقه‌های بیشتر Obvee در هر ماه به {plan} بروید.",
    ar: "انتقل إلى {plan} لمزيد من دقائق Obvee كل شهر.",
  },
  "Pick the plan that fits.": {
    fa: "طرحی را که مناسب شماست انتخاب کنید.",
    ar: "اختر الخطة التي تناسبك.",
  },
  "Choose your plan.": { fa: "طرح خود را انتخاب کنید.", ar: "اختر خطتك." },
  "Plans are for you alone, billed monthly. Cancel any time.": {
    fa: "طرح‌ها فقط برای خود شما هستند و ماهانه حساب می‌شوند. هر زمان خواستید لغو کنید.",
    ar: "الخطط لك وحدك، وتُفوتر شهريًا. ألغِ في أي وقت.",
  },

  // Paywall body
  "It usually takes less than a minute in the Stripe billing portal.": {
    fa: "معمولاً در درگاه صورت‌حساب Stripe کمتر از یک دقیقه طول می‌کشد.",
    ar: "يستغرق ذلك عادةً أقل من دقيقة في بوابة الفوترة من Stripe.",
  },
  "Buy Obvee minutes": { fa: "خرید دقیقه Obvee", ar: "شراء دقائق Obvee" },
  "{minutes} credit minutes left. Credits are used after your monthly minutes and never expire.":
    {
      fa: "{minutes} دقیقه اعتبار باقی مانده است. اعتبار پس از دقیقه‌های ماهانه استفاده می‌شود و هرگز منقضی نمی‌شود.",
      ar: "تبقّى {minutes} دقيقة من الرصيد. يُستخدم الرصيد بعد دقائقك الشهرية ولا تنتهي صلاحيته أبدًا.",
    },
  "Credits are used after your monthly minutes and never expire.": {
    fa: "اعتبار پس از دقیقه‌های ماهانه استفاده می‌شود و هرگز منقضی نمی‌شود.",
    ar: "يُستخدم الرصيد بعد دقائقك الشهرية ولا تنتهي صلاحيته أبدًا.",
  },
  "Flow dictation is free on every plan": {
    fa: "دیکته با Flow در همه طرح‌ها رایگان است",
    ar: "الإملاء مع Flow مجاني في كل الخطط",
  },
  "Cancel any time": { fa: "هر زمان لغو کنید", ar: "ألغِ في أي وقت" },

  // Settings › Billing
  "Unlimited Flow dictation, free forever.": {
    fa: "دیکته نامحدود با Flow، برای همیشه رایگان.",
    ar: "إملاء غير محدود مع Flow، مجانًا للأبد.",
  },
  "{price} · payment failed, update your payment method": {
    fa: "{price} · پرداخت ناموفق بود، روش پرداخت خود را به‌روز کنید",
    ar: "{price} · فشل الدفع، حدّث طريقة الدفع",
  },
  "Trial ends {date}, then {price}": {
    fa: "دوره آزمایشی در {date} تمام می‌شود، سپس {price}",
    ar: "تنتهي التجربة في {date}، ثم {price}",
  },
  "Complimentary until {date}": {
    fa: "رایگان تا {date}",
    ar: "مجاني حتى {date}",
  },
  "{price} · ends {date}": {
    fa: "{price} · در {date} پایان می‌یابد",
    ar: "{price} · ينتهي في {date}",
  },
  "{price} · renews {date}": {
    fa: "{price} · تمدید در {date}",
    ar: "{price} · يتجدد في {date}",
  },
  "Your plan is just for you. Stripe handles billing.": {
    fa: "طرح شما فقط برای خود شماست. صورت‌حساب با Stripe است.",
    ar: "خطتك لك وحدك. تتولى Stripe الفوترة.",
  },
  "This month": { fa: "این ماه", ar: "هذا الشهر" },
  "Usage resets {date}.": {
    fa: "مصرف در {date} از نو شروع می‌شود.",
    ar: "يُعاد ضبط الاستخدام في {date}.",
  },
  "Obvee minutes": { fa: "دقیقه‌های Obvee", ar: "دقائق Obvee" },
  "Obvee credits": { fa: "اعتبار Obvee", ar: "رصيد Obvee" },
  "{price} per {minutes} minutes. Used after your monthly minutes, and they never expire.":
    {
      fa: "{price} برای هر {minutes} دقیقه. پس از دقیقه‌های ماهانه استفاده می‌شود و هرگز منقضی نمی‌شود.",
      ar: "{price} لكل {minutes} دقائق. يُستخدم بعد دقائقك الشهرية، ولا تنتهي صلاحيته أبدًا.",
    },
  Balance: { fa: "موجودی", ar: "الرصيد" },
  "{minutes} min": { fa: "{minutes} دقیقه", ar: "{minutes} دقيقة" },
  "Credits are available on Pro and Ultra.": {
    fa: "اعتبار در طرح‌های Pro و Ultra در دسترس است.",
    ar: "الرصيد متاح في خطتي Pro وUltra.",
  },
  "{used} · Unlimited": { fa: "{used} · نامحدود", ar: "{used} · غير محدود" },
  "Not on your plan": { fa: "در طرح شما نیست", ar: "غير متاح في خطتك" },

  // Team
  "Couldn't send the invitation. Try again.": {
    fa: "دعوت‌نامه ارسال نشد. دوباره امتحان کنید.",
    ar: "تعذّر إرسال الدعوة. حاول مرة أخرى.",
  },
  "Inviting is free. Everyone who joins has their own plan.": {
    fa: "دعوت کردن رایگان است. هر کسی که بپیوندد طرح خودش را دارد.",
    ar: "الدعوة مجانية. لكل من ينضم خطته الخاصة.",
  },

  // Onboarding plan step
  "Flow dictation is free forever.": {
    fa: "دیکته با Flow برای همیشه رایگان است.",
    ar: "الإملاء مع Flow مجاني للأبد.",
  },
  "Your plan is just for you. Add meeting notes or Obvee whenever you want, and cancel any time.":
    {
      fa: "طرح شما فقط برای خود شماست. هر وقت خواستید یادداشت جلسه یا Obvee را اضافه کنید و هر زمان لغو کنید.",
      ar: "خطتك لك وحدك. أضف ملاحظات الاجتماعات أو Obvee متى شئت، وألغِ في أي وقت.",
    },
  "Change it any time.": {
    fa: "هر زمان می‌توانید آن را تغییر دهید.",
    ar: "غيّرها في أي وقت.",
  },
  "Free covers unlimited Flow dictation. Lite adds meeting notes, Pro adds Obvee, your voice assistant.":
    {
      fa: "طرح رایگان دیکته نامحدود با Flow را پوشش می‌دهد. Lite یادداشت جلسه را اضافه می‌کند و Pro دستیار صوتی شما، Obvee، را.",
      ar: "تشمل الخطة المجانية إملاءً غير محدود مع Flow. تضيف Lite ملاحظات الاجتماعات، وتضيف Pro مساعدك الصوتي Obvee.",
    },
  "Continue with Free": {
    fa: "ادامه با طرح رایگان",
    ar: "المتابعة بالخطة المجانية",
  },
});
