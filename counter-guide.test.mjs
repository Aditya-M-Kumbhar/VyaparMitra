import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { serveCounterGuide, serveTranscription } from "./counter-guide.mjs";
test("provider adapters validate requests and handle mocked chat and transcription", async (t) => {
  const previous = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-only";
  t.after(() => {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    if (url.endsWith("/transcriptions")) {
      assert.equal(options.body.get("language"), "mr");
      assert.equal(options.body.get("model"), "whisper-large-v3-turbo");
      return Response.json({ text: "तीन कार्टन" });
    }
    const chat = JSON.parse(options.body);
    assert.equal(chat.messages.at(-1).content, "How do quotes work?");
    return Response.json({
      choices: [{ message: { content: "Review the offered quantity." } }],
    });
  });
  async function invoke(method, body, headers = {}) {
    const req = Readable.from([Buffer.from(body)]);
    Object.assign(req, { headers, socket: { remoteAddress: "test" } });
    const res = {
      writeHead(s) {
        this.status = s;
      },
      end(b) {
        this.json = JSON.parse(b);
      },
    };
    await method(req, res);
    return res;
  }
  assert.equal((await invoke(serveCounterGuide, "{}")).status, 400);
  assert.equal(
    (
      await invoke(
        serveCounterGuide,
        JSON.stringify({ lang: "en", question: "How do quotes work?" }),
      )
    ).json.answer,
    "Review the offered quantity.",
  );
  assert.equal(
    (
      await invoke(serveTranscription, "bytes", {
        "content-type": "audio/webm;codecs=opus",
        "x-language": "mr",
      })
    ).json.text,
    "तीन कार्टन",
  );
  assert.equal(calls, 2);
});
