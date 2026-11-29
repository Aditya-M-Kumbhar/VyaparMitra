import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { serveLanguage } from "./azure-language.mjs";
test("Azure command review detects and translates, retaining useful detection on translator failure", async (t) => {
  const vars = [
    "AZURE_LANGUAGE_KEY",
    "AZURE_LANGUAGE_ENDPOINT",
    "AZURE_TRANSLATOR_KEY",
  ];
  const old = vars.map((k) => process.env[k]);
  t.after(() =>
    vars.forEach((k, i) => {
      if (old[i] === undefined) delete process.env[k];
      else process.env[k] = old[i];
    }),
  );
  Object.assign(process.env, {
    AZURE_LANGUAGE_KEY: "test",
    AZURE_LANGUAGE_ENDPOINT: "https://example.cognitiveservices.azure.com",
    AZURE_TRANSLATOR_KEY: "test",
  });
  let fail = false;
  const sample = "तीन कार्टन";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname.includes("analyze-text")) {
      assert.equal(
        JSON.parse(options.body).analysisInput.documents[0].text,
        sample,
      );
      return Response.json({
        results: {
          documents: [
            { detectedLanguage: { iso6391Name: "mr", confidenceScore: 0.98 } },
          ],
        },
      });
    }
    assert.equal(url.searchParams.get("from"), "mr");
    return fail
      ? new Response("", { status: 429 })
      : Response.json([{ translations: [{ text: "three cartons" }] }]);
  });
  async function call(text) {
    const req = Readable.from([Buffer.from(JSON.stringify({ text }))]);
    req.socket = { remoteAddress: "test" };
    const res = {
      writeHead(s) {
        this.status = s;
      },
      end(s) {
        this.data = JSON.parse(s);
      },
    };
    await serveLanguage(req, res);
    return res;
  }
  assert.deepEqual((await call(sample)).data, {
    language: "mr",
    translated: "three cartons",
  });
  fail = true;
  assert.deepEqual((await call(sample)).data, {
    language: "mr",
    translationUnavailable: true,
  });
  assert.equal((await call("")).status, 400);
});
