import { defineTranslations } from "@shared/i18n/translate";

/** Setup's welcome tour (Meetings, Flow, Obvee) and the Obvee step. */
export default defineTranslations({
  Welcome: { fa: "خوش آمدید", ar: "مرحبًا" },
  "Welcome slides": { fa: "اسلایدهای خوش‌آمد", ar: "شرائح الترحيب" },
  "{index} of {count}": { fa: "{index} از {count}", ar: "{index} من {count}" },
  "Skip intro": { fa: "رد شدن از معرفی", ar: "تخطي المقدمة" },
  "Set it up": { fa: "راه‌اندازی", ar: "ابدأ الإعداد" },
  "Every meeting,": { fa: "هر جلسه،", ar: "كل اجتماع،" },
  "written down.": { fa: "مکتوب.", ar: "مكتوب." },
  "Collabute records and transcribes your calls, then writes the summary and the action items, so you can stay in the conversation.":
    {
      fa: "Collabute تماس‌هایتان را ضبط و رونویسی می‌کند، بعد خلاصه و کارهای بعدی را می‌نویسد تا شما در گفتگو بمانید.",
      ar: "يسجّل Collabute مكالماتك ويحوّلها إلى نص، ثم يكتب الملخص والمهام، لتبقى منشغلًا بالحديث.",
    },
  "Flow · dictation": { fa: "Flow · دیکته", ar: "Flow · الإملاء" },
  "Talk instead": { fa: "به‌جای تایپ،", ar: "تحدّث" },
  "of typing.": { fa: "حرف بزنید.", ar: "بدل الكتابة." },
  "Double-tap {keys} in any app and say it. Flow cleans it up and types it where your cursor is: Slack, Mail, your editor.":
    {
      fa: "در هر برنامه‌ای {keys} را دو بار بزنید و بگویید. Flow آن را مرتب می‌کند و همان‌جا که مکان‌نما هست تایپ می‌کند: Slack، Mail، ویرایشگرتان.",
      ar: "انقر {keys} مرتين في أي تطبيق وقلها. ينظّفها Flow ويكتبها حيث يوجد المؤشر: Slack أو Mail أو محررك.",
    },
  "Press {keys} in any app and say it. Flow cleans it up and types it where your cursor is: Slack, Mail, your editor.":
    {
      fa: "در هر برنامه‌ای {keys} را بزنید و بگویید. Flow آن را مرتب می‌کند و همان‌جا که مکان‌نما هست تایپ می‌کند: Slack، Mail، ویرایشگرتان.",
      ar: "اضغط {keys} في أي تطبيق وقلها. ينظّفها Flow ويكتبها حيث يوجد المؤشر: Slack أو Mail أو محررك.",
    },
  "Obvee · voice assistant": {
    fa: "Obvee · دستیار صوتی",
    ar: "Obvee · المساعد الصوتي",
  },
  "Ask, and it": { fa: "بخواهید،", ar: "اطلب،" },
  "gets done.": { fa: "انجام می‌شود.", ar: "فيُنجَز." },
  "Double-tap {keys} and ask out loud. Obvee drafts the email, files the ticket, checks your calendar, and tells you when it’s done.":
    {
      fa: "{keys} را دو بار بزنید و بلند بخواهید. Obvee ایمیل را پیش‌نویس می‌کند، تیکت را ثبت می‌کند، تقویمتان را می‌بیند و وقتی تمام شد خبرتان می‌کند.",
      ar: "انقر {keys} مرتين واطلب بصوت عالٍ. يكتب Obvee مسودة البريد، ويفتح التذكرة، ويتحقق من تقويمك، ويخبرك حين ينتهي.",
    },
  "Press {keys} and ask out loud. Obvee drafts the email, files the ticket, checks your calendar, and tells you when it’s done.":
    {
      fa: "{keys} را بزنید و بلند بخواهید. Obvee ایمیل را پیش‌نویس می‌کند، تیکت را ثبت می‌کند، تقویمتان را می‌بیند و وقتی تمام شد خبرتان می‌کند.",
      ar: "اضغط {keys} واطلب بصوت عالٍ. يكتب Obvee مسودة البريد، ويفتح التذكرة، ويتحقق من تقويمك، ويخبرك حين ينتهي.",
    },

  // Previews on the scene
  "Recording · Weekly sync": {
    fa: "در حال ضبط · جلسه‌ی هفتگی",
    ar: "جارٍ التسجيل · الاجتماع الأسبوعي",
  },
  "Let’s ship the beta on Friday if QA signs off.": {
    fa: "اگر QA تأیید کند، نسخه‌ی بتا را جمعه منتشر کنیم.",
    ar: "لنطلق النسخة التجريبية يوم الجمعة إذا وافق فريق الجودة.",
  },
  "I’ll take the release notes.": {
    fa: "یادداشت‌های انتشار با من.",
    ar: "سأتولى ملاحظات الإصدار.",
  },
  "Action item": { fa: "کار بعدی", ar: "مهمة" },
  "Sam: release notes by Thursday": {
    fa: "Sam: یادداشت‌های انتشار تا پنجشنبه",
    ar: "Sam: ملاحظات الإصدار قبل الخميس",
  },
  "Slack · #design": { fa: "Slack · ‎#design", ar: "Slack · ‎#design" },
  "Looks great, let’s move the launch to Thursday so QA has a day.": {
    fa: "عالی است، انتشار را به پنجشنبه ببریم تا QA یک روز وقت داشته باشد.",
    ar: "يبدو رائعًا، لننقل الإطلاق إلى الخميس ليحظى فريق الجودة بيوم.",
  },
  "Flow is typing what you say": {
    fa: "Flow دارد حرف‌هایتان را تایپ می‌کند",
    ar: "يكتب Flow ما تقوله",
  },
  "“Drafted the reply to Sam and moved your 3pm. Want me to send it?”": {
    fa: "«پاسخ Sam را پیش‌نویس کردم و جلسه‌ی ساعت ۳ را جابه‌جا کردم. بفرستمش؟»",
    ar: "«كتبت مسودة الرد على Sam ونقلت اجتماع الثالثة. هل أرسله؟»",
  },
  "Show me": { fa: "نشانم بده", ar: "أرني" },

  // Obvee step
  "Obvee comes with Pro.": {
    fa: "Obvee همراه با Pro است.",
    ar: "Obvee متاح مع Pro.",
  },
  "Flow types what you say, free. Obvee does what you ask, then answers out loud. Try Pro to meet it now.":
    {
      fa: "Flow آنچه می‌گویید را رایگان تایپ می‌کند. Obvee کاری را که می‌خواهید انجام می‌دهد و با صدا جواب می‌دهد. Pro را امتحان کنید تا همین حالا با آن آشنا شوید.",
      ar: "يكتب Flow ما تقوله مجانًا. ينفّذ Obvee ما تطلبه ثم يجيب بصوت مسموع. جرّب Pro لتتعرّف عليه الآن.",
    },
  "Flow types what you say, free. Obvee does what you ask, then answers out loud. Upgrade to Pro to meet it.":
    {
      fa: "Flow آنچه می‌گویید را رایگان تایپ می‌کند. Obvee کاری را که می‌خواهید انجام می‌دهد و با صدا جواب می‌دهد. برای آشنایی با آن به Pro ارتقا دهید.",
      ar: "يكتب Flow ما تقوله مجانًا. ينفّذ Obvee ما تطلبه ثم يجيب بصوت مسموع. رقِّ إلى Pro لتتعرّف عليه.",
    },
  "Start Pro trial": { fa: "شروع دوره آزمایشی Pro", ar: "ابدأ تجربة Pro" },
  "Upgrade to Pro": { fa: "ارتقا به Pro", ar: "الترقية إلى Pro" },
  "Get Pro": { fa: "دریافت Pro", ar: "احصل على Pro" },
  "Now meet Obvee.": {
    fa: "حالا با Obvee آشنا شوید.",
    ar: "والآن تعرّف على Obvee.",
  },
  "Double-tap {keys} and ask.": {
    fa: "{keys} را دو بار بزنید و بخواهید.",
    ar: "انقر {keys} مرتين واطلب.",
  },
  "Press {keys} and ask.": {
    fa: "{keys} را بزنید و بخواهید.",
    ar: "اضغط {keys} واطلب.",
  },
  "Flow types what you say. Obvee does what you ask, then answers out loud. It works from any app.":
    {
      fa: "Flow حرف‌هایتان را تایپ می‌کند. Obvee کاری را که می‌خواهید انجام می‌دهد و با صدای بلند جواب می‌دهد. از هر برنامه‌ای کار می‌کند.",
      ar: "يكتب Flow ما تقوله. وينجز Obvee ما تطلبه ثم يجيب بصوت عالٍ. يعمل من أي تطبيق.",
    },
  "Try one": { fa: "یکی را امتحان کنید", ar: "جرّب واحدًا" },
  "That’s all it takes.": { fa: "همین کافی است.", ar: "هذا كل ما في الأمر." },
  "Ask the same way from any app. Longer jobs keep running on Home while you work.":
    {
      fa: "از هر برنامه‌ای همین‌طور بخواهید. کارهای طولانی‌تر در خانه ادامه پیدا می‌کنند و شما کارتان را می‌کنید.",
      ar: "اطلب بالطريقة نفسها من أي تطبيق. تستمر المهام الأطول في الصفحة الرئيسية بينما تعمل.",
    },
  "It answers at the top of your screen.": {
    fa: "بالای صفحه‌تان جواب می‌دهد.",
    ar: "يجيب في أعلى شاشتك.",
  },
  "Where it answers": { fa: "کجا جواب می‌دهد", ar: "أين يجيب" },
  "“Obvee shows up at the top of your screen, in any app.”": {
    fa: "«Obvee بالای صفحه‌تان ظاهر می‌شود، در هر برنامه‌ای.»",
    ar: "«يظهر Obvee في أعلى شاشتك، في أي تطبيق.»",
  },
  "“You’ve got three meetings today. The next one is at 2.”": {
    fa: "«امروز سه جلسه دارید. بعدی ساعت ۲ است.»",
    ar: "«لديك ثلاثة اجتماعات اليوم. التالي في الثانية.»",
  },

  // 2027.18 feature intro
  "Meet Obvee": { fa: "با Obvee آشنا شوید", ar: "تعرّف على Obvee" },
  "Your voice assistant has a name, and a shortcut you pick.": {
    fa: "دستیار صوتی‌تان حالا یک نام دارد و میان‌بری که خودتان انتخاب می‌کنید.",
    ar: "لمساعدك الصوتي الآن اسم، واختصار تختاره بنفسك.",
  },
  "Ask Obvee": { fa: "از Obvee بخواهید", ar: "اطلب من Obvee" },
  "Double-tap ⌘, ask out loud, and it gets it done.": {
    fa: "⌘ را دو بار بزنید، بلند بخواهید، و انجامش می‌دهد.",
    ar: "انقر ⌘ مرتين، واطلب بصوت عالٍ، فينجزه.",
  },
  "Your own shortcut": { fa: "میان‌بر خودتان", ar: "اختصارك الخاص" },
  "Pick any double-tap or key combination in Settings › Voice.": {
    fa: "هر دو بار زدن یا ترکیب کلیدی را در تنظیمات › صدا انتخاب کنید.",
    ar: "اختر أي نقر مزدوج أو تركيبة مفاتيح من الإعدادات › الصوت.",
  },
  "A tour for new teammates": {
    fa: "معرفی برای هم‌تیمی‌های تازه",
    ar: "جولة لزملاء الفريق الجدد",
  },
  "Setup explains meetings, Flow and Obvee, then lets them try Obvee.": {
    fa: "راه‌اندازی، جلسه‌ها، Flow و Obvee را توضیح می‌دهد و بعد امتحان Obvee را ممکن می‌کند.",
    ar: "يشرح الإعداد الاجتماعات وFlow وObvee، ثم يتيح لهم تجربة Obvee.",
  },
});
