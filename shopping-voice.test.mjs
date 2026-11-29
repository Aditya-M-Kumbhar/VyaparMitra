import test from "node:test";
import assert from "node:assert/strict";
import { interpretLocally, labelFor } from "./public/voice-intent.js";
import { interpretShopping } from "./shopping-voice.mjs";

const catalogue = [
  { id: "good", name: "Good Day biscuits", unit: "1 pack" },
  { id: "rice", name: "Rice", unit: "1 kg" },
  { id: "dal", name: "तूर डाळ", unit: "500 g" },
];
test("shop words remain proposals and English can display kartoon as box", () => {
  assert.deepEqual(
    interpretLocally("4 kartoon of Good Day biscuits", catalogue),
    { itemId: "good", qty: 4, term: "kartoon" },
  );
  assert.equal(labelFor("kartoon", "en"), "box");
  assert.equal(labelFor("कार्टून", "mr"), "खोका");
  assert.deepEqual(interpretLocally("तूर डाळ ४ खोका", catalogue), {
    itemId: "dal",
    qty: 4,
    term: "खोका",
  });
  assert.equal(interpretLocally("no Rice 4 box", catalogue), null);
  assert.equal(
    interpretLocally("4 box of Rice and 3 of Good Day biscuits", catalogue),
    null,
  );
});
test("Groq gets context and invalid IDs fall back to a reviewable local result", async (t) => {
  const prior = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "mock";
  t.after(() => {
    if (prior === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prior;
  });
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const prompt = JSON.parse(opts.body);
    assert.equal(
      JSON.parse(prompt.messages[1].content).catalogue[0].unit,
      "1 pack",
    );
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              itemId: "outside shop",
              qty: 1,
              term: "cartoon",
            }),
          },
        },
      ],
    });
  });
  assert.deepEqual(
    await interpretShopping("4 cartoon of Good Day biscuits", "en", catalogue),
    { itemId: "good", qty: 4, term: "cartoon" },
  );
});

test("a confirmed nickname resolves to the chosen product on later lists", () => {
  assert.equal(interpretLocally("4 kartoon of chai biscuit", catalogue), null);
  assert.deepEqual(
    interpretLocally("4 kartoon of chai biscuit", catalogue, {
      "chai biscuit": "good",
    }),
    { itemId: "good", qty: 4, term: "kartoon" },
  );
  assert.equal(
    interpretLocally("4 kartoon of chai biscuit", catalogue, {
      "chai biscuit": "hidden",
    }),
    null,
  );
});
