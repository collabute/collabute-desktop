// Stand-in for useComposerVoice: listening, with the transcript from ?transcript=.
const transcript = new URLSearchParams(location.search).get("transcript") ?? "";
const levels = [
  0.2, 0.5, 0.8, 0.4, 0.9, 0.6, 0.3, 0.7, 1, 0.5, 0.35, 0.65, 0.45, 0.25,
];

export function useComposerVoice() {
  return {
    isSupported: true,
    isStarting: false,
    isListening: true,
    isFinalizing: false,
    transcript,
    levels,
    error: null as string | null,
    start: async () => true,
    stop: async () => transcript,
    cancel: () => {},
  };
}
