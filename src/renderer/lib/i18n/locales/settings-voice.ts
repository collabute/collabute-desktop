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
  "Say what you need. Obvee does it and tells you.": {
    fa: "بگویید چه می‌خواهید. Obvee انجامش می‌دهد و به شما خبر می‌دهد.",
    ar: "قل ما تحتاجه. ينجزه Obvee ويخبرك.",
  },
  "Change dictation": { fa: "تغییر دیکته", ar: "تغيير الإملاء" },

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
  "macOS Dictation also starts on {keys}": {
    fa: "دیکته‌ی macOS هم با {keys} شروع می‌شود",
    ar: "إملاء macOS يبدأ أيضًا عند {keys}",
  },
  "Both would start at once. In Keyboard settings, change the Dictation shortcut or turn Dictation off.":
    {
      fa: "هر دو با هم شروع می‌شوند. در تنظیمات صفحه‌کلید، میانبر دیکته را عوض کنید یا دیکته را خاموش کنید.",
      ar: "سيبدأ كلاهما في الوقت نفسه. في إعدادات لوحة المفاتيح، غيّر اختصار الإملاء أو أوقف الإملاء.",
    },
  // Obvee's shortcut
  "Obvee is off": { fa: "Obvee خاموش است", ar: "Obvee متوقف" },
  "Obvee has the same shortcut. Change one of them to use both.": {
    fa: "Obvee همین میان‌بر را دارد. یکی از آن‌ها را عوض کنید تا از هر دو استفاده کنید.",
    ar: "لدى Obvee الاختصار نفسه. غيّر أحدهما لاستخدام كليهما.",
  },
  "Obvee already uses that shortcut. Pick another one.": {
    fa: "Obvee از قبل از این میان‌بر استفاده می‌کند. میان‌بر دیگری انتخاب کنید.",
    ar: "يستخدم Obvee هذا الاختصار بالفعل. اختر اختصارًا آخر.",
  },
  "Dictation already uses that shortcut. Pick another one.": {
    fa: "دیکته از قبل از این میان‌بر استفاده می‌کند. میان‌بر دیگری انتخاب کنید.",
    ar: "يستخدم الإملاء هذا الاختصار بالفعل. اختر اختصارًا آخر.",
  },
  "Off while dictation uses {keys} too. Change Obvee’s shortcut or dictation’s to use both.":
    {
      fa: "تا وقتی دیکته هم از {keys} استفاده می‌کند خاموش است. میان‌بر Obvee یا دیکته را عوض کنید تا از هر دو استفاده کنید.",
      ar: "متوقف ما دام الإملاء يستخدم {keys} أيضًا. غيّر اختصار Obvee أو اختصار الإملاء لاستخدام كليهما.",
    },
  "Press {keys} and say what you need. Obvee does it and answers out loud.": {
    fa: "{keys} را بزنید و بگویید چه لازم دارید. Obvee انجامش می‌دهد و با صدای بلند جواب می‌دهد.",
    ar: "اضغط {keys} وقل ما تحتاجه. ينجزه Obvee ويجيبك بصوت عالٍ.",
  },
  "Obvee is off while it has the same shortcut as dictation. Change one of them in Settings.":
    {
      fa: "تا وقتی Obvee همان میان‌بر دیکته را دارد خاموش است. یکی از آن‌ها را در تنظیمات عوض کنید.",
      ar: "يتوقف Obvee ما دام اختصاره هو اختصار الإملاء نفسه. غيّر أحدهما من الإعدادات.",
    },
  "Press {keys} to talk to Obvee.": {
    fa: "برای صحبت با Obvee، {keys} را بزنید.",
    ar: "اضغط {keys} للتحدث إلى Obvee.",
  },
  "Press {keys} to talk to Obvee": {
    fa: "برای صحبت با Obvee، {keys} را بزنید",
    ar: "اضغط {keys} للتحدث إلى Obvee",
  },
  "Press {keys}.": { fa: "{keys} را بزنید.", ar: "اضغط {keys}." },
});
