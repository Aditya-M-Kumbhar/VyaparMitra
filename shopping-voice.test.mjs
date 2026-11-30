import test from "node:test";
import assert from "node:assert/strict";
import { interpretLocally, labelFor, localShoppingList } from "./public/voice-intent.js";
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
              lines: [
                {
                  source: "invented line",
                  itemId: "outside shop",
                  qty: 1,
                  term: "cartoon",
                },
              ],
            }),
          },
        },
      ],
    });
  });
  assert.deepEqual(
    await interpretShopping("4 cartoon of Good Day biscuits", "en", catalogue),
    {
      lines: [
        {
          source: "4 cartoon of Good Day biscuits",
          itemId: "good",
          qty: 4,
          term: "cartoon",
        },
      ],
      interpretedBy: "local",
    },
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

test("local fallback segments an unpunctuated list and retains unclear items", async () => {
  assert.deepEqual(
    localShoppingList("two rice four Good Day biscuits", catalogue).map((r) => [
      r.itemId,
      r.qty,
    ]),
    [
      ["rice", 2],
      ["good", 4],
    ],
  );
  const rows = localShoppingList(
    "rice 2 and something unclear and 4 Good Day biscuits",
    catalogue,
  );
  assert.equal(rows[0].itemId, "rice");
  assert.deepEqual(rows[1], { source: "something unclear" });
  assert.equal(rows[2].itemId, "good");
});

test("dictated sugar aliases resolve in order and use the listed bag size", () => {
  const items = [...catalogue, { id: "sugar", name: "Sugar", unit: "1 kg" }];
  assert.deepEqual(
    localShoppingList("hamein 2 kilo cheeni chahiye 3 kg chawal chahiye", items)
      .map(({ itemId, qty, term }) => [itemId, qty, term]),
    [["sugar", 2, ""], ["rice", 3, ""]],
  );
  for (const phrase of ["दो किलो चीनी चाहिए", "मला २ किलो साखर पाहिजे", "2kg chini"]) {
    assert.deepEqual(interpretLocally(phrase, items), {
      itemId: "sugar", qty: 2, term: "",
    });
  }
  for (const phrase of ["2 kilos तूर डाळ", "2.5 kilo cheeni"]) {
    const [line] = localShoppingList(phrase, items);
    assert.ok(line.itemId);
    assert.equal(line.qty, undefined);
    assert.equal(line.unitNeedsReview, true);
  }
  assert.deepEqual(localShoppingList("2 kilo cheeni", catalogue), [
    { source: "2 kilo cheeni" },
  ]);
});

test("a Groq response with blank product and quantity keeps the exact catalogue match", async (t) => {
  const key = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "mock";
  t.after(() => {
    if (key === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = key;
  });
  const items = [...catalogue, { id: "sugar", name: "Sugar", unit: "1 kg" }];
  const text = "hamein 2 kilo cheeni chahiye";
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const input = JSON.parse(JSON.parse(opts.body).messages[1].content);
    assert.ok(input.catalogue.at(-1).spokenNames.includes("cheeni"));
    return Response.json({ choices: [{ message: {
      content: JSON.stringify({ lines: [{
        source: text, itemId: null, qty: null, term: "kilo",
      }] }),
    } }] });
  });
  assert.deepEqual(await interpretShopping(text, "hi", items), {
    interpretedBy: "ai",
    lines: [{ source: text, itemId: "sugar", qty: 2, term: "" }],
  });
});

test("AI receives all clauses together and an omitted clause is shown for review", async (t) => {
  const key = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "mock";
  t.after(() => {
    if (key === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = key;
  });
  const text = "2 Good Day biscuits, 5 mystery products, and 3 Rice";
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(
      JSON.parse(JSON.parse(opts.body).messages[1].content).utterance,
      text,
    );
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              lines: [
                { source: "2 Good Day biscuits", itemId: "good", qty: 2 },
                { source: "3 Rice", itemId: "rice", qty: 3 },
              ],
            }),
          },
        },
      ],
    });
  });
  const result = await interpretShopping(text, "en", catalogue);
  assert.equal(result.interpretedBy, "ai");
  assert.deepEqual(
    result.lines.map((r) => [r.source, r.itemId, r.qty]),
    [
      ["2 good day biscuits", "good", 2],
      ["5 mystery products and", undefined, undefined],
      ["3 rice", "rice", 3],
    ],
  );
});

test("fill missing model quantities only when the spoken words explicitly provide one count", async (t) => {
  const previous = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "mock";
  t.after(() => {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              lines: [
                {
                  source: "chai biscuit ke do carton",
                  itemId: "good",
                  qty: null,
                  term: "carton",
                },
                { source: "rice ke teen", itemId: "rice", qty: "3" },
                { source: "two or three तूर डाळ", itemId: "dal", qty: null },
              ],
            }),
          },
        },
      ],
    }),
  );
  const result = await interpretShopping(
    "chai biscuit ke do carton, rice ke teen, two or three तूर डाळ",
    "hi",
    catalogue,
    { "chai biscuit": "good" },
  );
  assert.deepEqual(
    result.lines.map((line) => line.qty),
    [2, 3, undefined],
  );
});
