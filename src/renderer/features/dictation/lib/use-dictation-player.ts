import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Plays a history entry's saved audio. One entry at a time: starting another
 * stops the first. A paused entry resumes where it stopped.
 */
export function useDictationPlayer() {
  const [playing, setPlaying] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentRef = useRef<{ id: string; url: string } | null>(null);
  const positionsRef = useRef(new Map<string, number>());
  const requestRef = useRef(0);

  const release = useCallback(() => {
    const audio = audioRef.current;
    const current = currentRef.current;
    currentRef.current = null;
    if (!audio || !current) return;
    if (!audio.ended) positionsRef.current.set(current.id, audio.currentTime);
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(current.url);
  }, []);

  const toggle = useCallback(
    async (id: string) => {
      const request = ++requestRef.current;
      const audio = audioRef.current ?? (audioRef.current = new Audio());
      if (currentRef.current?.id === id) {
        if (audio.paused) {
          await audio.play().catch(() => {});
          if (request === requestRef.current) setPlaying(id);
        } else {
          audio.pause();
          setPlaying(null);
        }
        return;
      }
      release();
      setPlaying(null);
      const wav = await window.collabute.dictation
        .readAudio(id)
        .catch(() => null);
      if (!wav || request !== requestRef.current) return;
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(wav)], { type: "audio/wav" })
      );
      currentRef.current = { id, url };
      audio.onended = () => {
        positionsRef.current.delete(id);
        if (currentRef.current?.id === id) setPlaying(null);
      };
      audio.src = url;
      const resumeAt = positionsRef.current.get(id) ?? 0;
      if (resumeAt > 0) {
        await new Promise<void>((resolve) => {
          audio.addEventListener("loadedmetadata", () => resolve(), {
            once: true,
          });
          audio.addEventListener("error", () => resolve(), { once: true });
        });
        audio.currentTime = resumeAt;
      }
      if (request !== requestRef.current) return;
      await audio.play().catch(() => {});
      if (request === requestRef.current) setPlaying(id);
    },
    [release]
  );

  /** Its entry was deleted or lost its audio. */
  const forget = useCallback(
    (id: string) => {
      positionsRef.current.delete(id);
      if (currentRef.current?.id !== id) return;
      requestRef.current += 1;
      release();
      setPlaying(null);
    },
    [release]
  );

  useEffect(() => release, [release]);

  return { playing, toggle, forget };
}
