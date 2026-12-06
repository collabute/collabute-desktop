/**
 * Page entrances (.headline-arrive, .home-rise) are launch motion: they play
 * for the first screen after the app opens. Once the user moves around, pages
 * swap instantly like a native app. index.css turns those animations off under
 * :root[data-settled].
 */
export function markAppSettled(): void {
  document.documentElement.dataset.settled = "true";
}
