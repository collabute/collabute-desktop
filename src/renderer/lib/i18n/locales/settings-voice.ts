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
  "Pro includes unlimited meetings and {minutes} Obvee minutes a month for {price}. Press {keys} to talk to Obvee.":
    {
      fa: "Pro شامل جلسه‌های نامحدود و {minutes} دقیقه Obvee در ماه با {price} است. برای حرف زدن با Obvee کلیدهای {keys} را بزنید.",
      ar: "تتضمن خطة Pro اجتماعات غير محدودة و{minutes} دقيقة من Obvee شهريًا مقابل {price}. اضغط {keys} للتحدث إلى Obvee.",
    },
  // Windows: a shortcut that couldn't be set up
  "Not working right now. See below.": {
    fa: "الان کار نمی‌کند. پایین‌تر را ببینید.",
    ar: "لا يعمل الآن. انظر أدناه.",
  },
  "The dictation shortcut isn’t working": {
    fa: "میان‌بر دیکته کار نمی‌کند",
    ar: "اختصار الإملاء لا يعمل",
  },
  "Collabute couldn’t start its keyboard listener on this PC, so double-tapping {key} won’t start dictation. Choose a key combination with Change instead, or quit Collabute from the tray icon and open it again.":
    {
      fa: "Collabute نتوانست شنونده صفحه‌کلید را روی این رایانه راه بیندازد، پس دو بار زدن {key} دیکته را شروع نمی‌کند. به‌جای آن با «تغییر» یک ترکیب کلید انتخاب کنید، یا Collabute را از نماد سینی سیستم ببندید و دوباره باز کنید.",
      ar: "لم يتمكن Collabute من تشغيل مستمع لوحة المفاتيح على هذا الحاسوب، لذا لن يبدأ النقر المزدوج على {key} الإملاء. اختر تركيبة مفاتيح عبر «تغيير» بدلًا من ذلك، أو أغلق Collabute من أيقونة شريط النظام وافتحه من جديد.",
    },
  "Another app is using {keys}, so it won’t start dictation. Choose a different shortcut with Change.":
    {
      fa: "برنامه دیگری از {keys} استفاده می‌کند، پس دیکته را شروع نمی‌کند. با «تغییر» میان‌بر دیگری انتخاب کنید.",
      ar: "يستخدم تطبيق آخر {keys}، لذا لن يبدأ الإملاء. اختر اختصارًا آخر عبر «تغيير».",
    },
  "The Talk to Flow shortcut isn’t working": {
    fa: "میان‌بر صحبت با Flow کار نمی‌کند",
    ar: "اختصار التحدث إلى Flow لا يعمل",
  },
  "Another app is using {keys}, so pressing it won’t reach Flow. Use the Talk to Flow button on the home screen. To get the shortcut back, close the other app, then quit Collabute from the tray icon and open it again.":
    {
      fa: "برنامه دیگری از {keys} استفاده می‌کند، پس زدن آن به Flow نمی‌رسد. از دکمه «صحبت با Flow» در صفحه اصلی استفاده کنید. برای برگرداندن میان‌بر، آن برنامه را ببندید، سپس Collabute را از نماد سینی سیستم ببندید و دوباره باز کنید.",
      ar: "يستخدم تطبيق آخر {keys}، لذا لن يصل الضغط عليه إلى Flow. استخدم زر «التحدث إلى Flow» في الشاشة الرئيسية. لاستعادة الاختصار، أغلق التطبيق الآخر، ثم أغلق Collabute من أيقونة شريط النظام وافتحه من جديد.",
    },
  "The dictation shortcut isn’t working. You can change it in Settings after setup.":
    {
      fa: "میانبر دیکته کار نمی‌کند. بعد از راه‌اندازی می‌توانید آن را در تنظیمات عوض کنید.",
      ar: "اختصار الإملاء لا يعمل. يمكنك تغييره من الإعدادات بعد الانتهاء من الإعداد.",
    },
  "The dictation shortcut isn’t working. Open Settings › Dictation.": {
    fa: "میان‌بر دیکته کار نمی‌کند. تنظیمات › دیکته را باز کنید.",
    ar: "اختصار الإملاء لا يعمل. افتح الإعدادات › الإملاء.",
  },
  "The Flow shortcut isn’t working. Use Talk to Flow on the home screen.": {
    fa: "میان‌بر Flow کار نمی‌کند. از «صحبت با Flow» در صفحه اصلی استفاده کنید.",
    ar: "اختصار Flow لا يعمل. استخدم «التحدث إلى Flow» في الشاشة الرئيسية.",
  },
  "The Flow shortcut isn’t working. Click Talk to Flow instead.": {
    fa: "میان‌بر Flow کار نمی‌کند. به‌جای آن روی «صحبت با Flow» کلیک کنید.",
    ar: "اختصار Flow لا يعمل. انقر على «التحدث إلى Flow» بدلًا من ذلك.",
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

  "You can always talk to Obvee. When replies aren’t spoken, they show at the top of the screen.": {
    fa: "همیشه می‌توانید با Obvee حرف بزنید. وقتی پاسخ‌ها گفته نشوند، بالای صفحه نمایش داده می‌شوند.",
    ar: "يمكنك دائمًا التحدث إلى Obvee. عندما لا تُنطق الردود، تظهر أعلى الشاشة.",
  },
  "The Obvee shortcut isn’t working. Use Talk to Obvee on the home screen.": {
    fa: "میان‌بر Obvee کار نمی‌کند. از «صحبت با Obvee» در صفحه اصلی استفاده کنید.",
    ar: "اختصار Obvee لا يعمل. استخدم «التحدث إلى Obvee» في الشاشة الرئيسية.",
  },
  "The Obvee shortcut isn’t working. Click Talk to Obvee instead.": {
    fa: "میان‌بر Obvee کار نمی‌کند. به‌جای آن روی «صحبت با Obvee» کلیک کنید.",
    ar: "اختصار Obvee لا يعمل. انقر على «التحدث إلى Obvee» بدلًا من ذلك.",
  },
  "The Talk to Obvee shortcut isn’t working": {
    fa: "میان‌بر صحبت با Obvee کار نمی‌کند",
    ar: "اختصار التحدث إلى Obvee لا يعمل",
  },
  "Another app is using {keys}, so pressing it won’t reach Obvee. Use the Talk to Obvee button on the home screen. To get the shortcut back, close the other app, then quit Collabute from the tray icon and open it again.": {
    fa: "برنامه دیگری از {keys} استفاده می‌کند، پس زدن آن به Obvee نمی‌رسد. از دکمه «صحبت با Obvee» در صفحه اصلی استفاده کنید. برای برگرداندن میان‌بر، آن برنامه را ببندید، سپس Collabute را از نماد سینی سیستم ببندید و دوباره باز کنید.",
    ar: "يستخدم تطبيق آخر {keys}، لذا لن يصل الضغط عليه إلى Obvee. استخدم زر «التحدث إلى Obvee» في الشاشة الرئيسية. لاستعادة الاختصار، أغلق التطبيق الآخر، ثم أغلق Collabute من أيقونة شريط النظام وافتحه من جديد.",
  },
  "Obvee uses {keys} too. Change the dictation shortcut to get it back.": {
    fa: "Obvee هم از {keys} استفاده می‌کند. برای برگرداندنش، میان‌بر دیکته را عوض کنید.",
    ar: "يستخدم Obvee أيضًا {keys}. غيّر اختصار الإملاء لاستعادته.",
  },
});
