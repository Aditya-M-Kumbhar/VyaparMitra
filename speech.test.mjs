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
      assert.equal(opts.body.get("model"), "saaras:v4");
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

test("storefront Sarvam backup validates the shop and pins the speech provider", async (t) => {
  const [{ shopApi }, { Readable }] = await Promise.all([
    import("./shop-api.mjs"),
    import("node:stream"),
  ]);
  const previous = process.env.SARVAM_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = previous;
  });
  const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const db = {
    one: async (table, { id: found }) =>
      found === "inventory:" + id ? { id: found } : undefined,
  };
  async function send(shop, headers = {}) {
    const req = Readable.from([recording()]);
    Object.assign(req, {
      method: "POST",
      socket: { remoteAddress: "test-storefront" },
      headers: {
        "content-type": "audio/wav",
        "x-language": "hi",
        "x-speech-provider": "groq",
        ...headers,
      },
    });
    const actual = {};
    const res = {
      writeHead(code) {
        actual.status = code;
      },
      end(data) {
        actual.body = JSON.parse(data);
      },
    };
    await shopApi(
      "transcribe",
      req,
      res,
      db,
      {},
      new URLSearchParams({ shop }),
      () => {},
    );
    return actual;
  }
  delete process.env.SARVAM_API_KEY;
  await assert.rejects(send(id), { status: 503 });
  process.env.SARVAM_API_KEY = "test-sarvam";
  await assert.rejects(send("unknown"), { status: 404 });
  await assert.rejects(send(id, { "content-type": "application/json" }), {
    status: 415,
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.sarvam.ai/speech-to-text");
    assert.equal(options.headers["api-subscription-key"], "test-sarvam");
    assert.equal(options.body.get("language_code"), "hi-IN");
    assert.deepEqual(JSON.parse(options.body.get("keyterms")), [
      "chai biscuit",
    ]);
    return Response.json({ transcript: "चार पैकेट चावल" });
  });
  assert.deepEqual(
    await send(id, {
      "x-speech-keyterms": encodeURIComponent(
        JSON.stringify(["chai biscuit", "invalid <&>"]),
      ),
    }),
    {
      status: 200,
      body: { provider: "sarvam", text: "चार पैकेट चावल" },
    },
  );
});

test("storefront audio returns Sarvam sound even when the browser has no device voice", async (t) => {
  const { shopApi } = await import("./shop-api.mjs");
  const id = "bbbbbbbb-cccc-dddd-eeee-ffffffffffff";
  const key = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "sarvam-mock-key";
  t.after(() => {
    if (key === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = key;
  });
  const db = { one: async () => ({ id: "inventory:" + id }) };
  const sound = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
  let response;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.sarvam.ai/text-to-speech");
    const body = JSON.parse(options.body);
    assert.equal(body.language_code, "mr-IN");
    assert.equal(body.text, "दोन किलो तांदूळ");
    return Response.json({ audios: [sound.toString("base64")] });
  });
  await shopApi(
    "speak",
    { method: "POST", headers: {}, socket: {} },
    {
      writeHead(status, headers) {
        response = { status, headers };
      },
      end(body) {
        response.body = body;
      },
    },
    db,
    { shop: id, lang: "mr", text: "दोन किलो तांदूळ" },
    new URLSearchParams(),
    () => {},
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers["Content-Type"], "audio/mpeg");
  assert.deepEqual(response.body, sound);
});
