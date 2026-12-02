import { defineTranslations } from "@shared/i18n/translate";

/**
 * "Your 2026 in Collabute": the story, its share posters, Home's banner and Settings' entry.
 * `*words*` marks the one emphasised phrase of a headline; move the stars with the phrase.
 */
export default defineTranslations({
  // Player
  "Your 2026 in Collabute": {
    fa: "۲۰۲۶ شما در Collabute",
    ar: "عامك 2026 في Collabute",
  },
  "Your 2026 in *Collabute*": {
    fa: "۲۰۲۶ شما در *Collabute*",
    ar: "عامك 2026 في *Collabute*",
  },
  "Your 2026": { fa: "۲۰۲۶ شما", ar: "عامك 2026" },
  "Your 2026 · {current}/{total}": {
    fa: "۲۰۲۶ شما · {current}/{total}",
    ar: "عامك 2026 · {current}/{total}",
  },
  "Chapter {current} of {total}": {
    fa: "بخش {current} از {total}",
    ar: "الفصل {current} من {total}",
  },
  "Chapter {current}": { fa: "بخش {current}", ar: "الفصل {current}" },
  "Saved.": { fa: "ذخیره شد.", ar: "تم الحفظ." },
  "Couldn't make the image. Try again.": {
    fa: "ساختن تصویر ممکن نشد. دوباره امتحان کنید.",
    ar: "تعذّر إنشاء الصورة. حاول مرة أخرى.",
  },

  // Opening
  "Your year, *played back.*": {
    fa: "سال شما، *دوباره پخش می‌شود.*",
    ar: "عامك، *يُعاد عرضه.*",
  },
  "{meetings} meetings, {people} people and {words} words spoken to your Mac.":
    {
      fa: "{meetings} جلسه، {people} نفر و {words} کلمه که به مک خود گفتید.",
      ar: "{meetings} اجتماعًا و{people} شخصًا و{words} كلمة قلتها لجهاز Mac.",
    },
  "{meetings} meetings and {people} people.": {
    fa: "{meetings} جلسه و {people} نفر.",
    ar: "{meetings} اجتماعًا و{people} شخصًا.",
  },
  "{meetings} meetings and {words} words spoken to your Mac.": {
    fa: "{meetings} جلسه و {words} کلمه که به مک خود گفتید.",
    ar: "{meetings} اجتماعًا و{words} كلمة قلتها لجهاز Mac.",
  },
  "{meetings} meetings.": { fa: "{meetings} جلسه.", ar: "{meetings} اجتماعًا." },
  "{words} words spoken to your Mac.": {
    fa: "{words} کلمه که به مک خود گفتید.",
    ar: "{words} كلمة قلتها لجهاز Mac.",
  },
  "This is 2026, {name}.": {
    fa: "این ۲۰۲۶ شماست، {name}.",
    ar: "هذا عامك 2026 يا {name}.",
  },
  "This is your 2026.": { fa: "این ۲۰۲۶ شماست.", ar: "هذا عامك 2026." },
  Begin: { fa: "شروع", ar: "ابدأ" },
  "Skip to the end": { fa: "رفتن به پایان", ar: "انتقل إلى النهاية" },

  // Hours
  meetings: { fa: "جلسه", ar: "اجتماعات" },
  "average length": { fa: "میانگین مدت", ar: "متوسط المدة" },
  workdays: { fa: "روز کاری", ar: "أيام عمل" },
  "{hours} hours *in the room.*": {
    fa: "{hours} ساعت *در جلسه.*",
    ar: "{hours} ساعة *في الاجتماعات.*",
  },
  "That's {workdays} full workdays across {meetings} meetings. The average one ran {minutes} minutes.":
    {
      fa: "یعنی {workdays} روز کاری کامل در {meetings} جلسه. هر جلسه به‌طور میانگین {minutes} دقیقه طول کشید.",
      ar: "أي {workdays} يوم عمل كامل عبر {meetings} اجتماعًا. استمر الاجتماع في المتوسط {minutes} دقيقة.",
    },
  "{meetings} meetings. The average one ran {minutes} minutes.": {
    fa: "{meetings} جلسه. هر جلسه به‌طور میانگین {minutes} دقیقه طول کشید.",
    ar: "{meetings} اجتماعًا. استمر الاجتماع في المتوسط {minutes} دقيقة.",
  },

  // Peak
  "Your year had *a peak.*": {
    fa: "سال شما *یک اوج* داشت.",
    ar: "كان لعامك *ذروة.*",
  },
  "{month}, with {count} meetings.": {
    fa: "{month}، با {count} جلسه.",
    ar: "{month}، بـ{count} اجتماعًا.",
  },
  "Your busiest hour of the week was {weekday} at {time}.": {
    fa: "شلوغ‌ترین ساعت هفتهٔ شما {weekday} ساعت {time} بود.",
    ar: "كانت أكثر ساعات أسبوعك انشغالًا يوم {weekday} عند {time}.",
  },
  "{month} · {count} meetings": {
    fa: "{month} · {count} جلسه",
    ar: "{month} · {count} اجتماعًا",
  },

  // Longest
  "{duration}. Your *longest* meeting.": {
    fa: "{duration}. *طولانی‌ترین* جلسهٔ شما.",
    ar: "{duration}. *أطول* اجتماعاتك.",
  },
  "Your busiest day was {date}, with {count} meetings.": {
    fa: "شلوغ‌ترین روز شما {date} بود، با {count} جلسه.",
    ar: "كان أكثر أيامك انشغالًا {date}، بـ{count} اجتماعات.",
  },
  "Show the title": { fa: "نمایش عنوان", ar: "إظهار العنوان" },

  // People
  "The people who *shaped* your year.": {
    fa: "کسانی که سال شما را *شکل دادند.*",
    ar: "الأشخاص الذين *صنعوا* عامك.",
  },
  "You spent {hours} hours with {name}, more than anyone else.": {
    fa: "{hours} ساعت با {name} گذراندید، بیشتر از هر کس دیگری.",
    ar: "قضيت {hours} ساعة مع {name}، أكثر من أي شخص آخر.",
  },
  "You spent {minutes} minutes with {name}, more than anyone else.": {
    fa: "{minutes} دقیقه با {name} گذراندید، بیشتر از هر کس دیگری.",
    ar: "قضيت {minutes} دقيقة مع {name}، أكثر من أي شخص آخر.",
  },
  "Top people": { fa: "افراد برتر", ar: "أبرز الأشخاص" },
  "meetings · hours together": {
    fa: "جلسه · ساعت با هم",
    ar: "اجتماعات · ساعات معًا",
  },
  "{meetings} · {hours} h": {
    fa: "{meetings} · {hours} ساعت",
    ar: "{meetings} · {hours} س",
  },

  // New people
  "{people} people. *{count}* of them new.": {
    fa: "{people} نفر. *{count}* نفرشان تازه.",
    ar: "{people} شخصًا. *{count}* منهم جدد.",
  },
  "You met someone new about every {count} workdays.": {
    fa: "تقریباً هر {count} روز کاری با فردی تازه آشنا شدید.",
    ar: "تعرّفت إلى شخص جديد كل {count} أيام عمل تقريبًا.",
  },
  "You met someone new almost every workday.": {
    fa: "تقریباً هر روز کاری با فردی تازه آشنا شدید.",
    ar: "تعرّفت إلى شخص جديد في كل يوم عمل تقريبًا.",
  },
  "New in 2026": { fa: "تازه در ۲۰۲۶", ar: "جدد في 2026" },
  "Met before": { fa: "آشنای قبلی", ar: "التقيتهم من قبل" },

  // Talk time
  "You *listened* more than you spoke.": {
    fa: "بیشتر *گوش دادید* تا حرف بزنید.",
    ar: "*استمعت* أكثر مما تحدثت.",
  },
  "You *led* the conversation.": {
    fa: "شما گفت‌وگو را *پیش بردید.*",
    ar: "*قُدت* الحديث.",
  },
  "You spoke {percent} of the time, about {minutes} minutes a meeting. That makes you {persona}.":
    {
      fa: "{percent} از زمان را شما حرف زدید، حدود {minutes} دقیقه در هر جلسه. پس شما {persona} هستید.",
      ar: "تحدثت {percent} من الوقت، نحو {minutes} دقيقة في كل اجتماع. هذا يجعلك {persona}.",
    },
  "Your year in meetings": { fa: "سال شما در جلسه‌ها", ar: "عامك في الاجتماعات" },
  "You {percent}": { fa: "شما {percent}", ar: "أنت {percent}" },
  "Everyone else {percent}": { fa: "بقیه {percent}", ar: "الآخرون {percent}" },
  Listener: { fa: "شنونده", ar: "مستمع" },
  Collaborator: { fa: "همراه", ar: "متعاون" },
  Driver: { fa: "پیشران", ar: "قائد" },
  "The Listener": { fa: "شنونده", ar: "المستمع" },
  "The Collaborator": { fa: "همراه", ar: "المتعاون" },
  "The Driver": { fa: "پیشران", ar: "القائد" },

  // Action items
  "{count} things *followed through.*": {
    fa: "{count} کار *به سرانجام رسید.*",
    ar: "{count} مهمة *أُنجزت.*",
  },
  "About {rate} action items from every meeting, written down so you didn't have to.":
    {
      fa: "حدود {rate} کار از هر جلسه، یادداشت‌شده تا شما مجبور نباشید.",
      ar: "نحو {rate} مهام من كل اجتماع، دُوّنت حتى لا تضطر لذلك.",
    },
  "Written down so you didn't have to.": {
    fa: "یادداشت‌شده تا شما مجبور نباشید.",
    ar: "دُوّنت حتى لا تضطر لذلك.",
  },
  "A few from this year": {
    fa: "چند نمونه از امسال",
    ar: "بعض منها هذا العام",
  },
  "{count} in total": { fa: "{count} در مجموع", ar: "{count} إجمالًا" },

  // Flow
  "{count} words. *No typing.*": {
    fa: "{count} کلمه. *بدون تایپ.*",
    ar: "{count} كلمة. *بلا كتابة.*",
  },
  "About {hours} hours you didn't spend at the keyboard.": {
    fa: "حدود {hours} ساعت که پشت صفحه‌کلید نگذراندید.",
    ar: "نحو {hours} ساعة لم تقضها أمام لوحة المفاتيح.",
  },
  "About {minutes} minutes you didn't spend at the keyboard.": {
    fa: "حدود {minutes} دقیقه که پشت صفحه‌کلید نگذراندید.",
    ar: "نحو {minutes} دقيقة لم تقضها أمام لوحة المفاتيح.",
  },
  "words a minute": { fa: "کلمه در دقیقه", ar: "كلمة في الدقيقة" },
  "faster than other users": {
    fa: "سریع‌تر از کاربران دیگر",
    ar: "أسرع من المستخدمين الآخرين",
  },
  "Every week of your year with Flow": {
    fa: "هر هفته از سال شما با Flow",
    ar: "كل أسبوع من عامك مع Flow",
  },

  // Streak
  "{count} days *in a row.*": {
    fa: "{count} روز *پیاپی.*",
    ar: "{count} يومًا *متتاليًا.*",
  },
  "Your longest Flow streak ran from {start} to {end}.": {
    fa: "طولانی‌ترین دورهٔ پیاپی شما با Flow از {start} تا {end} بود.",
    ar: "امتدت أطول سلسلة لك مع Flow من {start} إلى {end}.",
  },
  "Your best day was {date}, with {count} words.": {
    fa: "بهترین روز شما {date} بود، با {count} کلمه.",
    ar: "كان أفضل أيامك {date}، بـ{count} كلمة.",
  },
  "More words": { fa: "کلمات بیشتر", ar: "كلمات أكثر" },
  "Your streak": { fa: "روزهای پیاپی شما", ar: "سلسلتك" },

  // Apps
  "Most of it went to *{app}.*": {
    fa: "بیشترش به *{app}* رفت.",
    ar: "ذهب معظمها إلى *{app}.*",
  },
  "Since {date}, when Collabute started counting apps: mostly {categories}.": {
    fa: "از {date}، وقتی Collabute شمردن برنامه‌ها را شروع کرد: بیشتر {categories}.",
    ar: "منذ {date}، حين بدأ Collabute بعدّ التطبيقات: معظمها {categories}.",
  },
  "Since {date}, when Collabute started counting apps.": {
    fa: "از {date}، وقتی Collabute شمردن برنامه‌ها را شروع کرد.",
    ar: "منذ {date}، حين بدأ Collabute بعدّ التطبيقات.",
  },
  "Where you Flow": { fa: "کجا با Flow می‌نویسید", ar: "أين تستخدم Flow" },
  "since {date}": { fa: "از {date}", ar: "منذ {date}" },
  "work messages": { fa: "پیام‌های کاری", ar: "رسائل العمل" },
  "personal messages": { fa: "پیام‌های شخصی", ar: "الرسائل الشخصية" },
  email: { fa: "ایمیل", ar: "البريد الإلكتروني" },
  documents: { fa: "سندها", ar: "المستندات" },
  code: { fa: "کد", ar: "الكود" },

  // Finale
  "That was *{year}.*": { fa: "این بود *{year}.*", ar: "كان هذا *{year}.*" },
  "Thanks for spending it with us, {name}.": {
    fa: "ممنون که آن را با ما گذراندید، {name}.",
    ar: "شكرًا لأنك قضيته معنا يا {name}.",
  },
  "Thanks for spending it with us.": {
    fa: "ممنون که آن را با ما گذراندید.",
    ar: "شكرًا لأنك قضيته معنا.",
  },
  "Share your year": { fa: "سالتان را به اشتراک بگذارید", ar: "شارك عامك" },
  "Watch again": { fa: "دوباره ببینید", ar: "شاهد مجددًا" },

  // Posters (first person)
  "My year, *played back.*": {
    fa: "سال من، *دوباره پخش می‌شود.*",
    ar: "عامي، *يُعاد عرضه.*",
  },
  "My year peaked in *{month}.*": {
    fa: "سال من در *{month}* به اوج رسید.",
    ar: "بلغ عامي ذروته في *{month}.*",
  },
  "My longest meeting: *{duration}.*": {
    fa: "طولانی‌ترین جلسهٔ من: *{duration}.*",
    ar: "أطول اجتماعاتي: *{duration}.*",
  },
  "The people who *shaped* my year.": {
    fa: "کسانی که سال من را *شکل دادند.*",
    ar: "الأشخاص الذين *صنعوا* عامي.",
  },
  "I'm *{persona}.*": { fa: "من *{persona}* هستم.", ar: "أنا *{persona}.*" },
  "Most of my words went to *{app}.*": {
    fa: "بیشتر کلمه‌هایم به *{app}* رفت.",
    ar: "ذهبت معظم كلماتي إلى *{app}.*",
  },
  "That was my *{year}.*": {
    fa: "این بود *{year}* من.",
    ar: "كان هذا عامي *{year}.*",
  },
  "hours in meetings": { fa: "ساعت در جلسه", ar: "ساعة في الاجتماعات" },
  people: { fa: "نفر", ar: "شخصًا" },
  "new this year": { fa: "تازه در امسال", ar: "جدد هذا العام" },
  "words with Flow": { fa: "کلمه با Flow", ar: "كلمة مع Flow" },
  "hours not typing": { fa: "ساعت بدون تایپ", ar: "ساعة بلا كتابة" },
  "action items": { fa: "کار پیگیری", ar: "مهام" },
  "per meeting": { fa: "در هر جلسه", ar: "لكل اجتماع" },
  "days in a row": { fa: "روز پیاپی", ar: "يومًا متتاليًا" },
  "words on my best day": {
    fa: "کلمه در بهترین روزم",
    ar: "كلمة في أفضل أيامي",
  },
  "busiest month": { fa: "شلوغ‌ترین ماه", ar: "أكثر الشهور انشغالًا" },
  "meetings that month": { fa: "جلسه در آن ماه", ar: "اجتماعًا في ذلك الشهر" },
  "longest meeting": { fa: "طولانی‌ترین جلسه", ar: "أطول اجتماع" },
  "meetings on my busiest day": {
    fa: "جلسه در شلوغ‌ترین روزم",
    ar: "اجتماعات في أكثر أيامي انشغالًا",
  },
  "my #1, {hours} hours together": {
    fa: "نفر اول من، {hours} ساعت با هم",
    ar: "الأول لديّ، {hours} ساعة معًا",
  },
  "my #1": { fa: "نفر اول من", ar: "الأول لديّ" },
  "{percent} of the talking": {
    fa: "{percent} از صحبت‌ها",
    ar: "{percent} من الحديث",
  },
  "of my words went to {app}": {
    fa: "از کلمه‌هایم به {app} رفت",
    ar: "من كلماتي ذهبت إلى {app}",
  },
  "MY 2026 · COLLABUTE.AI": {
    fa: "۲۰۲۶ من · COLLABUTE.AI",
    ar: "عامي 2026 · COLLABUTE.AI",
  },

  // Share sheet
  "Share this *moment*": {
    fa: "این *لحظه* را به اشتراک بگذارید",
    ar: "شارك هذه *اللحظة*",
  },
  "Story 9:16": { fa: "استوری ۹:۱۶", ar: "قصة 9:16" },
  "Other people's names become initials.": {
    fa: "نام دیگران به حروف اول تبدیل می‌شود.",
    ar: "تتحول أسماء الآخرين إلى أحرف أولى.",
  },
  "Meeting titles are never included.": {
    fa: "عنوان جلسه‌ها هرگز آورده نمی‌شود.",
    ar: "لا تُضمَّن عناوين الاجتماعات أبدًا.",
  },
  "The image is made on your Mac. Nothing is uploaded.": {
    fa: "تصویر روی مک شما ساخته می‌شود. چیزی بارگذاری نمی‌شود.",
    ar: "تُنشأ الصورة على جهاز Mac. لا يُرفع أي شيء.",
  },
  "Making the image…": { fa: "در حال ساخت تصویر…", ar: "جارٍ إنشاء الصورة…" },

  // Home and Settings
  "A minute and a half on your year: the meetings, the people and every word you spoke to Flow.":
    {
      fa: "یک دقیقه و نیم دربارهٔ سال شما: جلسه‌ها، آدم‌ها و هر کلمه‌ای که به Flow گفتید.",
      ar: "دقيقة ونصف عن عامك: الاجتماعات والأشخاص وكل كلمة قلتها لـFlow.",
    },
  "Your year in meetings and Flow, played back. Only you can see it.": {
    fa: "سال شما در جلسه‌ها و Flow، دوباره پخش می‌شود. فقط شما آن را می‌بینید.",
    ar: "عامك في الاجتماعات وFlow، يُعاد عرضه. أنت وحدك تراه.",
  },
});
