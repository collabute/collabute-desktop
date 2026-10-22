// Runs before the bundle (a file, not inline, so the CSP allows it).
// Mirror src/renderer/lib/i18n before the bundle loads, so the boot
// screen and composer already read right-to-left in Persian and Arabic.
(function () {
  var copy = {
    fa: { loading: "در حال بارگذاری Collabute…", ask: "هر چیزی بپرسید" },
    ar: { loading: "جارٍ تحميل Collabute…", ask: "اسأل عن أي شيء" },
  };
  var language = null;
  try {
    language = localStorage.getItem("collabute.language");
  } catch (e) {}
  var strings = copy[language];
  if (!strings) return;
  document.documentElement.lang = language;
  document.documentElement.dir = "rtl";
  var loading = document.getElementById("boot-loading");
  if (loading) loading.textContent = strings.loading;
  var input = document.getElementById("boot-composer-input");
  if (input) {
    input.placeholder = strings.ask;
    input.setAttribute("aria-label", strings.ask);
  }
})();
(function () {
  var overlay = new URLSearchParams(location.search).get("overlay");
  var shell = document.getElementById("boot-composer");
  var isOverlay =
    overlay === "recording-pill" ||
    overlay === "meeting-detected" ||
    overlay === "meeting-ended" ||
    overlay === "dictation";
  if (!shell) return;
  if (isOverlay) {
    shell.remove();
    return;
  }
  var field = document.getElementById("boot-composer-input");
  if (field && typeof field.focus === "function") field.focus();
})();
