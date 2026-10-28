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
});
