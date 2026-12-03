import { describe, expect, it, mock } from "bun:test";
import { wavHeader } from "@shared/dictation-audio";
import { transcribeFlowAudio } from "./flow-transcribe-client";

const wav = new Uint8Array([...wavHeader(4), 1, 0, 2, 0]);

describe("transcribeFlowAudio", () => {
  it("posts the recording and returns the transcript", async () => {
    const fetch = mock(() =>
      Promise.resolve(
        new Response(JSON.stringify({ text: "  send the deck  " }), {
          status: 200,
        })
      )
    );
    const result = await transcribeFlowAudio(
      { apiUrl: "https://gateway.example/", accessToken: "token", fetch },
      { wav, language: "en" }
    );
    expect(result).toEqual({ status: "ok", text: "send the deck" });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://gateway.example/api/ai/flow-transcribe");
    const body = JSON.parse(String(init.body)) as {
      audio: string;
      language: string;
    };
    expect(body.language).toBe("en");
    expect(Buffer.from(body.audio, "base64")).toEqual(Buffer.from(wav));
  });

  it("fails closed when the gateway rejects the take", async () => {
    const fetch = mock(() =>
      Promise.resolve(new Response("", { status: 503 }))
    );
    const result = await transcribeFlowAudio(
      { apiUrl: "https://gateway.example", accessToken: "token", fetch },
      { wav }
    );
    expect(result).toEqual({ status: "failed" });
  });
});
