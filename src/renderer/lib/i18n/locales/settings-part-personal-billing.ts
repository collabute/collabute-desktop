import { defineTranslations } from "@shared/i18n/translate";

/**
 * Per-user plans (personal_v2): Settings › Billing, the paywall, plan cards,
 * the sidebar card and the onboarding plan step. Flow, Obvee, Pro and
 * Enterprise are product names and stay as they are.
 */
export default defineTranslations({
  // Plan cards and prices
  "{price}/month": { fa: "{price} در ماه", ar: "{price} شهريًا" },
  "/month": { fa: "/ماه", ar: "/شهر" },
  Custom: { fa: "سفارشی", ar: "مخصّص" },
  "Contact us": { fa: "تماس با ما", ar: "تواصل معنا" },
  Pro: { fa: "Pro", ar: "Pro" },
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
  "Try Pro for {offer}": {
    fa: "Pro را با {offer} امتحان کنید",
    ar: "جرّب Pro مقابل {offer}",
  },
  "Resubscribe to Pro": {
    fa: "اشتراک مجدد در Pro",
    ar: "إعادة الاشتراك في Pro",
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
  "Everything in Pro": {
    fa: "همه امکانات طرح Pro",
    ar: "كل ما في خطة Pro",
  },
  "Custom Obvee & usage limits": {
    fa: "سقف سفارشی Obvee و مصرف",
    ar: "حدود مخصّصة لـ Obvee والاستخدام",
  },
  "Dedicated support & security review": {
    fa: "پشتیبانی اختصاصی و بررسی امنیتی",
    ar: "دعم مخصّص ومراجعة أمنية",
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
  "Meeting notes are on Pro.": {
    fa: "یادداشت جلسه‌ها در طرح Pro است.",
    ar: "ملاحظات الاجتماعات متاحة في خطة Pro.",
  },
  "Every meeting, written up.": {
    fa: "هر جلسه، مکتوب.",
    ar: "كل اجتماع، مكتوبًا.",
  },
  "Pro includes unlimited meetings and {minutes} Obvee minutes a month for {price}. Flow dictation stays free on every plan.":
    {
      fa: "Pro شامل جلسه‌های نامحدود و {minutes} دقیقه Obvee در ماه با {price} است. دیکته با Flow در همه طرح‌ها رایگان می‌ماند.",
      ar: "تتضمن خطة Pro اجتماعات غير محدودة و{minutes} دقيقة من Obvee شهريًا مقابل {price}. يبقى الإملاء مع Flow مجانيًا في كل الخطط.",
    },
  Obvee: { fa: "Obvee", ar: "Obvee" },
  "Meetings and Obvee are on Pro.": {
    fa: "جلسه‌ها و Obvee در طرح Pro هستند.",
    ar: "الاجتماعات وObvee متاحان في خطة Pro.",
  },
  "Unlimited meetings, plus Obvee.": {
    fa: "جلسه‌های نامحدود، همراه با Obvee.",
    ar: "اجتماعات غير محدودة، بالإضافة إلى Obvee.",
  },
  "Pro includes unlimited meetings and {minutes} Obvee minutes a month for {price}. Double-tap ⌘ to talk to Obvee.":
    {
      fa: "Pro شامل جلسه‌های نامحدود و {minutes} دقیقه Obvee در ماه با {price} است. برای صحبت با Obvee دو بار ⌘ را بزنید.",
      ar: "تتضمن خطة Pro اجتماعات غير محدودة و{minutes} دقيقة من Obvee شهريًا مقابل {price}. انقر ⌘ مرتين للتحدث إلى Obvee.",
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
  "Top up any time.": {
    fa: "هر زمان خواستید شارژ کنید.",
    ar: "اشحن رصيدك في أي وقت.",
  },
  "Upgrade to keep going.": {
    fa: "برای ادامه، طرح خود را ارتقا دهید.",
    ar: "قم بالترقية للمتابعة.",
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
  "Credits are available on Pro.": {
    fa: "اعتبار در طرح Pro در دسترس است.",
    ar: "الرصيد متاح في خطة Pro.",
  },
  "{used} · Unlimited": { fa: "{used} · نامحدود", ar: "{used} · غير محدود" },
  "Not on your plan": { fa: "در طرح شما نیست", ar: "غير متاح في خطتك" },

  // Lite plan retirement & migration notice
  "Lite plan retired": {
    fa: "طرح Lite بازنشسته شد",
    ar: "تم إيقاف خطة Lite",
  },
  "The Lite plan has been retired": {
    fa: "طرح Lite بازنشسته شده است",
    ar: "تم إيقاف خطة Lite",
  },
  "Your account was moved to Free, so Flow dictation stays free and unlimited. Resubscribe to Pro ({price}) for unlimited meetings and Obvee.":
    {
      fa: "حساب شما به طرح رایگان منتقل شد، بنابراین دیکته با Flow همچنان رایگان و نامحدود می‌ماند. برای جلسه‌های نامحدود و Obvee دوباره مشترک Pro ({price}) شوید.",
      ar: "تم نقل حسابك إلى الخطة المجانية، لذا يبقى الإملاء مع Flow مجانيًا وغير محدود. أعد الاشتراك في Pro ({price}) للحصول على اجتماعات غير محدودة وObvee.",
    },
  "Your Lite plan was retired and your account moved to Free (Flow stays free and unlimited). Resubscribe to Pro ({price}) for unlimited meetings and Obvee.":
    {
      fa: "طرح Lite شما بازنشسته شد و حسابتان به طرح رایگان منتقل شد (Flow همچنان رایگان و نامحدود می‌ماند). برای جلسه‌های نامحدود و Obvee دوباره مشترک Pro ({price}) شوید.",
      ar: "تم إيقاف خطة Lite الخاصة بك ونقل حسابك إلى الخطة المجانية (يبقى Flow مجانيًا وغير محدود). أعد الاشتراك في Pro ({price}) للحصول على اجتماعات غير محدودة وObvee.",
    },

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
  "Free covers unlimited Flow dictation. Pro adds unlimited meeting notes and Obvee, your voice assistant.":
    {
      fa: "طرح رایگان دیکته نامحدود با Flow را پوشش می‌دهد. Pro یادداشت جلسه نامحدود و دستیار صوتی شما، Obvee، را اضافه می‌کند.",
      ar: "تشمل الخطة المجانية إملاءً غير محدود مع Flow. وتضيف خطة Pro ملاحظات اجتماعات غير محدودة ومساعدك الصوتي Obvee.",
    },
  "Continue with Free": {
    fa: "ادامه با طرح رایگان",
    ar: "المتابعة بالخطة المجانية",
  },
});
