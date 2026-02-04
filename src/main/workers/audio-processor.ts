import { parentPort } from "worker_threads";

/**
 * Audio processing worker for calculating RMS level
 * Moves CPU-intensive audio processing off the main thread
 */

interface AudioProcessingMessage {
  type: "process";
  buffer: ArrayBuffer;
  byteOffset: number;
  length: number;
}

interface AudioProcessingResult {
  type: "result";
  rmsLevel: number;
}

/**
 * Calculate RMS (Root Mean Square) level from Float32Array audio buffer
 */
function calculateRmsLevel(
  buffer: ArrayBuffer,
  byteOffset: number,
  length: number,
): number {
  const floatArray = new Float32Array(buffer, byteOffset, length / 4);
  let sum = 0;
  for (let i = 0; i < floatArray.length; i++) {
    sum += floatArray[i] * floatArray[i];
  }
  const rms = Math.sqrt(sum / floatArray.length);
  return Math.min(1, rms * 3);
}

// Listen for messages from main thread
parentPort?.on("message", (message: AudioProcessingMessage) => {
  if (message.type === "process") {
    try {
      const rmsLevel = calculateRmsLevel(
        message.buffer,
        message.byteOffset,
        message.length,
      );

      const result: AudioProcessingResult = {
        type: "result",
        rmsLevel,
      };

      parentPort?.postMessage(result);
    } catch (error) {
      parentPort?.postMessage({
        type: "error",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
});
