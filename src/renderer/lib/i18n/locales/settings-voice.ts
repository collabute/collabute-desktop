import { defineTranslations } from "@shared/i18n/translate";

/** Settings regrouped for one person: Voice, Agents, Account. */
export default defineTranslations({
  // Sidebar groups and headlines
  "Voice and agents": { fa: "صدا و عامل‌ها", ar: "الصوت والوكلاء" },
  "Voice.": { fa: "صدا.", ar: "الصوت." },
  Agents: { fa: "عامل‌ها", ar: "الوكلاء" },
  "Agents.": { fa: "عامل‌ها.", ar: "الوكلاء." },
  "Hand off the work.": { fa: "کار را بسپارید.", ar: "سلِّم العمل." },
  Coding: { fa: "کدنویسی", ar: "البرمجة" },
  Browsers: { fa: "مرورگرها", ar: "المتصفحات" },
  Connections: { fa: "اتصال‌ها", ar: "الاتصالات" },
  "Plan.": { fa: "اشتراک.", ar: "الخطة." },
  "Pick what fits.": {
    fa: "هر کدام که به کارتان می‌آید.",
    ar: "اختر ما يناسبك.",
  },

  // Voice
  "Say what you need. Flow does it and tells you.": {
    fa: "بگویید چه می‌خواهید. Flow انجامش می‌دهد و به شما خبر می‌دهد.",
    ar: "قل ما تحتاجه. ينجزه Flow ويخبرك.",
  },
  "Change dictation": { fa: "تغییر دیکته", ar: "تغيير الإملاء" },
  "Talk to Flow is off": {
    fa: "صحبت با Flow خاموش است",
    ar: "التحدث إلى Flow متوقف",
  },

  // Agents
  "Coding in the cloud": {
    fa: "کدنویسی در فضای ابری",
    ar: "البرمجة في السحابة",
  },
  "When you hand a task off, Implement starts from these.": {
    fa: "وقتی کاری را می‌سپارید، Implement از این‌ها شروع می‌کند.",
    ar: "عندما تسلّم مهمة، يبدأ Implement من هذه.",
  },
  "Connect GitHub to pick a default repo, branch, and coding agent.": {
    fa: "GitHub را وصل کنید تا مخزن، شاخه و عامل کدنویسی پیش‌فرض را انتخاب کنید.",
    ar: "اربط GitHub لاختيار المستودع والفرع ووكيل البرمجة الافتراضي.",
  },
  "Open Apps": { fa: "باز کردن برنامه‌ها", ar: "فتح التطبيقات" },
  "On the web": { fa: "در وب", ar: "على الويب" },
  "Where Flow opens pages and fills forms for you.": {
    fa: "جایی که Flow برایتان صفحه باز می‌کند و فرم پر می‌کند.",
    ar: "حيث يفتح Flow الصفحات ويملأ النماذج نيابةً عنك.",
  },
  "Flow uses a ⌘ double-tap too. Reset dictation to get it back.": {
    fa: "Flow هم از دو بار زدن ⌘ استفاده می‌کند. برای برگرداندنش، میانبر دیکته را بازنشانی کنید.",
    ar: "يستخدم Flow أيضًا النقر المزدوج على ⌘. أعد ضبط الإملاء لاستعادته.",
  },
  "macOS Dictation also starts on {keys}": {
    fa: "دیکته‌ی macOS هم با {keys} شروع می‌شود",
    ar: "إملاء macOS يبدأ أيضًا عند {keys}",
  },
  "Both would start at once. In Keyboard settings, change the Dictation shortcut or turn Dictation off.":
    {
      fa: "هر دو با هم شروع می‌شوند. در تنظیمات صفحه‌کلید، میانبر دیکته را عوض کنید یا دیکته را خاموش کنید.",
      ar: "سيبدأ كلاهما في الوقت نفسه. في إعدادات لوحة المفاتيح، غيّر اختصار الإملاء أو أوقف الإملاء.",
    },
  "Off while dictation uses ⌘. Switch dictation back to ⌃ ⌃ to use a ⌘ double-tap for the agent.":
    {
      fa: "تا وقتی دیکته از ⌘ استفاده می‌کند خاموش است. دیکته را به ⌃ ⌃ برگردانید تا دو بار زدن ⌘ برای دستیار کار کند.",
      ar: "متوقف ما دام الإملاء يستخدم ⌘. أعد الإملاء إلى ⌃ ⌃ لاستخدام النقر المزدوج على ⌘ مع المساعد.",
    },
  // Windows voice
  "Hold Ctrl, Alt or Shift with that key. A bare letter would type instead of dictating.":
    {
      fa: "آن کلید را همراه Ctrl، Alt یا Shift بزنید. یک حرف تنها به‌جای دیکته تایپ می‌شود.",
      ar: "اضغط ذلك المفتاح مع Ctrl أو Alt أو Shift. الحرف وحده سيكتب بدل الإملاء.",
    },
  "The Windows key opens Start. Use Ctrl, Alt or Shift instead.": {
    fa: "کلید ویندوز منوی Start را باز می‌کند. به‌جای آن از Ctrl، Alt یا Shift استفاده کنید.",
    ar: "مفتاح Windows يفتح قائمة Start. استخدم Ctrl أو Alt أو Shift بدلًا منه.",
  },
  "Flow uses {keys} too. Reset dictation to get it back.": {
    fa: "Flow هم از {keys} استفاده می‌کند. برای برگرداندنش، دیکته را بازنشانی کنید.",
    ar: "يستخدم Flow أيضًا {keys}. أعد ضبط الإملاء لاستعادته.",
  },
  "AI removes filler words and fixes punctuation while you speak, so pasting stays instant. Off: only quick fixes on this PC.":
    {
      fa: "هوش مصنوعی هنگام صحبت، کلمه‌های اضافه را حذف و نشانه‌گذاری را درست می‌کند تا چسباندن فوری بماند. خاموش: فقط اصلاح‌های سریع روی همین رایانه.",
      ar: "يزيل الذكاء الاصطناعي الكلمات الحشوية ويصلح الترقيم أثناء حديثك، فيبقى اللصق فوريًا. عند الإيقاف: تصحيحات سريعة فقط على هذا الحاسوب.",
    },
  "You can always talk to Flow. When replies aren’t spoken, they show at the top of the screen.":
    {
      fa: "همیشه می‌توانید با Flow حرف بزنید. وقتی پاسخ‌ها گفته نشوند، بالای صفحه نمایش داده می‌شوند.",
      ar: "يمكنك دائمًا التحدث إلى Flow. عندما لا تُنطق الردود، تظهر أعلى الشاشة.",
    },
  "Never, on screen only": {
    fa: "هرگز، فقط روی صفحه",
    ar: "أبدًا، على الشاشة فقط",
  },
  "Off while dictation uses {keys}. Change the dictation shortcut to use {keys} for Flow.":
    {
      fa: "تا وقتی دیکته از {keys} استفاده می‌کند خاموش است. میان‌بر دیکته را عوض کنید تا {keys} برای Flow کار کند.",
      ar: "متوقف ما دام الإملاء يستخدم {keys}. غيّر اختصار الإملاء لاستخدام {keys} مع Flow.",
    },
  "Press {keys} and say what you need. Flow does it and answers out loud.": {
    fa: "{keys} را بزنید و بگویید چه می‌خواهید. Flow انجامش می‌دهد و با صدا پاسخ می‌دهد.",
    ar: "اضغط {keys} وقل ما تحتاجه. ينفّذه Flow ويجيب بصوت عالٍ.",
  },
  "Pro includes {minutes} Obvee minutes and {count} meetings a month for {price}. Press {keys} to talk to Obvee.":
    {
      fa: "Pro شامل {minutes} دقیقه Obvee و {count} جلسه در ماه با {price} است. برای حرف زدن با Obvee کلیدهای {keys} را بزنید.",
      ar: "تتضمن خطة Pro ‏{minutes} دقيقة من Obvee و{count} اجتماعًا شهريًا مقابل {price}. اضغط {keys} للتحدث إلى Obvee.",
    },
});
