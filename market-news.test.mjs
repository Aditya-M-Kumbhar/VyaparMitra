import test from "node:test";
import assert from "node:assert/strict";
import { translateBriefing } from "./market-news.mjs";

test("Sarvam translates and caches Hindi and Marathi briefings without Azure", async () => {
  const briefing = {
    articles: [{ title: "Rice prices rise", source: "Example News" }],
  };
  let calls = 0;
  const options = {
    env: { SARVAM_API_KEY: "test-key" },
    request: async (url, config) => {
      calls++;
      assert.equal(url, "https://api.sarvam.ai/translate");
      assert.equal(config.headers["api-subscription-key"], "test-key");
      const body = JSON.parse(config.body);
      assert.equal(body.model, "sarvam-translate:v1");
      assert.equal(body.input, "Rice prices rise");
      assert.equal(body.source_language_code, "en-IN");
      return Response.json({
        translated_text: {
          "hi-IN": "चावल के दाम बढ़े",
          "mr-IN": "तांदळाचे भाव वाढले",
        }[body.target_language_code],
      });
    },
  };
  const hindi = await translateBriefing(briefing, "hi", options);
  assert.deepEqual(hindi.articles, [
    { title: "चावल के दाम बढ़े", source: "Example News" },
  ]);
  assert.equal(hindi.translated, true);
  assert.deepEqual(await translateBriefing(briefing, "hi", options), hindi);
  assert.equal(calls, 1);
  assert.equal(
    (await translateBriefing(briefing, "mr", options)).articles[0].title,
    "तांदळाचे भाव वाढले",
  );
  assert.equal(await translateBriefing(briefing, "en", options), briefing);
  assert.equal(calls, 2);
});

test("an Azure failure can fall back to Sarvam, and provider failure leaves English available", async () => {
  const briefing = {
    articles: [{ title: "Sugar trade slows", source: "Example News" }],
  };
  const calls = [];
  const result = await translateBriefing(briefing, "hi", {
    env: { AZURE_TRANSLATOR_KEY: "azure-test", SARVAM_API_KEY: "sarvam-test" },
    request: async (url) => {
      calls.push(url);
      return url.includes("microsofttranslator")
        ? new Response("", { status: 429 })
        : Response.json({ translated_text: "चीनी व्यापार धीमा" });
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(result.translated, true);
  assert.equal(
    await translateBriefing(briefing, "mr", {
      env: { SARVAM_API_KEY: "unavailable" },
      request: async () => new Response("", { status: 503 }),
    }),
    briefing,
  );
});
