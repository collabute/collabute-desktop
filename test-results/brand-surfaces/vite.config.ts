// Harness-only: the renderer config plus a stand-in for the microphone hook,
// so the dictation overlay can show a live transcript without audio.
import path from "node:path";
import { defineConfig, mergeConfig } from "vite";
import base from "../../vite.renderer.config";

export default mergeConfig(
  base,
  defineConfig({
    resolve: {
      alias: [
        {
          find: "@renderer/features/chat/hooks/use-composer-voice",
          replacement: path.resolve(__dirname, "voice-mock.ts"),
        },
      ],
    },
  })
);
