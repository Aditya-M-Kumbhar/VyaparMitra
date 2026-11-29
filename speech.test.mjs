import test from "node:test";
import assert from "node:assert/strict";
import { runSpeech } from "./speech.mjs";

const env = {
  SARVAM_API_KEY: "sarvam-test",
  AZURE_SPEECH_KEY: "azure-test",
  AZURE_SPEECH_REGION: "centralindia",
};
function recording() {
  const wav = Buffer.alloc(46);
  for (const [text, offset] of [
    ["RIFF", 0],
    ["WAVEfmt ", 8],
    ["data", 36],
  ])
    wav.write(text, offset);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt16LE(16, 34);
  wav.writeUInt32LE(2, 40);
  return wav;
}

test("Sarvam is preferred and Azure receives audio only on the combined route", async () => {
  const bytes = recording(),
    calls = [];
  const request = async (url, opts) => {
    calls.push(url);
    if (url.includes("sarvam.ai")) {
      assert.equal(opts.body.get("language_code"), "mr-IN");
      assert.equal(opts.body.get("model"), "saaras:v3");
      return new Response("", { status: 429 });
    }
    assert.match(url, /language=mr-IN/);
    assert.equal(opts.body, bytes);
    return Response.json({
      RecognitionStatus: "Success",
      DisplayText: "तीन कार्टन",
    });
  };
  await assert.rejects(
    runSpeech(
      "transcribe",
      { bytes, lang: "mr", provider: "sarvam" },
      { env, request },
    ),
    /unavailable/,
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(
    await runSpeech(
      "transcribe",
      { bytes, lang: "mr", provider: "sarvam-azure" },
      { env, request },
    ),
    { text: "तीन कार्टन", provider: "azure" },
  );
  await assert.rejects(
    runSpeech(
      "transcribe",
      { bytes: Buffer.from("bad"), lang: "mr", provider: "sarvam" },
      { env, request },
    ),
    /PCM WAV/,
  );
});

test("Speech synthesis uses localized voice and safely escapes SSML", async () => {
  const text = "नमस्ते & शुभ दिन";
  for (const provider of ["sarvam", "azure"]) {
    const result = await runSpeech(
      "synthesize",
      { text, lang: "hi", provider },
      {
        env,
        request: async (url, opts) => {
          if (provider === "sarvam") {
            assert.equal(JSON.parse(opts.body).language_code, "hi-IN");
            assert.equal(JSON.parse(opts.body).text, text);
            return Response.json({
              audios: [Buffer.from("sound").toString("base64")],
            });
          }
          assert.match(opts.body, /hi-IN-SwaraNeural/);
          assert.match(opts.body, /&amp;/);
          return new Response("sound");
        },
      },
    );
    assert.equal(result.audio.toString(), "sound");
  }
});
