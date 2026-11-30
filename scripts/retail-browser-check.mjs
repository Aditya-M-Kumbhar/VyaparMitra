import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import QRCode from "qrcode";
import { MongoClient } from "mongodb";
import { randomUUID } from "node:crypto";

const mongoTestUri = process.env.MONGODB_TEST_URI;
const database = "vyapar_browser_" + randomUUID().replaceAll("-", "");
const mongoUri =
  mongoTestUri?.replace(
    /^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/[^?]*)?/,
    "$1/" + database,
  ) || "";
if (mongoTestUri && mongoUri === mongoTestUri)
  throw Error("Invalid MONGODB_TEST_URI");

const dir = await mkdtemp(join(tmpdir(), "vyapar-browser-"));
const proc = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    PORT: "0",
    HOST: "127.0.0.1",
    DATA_DIR: dir,
    MONGODB_URI: mongoUri,
    REQUIRE_MONGODB: mongoUri ? "1" : "0",
    GROQ_API_KEY: "browser-test-only",
    AZURE_TRANSLATOR_KEY: "",
    SARVAM_API_KEY: "browser-test-only",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const [line] = await Promise.race([
    once(proc.stdout, "data"),
    once(proc, "exit").then(() => {
      throw Error("App did not start");
    }),
  ]);
  const base = "http://127.0.0.1:" + line.toString().trim().split(" ").at(-1);
  const health = await fetch(base + "/health").then((response) =>
    response.json(),
  );
  assert.equal(health.storage, mongoUri ? "mongodb" : "sqlite");
  const dev = process.env.BROWSER_EXECUTABLE;
  browser = await chromium.launch({
    ...(dev ? { executablePath: dev } : { channel: "msedge" }),
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  const ownerContext = await browser.newContext({
    viewport: { width: 1280, height: 850 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const owner = await ownerContext.newPage();
  const readbacks = [];
  const audio = Buffer.alloc(44 + 32000 * 3);
  audio.write("RIFF");
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(16000, 24);
  audio.writeUInt32LE(32000, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  for (let i = 44; i < audio.length; i += 2)
    audio.writeInt16LE(Math.round(Math.sin((i - 44) / 20) * 600), i);
  async function mockAudio(page, endpoint = "/api/shop/speak") {
    await page.route("**" + endpoint, (route) => {
      readbacks.push(route.request().postDataJSON());
      return route.fulfill({ contentType: "audio/wav", body: audio });
    });
  }
  await mockAudio(owner);
  await mockAudio(owner, "/api/synthesize");
  const errors = [];
  owner.on("pageerror", (e) => errors.push(e.message));
  await owner.goto(base);
  await owner
    .getByRole("heading", { name: "Welcome to your shop counter" })
    .waitFor();
  await owner.getByRole("button", { name: "मराठी" }).click();
  await owner.getByRole("button", { name: /पुढे/ }).click();
  await owner.getByRole("button", { name: "विक्री विश्लेषण" }).click();
  await owner.getByRole("button", { name: /पुढे/ }).click();
  for (let step = 0; step < 5; step++) {
    const before = await owner.locator("output").textContent();
    await owner.getByRole("button", { name: /वापरून पाहा/ }).click();
    assert.notEqual(await owner.locator("output").textContent(), before);
    if (step < 4) await owner.getByRole("button", { name: /पुढे/ }).click();
  }
  await owner.getByRole("button", { name: /माझा काउंटर उघडा/ }).click();
  await owner.getByRole("heading", { name: "Sales analysis" }).waitFor();
  await owner.goto(base + "/?demo=1");
  await owner.getByRole("heading", { name: "Sales analysis" }).waitFor();
  assert.match(await owner.locator(".stats").innerText(), /Receipts\s+6/);
  await owner.getByRole("button", { name: "Copy shop link" }).click();
  await owner.getByText("Shop link copied.").waitFor();
  const shop = await owner.evaluate(() => navigator.clipboard.readText());
  await owner.getByRole("link", { name: "Create shopping list" }).click();
  await owner
    .getByRole("heading", { name: "Create your shopping list" })
    .waitFor();
  await owner.getByRole("link", { name: "Back to owner portal" }).click();
  await owner.getByRole("heading", { name: "Sales analysis" }).waitFor();
  await owner.getByRole("button", { name: "Settings" }).click();
  await owner.getByLabel("Shop name").fill("Retail QA Kirana");
  await owner.getByLabel("Owner UPI ID").fill("retail-qa@test");
  await owner.getByRole("button", { name: "Save settings" }).click();
  await owner.getByText("Saved.", { exact: true }).waitFor();
  await owner.getByRole("button", { name: "Inventory" }).click();
  await owner.getByRole("button", { name: "Add product" }).click();
  await owner.getByLabel("Product name").fill("Retail QA Chana");
  await owner.getByLabel("Category", { exact: true }).fill("Pulses");
  await owner.getByLabel("Pack or unit").fill("500 g");
  await owner.getByLabel("Price in ₹").fill("26.50");
  await owner.getByLabel("Stock count").fill("3");
  await owner.getByRole("button", { name: "Save product" }).click();
  await owner.getByRole("row").filter({ hasText: "Retail QA Chana" }).waitFor();

  const shopperContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
  await shopperContext.addInitScript(() => {
    window.testSpeech = [];
    window.speechSynthesis.speak = (u) => window.testSpeech.push(u.text);
    window.SpeechRecognition = class {
      start() {
        this.onstart?.();
        this.onresult?.({
          results: [[{ transcript: "4 kartoon of Good Day biscuits" }]],
        });
      }
      abort() {}
    };
  });
  const shopper = await shopperContext.newPage();
  await mockAudio(shopper);
  const voiceRequests = [];
  await shopper.route("**/api/shop/voice", async (route) => {
    const data = route.request().postDataJSON();
    voiceRequests.push(data);
    if (!data.text.includes("3 rice") || !data.text.includes("2 Sugar"))
      return route.fulfill({ json: { lines: [], interpretedBy: "local" } });
    const list = await route
      .request()
      .frame()
      .page()
      .request.get(base + "/api/shop/public?shop=" + data.shop)
      .then((r) => r.json());
    return route.fulfill({
      json: {
        interpretedBy: "ai",
        lines: [
          {
            source: "2 Sugar",
            itemId: list.items.find((i) => i.name === "Sugar").id,
            qty: 2,
            term: "",
          },
          {
            source: "3 rice",
            itemId: list.items.find((i) => i.name === "Rice").id,
            qty: 3,
            term: "",
          },
          {
            source: "1 Tea",
            itemId: list.items.find((i) => i.name === "Tea").id,
            qty: 1,
            term: "",
          },
        ],
      },
    });
  });
  shopper.on("pageerror", (e) => errors.push(e.message));
  await shopper.goto(shop);
  await shopper.getByRole("heading", { name: "Retail QA Kirana" }).waitFor();
  assert.equal(
    await shopper.getByRole("link", { name: "Back to owner portal" }).count(),
    0,
  );
  await shopper.getByRole("button", { name: "How to shop" }).click();
  await shopper.getByRole("button", { name: "Start shopping" }).click();
  await shopper.getByRole("button", { name: "Pick products" }).click();
  assert.equal(
    await shopper.evaluate(() => document.activeElement.id),
    "search",
  );
  await shopper.getByRole("searchbox").fill("Chana");
  assert.equal(await shopper.locator(".product").count(), 1);
  await shopper
    .getByRole("button", { name: "Add one Retail QA Chana" })
    .click();
  await shopper.getByRole("searchbox").fill("");
  await shopper.getByRole("button", { name: "Speak a shopping list" }).click();
  let sarvamCalls = 0;
  await shopper.route("**/api/shop/transcribe?shop=*", (route) => {
    const request = route.request();
    assert.equal(request.headers()["content-type"], "audio/wav");
    assert.equal(request.headers()["x-language"], "en");
    if (++sarvamCalls === 2)
      assert.ok(
        JSON.parse(
          decodeURIComponent(request.headers()["x-speech-keyterms"]),
        ).includes("chai biscuit"),
      );
    assert.equal(request.postDataBuffer().subarray(0, 4).toString(), "RIFF");
    return route.fulfill({ json: { text: "Rice x 2", provider: "sarvam" } });
  });
  await shopper.getByRole("button", { name: "Use Sarvam backup" }).click();
  const finish = shopper.getByRole("button", {
    name: "Finish Sarvam recording",
  });
  await finish.waitFor();
  // Allow the recording API to write initial audio frames before stopping.
  await new Promise((resolve) => setTimeout(resolve, 850));
  await finish.click();
  await shopper.waitForFunction(() =>
    [...document.querySelectorAll("dialog textarea")].some(
      (field) => field.value === "Rice x 2",
    ),
  );
  await shopper.getByLabel("What did you say?").fill("");
  await shopper.getByRole("button", { name: "Microphone" }).click();
  await shopper.getByRole("button", { name: "Interpret", exact: true }).click();
  assert.equal(await shopper.getByLabel("Number requested").inputValue(), "4");
  assert.equal(
    await shopper.getByLabel(/What does this word mean/).inputValue(),
    "box",
  );
  await shopper.getByLabel("Shop units per container").fill("2");
  await shopper.getByLabel(/Remember this meaning/).check();
  await shopper
    .getByLabel(/What do you call this product/)
    .fill("chai biscuit");
  await shopper.getByRole("button", { name: "Hear the question" }).click();
  await shopper.locator("dialog audio[controls]").waitFor({ state: "visible" });
  assert.match(readbacks.at(-1).text, /kartoon/);
  await shopper.getByRole("button", { name: "Add to list" }).click();
  await shopper
    .locator(".basket")
    .getByText(/4 × box/)
    .waitFor();
  await shopper.reload();
  await shopper
    .locator(".basket")
    .getByText(/4 × box/)
    .waitFor();
  await shopper.getByRole("button", { name: "Speak a shopping list" }).click();
  await shopper.getByRole("button", { name: "Use Sarvam backup" }).click();
  await finish.waitFor();
  await new Promise((resolve) => setTimeout(resolve, 850));
  await finish.click();
  await shopper.waitForFunction(() =>
    [...document.querySelectorAll("dialog textarea")].some(
      (field) => field.value === "Rice x 2",
    ),
  );
  await shopper
    .getByLabel("What did you say?")
    .fill("4 kartoon of chai biscuit");
  await shopper.getByRole("button", { name: "Interpret", exact: true }).click();
  assert.equal(
    await shopper.getByLabel("Shop units per container").inputValue(),
    "2",
  );
  assert.match(
    await shopper.locator(".voice-review select option:checked").textContent(),
    /Good Day/,
  );
  await shopper.getByText(/Remembered for this product/).waitFor();
  await shopper.getByRole("button", { name: "Close", exact: true }).click();
  await shopper.getByRole("button", { name: "Scan or paste a list" }).click();
  await shopper.locator("#scan-file").setInputFiles({
    name: "qr.png",
    mimeType: "image/png",
    buffer: await QRCode.toBuffer("Rice [1 kg] x 2"),
  });
  await shopper.getByText("QR read. Review the list text.").waitFor();
  await shopper.getByRole("button", { name: "Match products" }).click();
  await shopper
    .locator(".basket")
    .getByText(/2 × Rice/)
    .waitFor();
  if (process.env.TEST_LIVE_EXTERNAL === "1") {
    await shopper.getByRole("button", { name: "Scan or paste a list" }).click();
    const photo = await shopper.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 700;
      canvas.height = 160;
      const g = canvas.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, 700, 160);
      g.fillStyle = "black";
      g.font = "bold 48px Arial";
      g.fillText("Sugar x 2", 24, 85);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await shopper.locator("#scan-file").setInputFiles({
      name: "list.png",
      mimeType: "image/png",
      buffer: Buffer.from(photo, "base64"),
    });
    await shopper
      .getByText("Check the scanned text before matching.")
      .waitFor({ timeout: 40000 });
    await shopper.getByRole("button", { name: "Match products" }).click();
    await shopper
      .locator(".basket")
      .getByText(/2 × Sugar/)
      .waitFor();
  }
  await shopper.getByRole("button", { name: /^Your list/ }).click();
  assert.equal(
    await shopper.evaluate(() => document.activeElement.id),
    "shopping-basket",
  );
  const listDownload = shopper.waitForEvent("download");
  await shopper.getByRole("button", { name: "Download list" }).click();
  const draftFile = await (await listDownload).path();
  assert.match(
    await readFile(draftFile, "utf8"),
    /Good Day biscuits \[1 pack\] x 8/,
  );
  await shopper.getByRole("button", { name: "Listen to list" }).click();
  await shopper
    .locator(".basket audio[controls]")
    .waitFor({ state: "visible" });
  assert.match(readbacks.at(-1).text, /8 Good Day biscuits/);
  await shopper.getByRole("button", { name: "Get test QR" }).click();
  assert.match(
    await shopper.getByAltText("Test checkout QR code").getAttribute("src"),
    /^data:image\/png;base64,/,
  );
  await shopper.getByRole("button", { name: "Confirm test payment" }).click();
  await shopper.getByRole("heading", { name: "Shopping receipt" }).waitFor();
  const receipt = shopper.waitForEvent("download");
  await shopper
    .getByRole("dialog")
    .getByRole("button", { name: "Download list" })
    .click();
  assert.match(
    await readFile(await (await receipt).path(), "utf8"),
    /No money moved/,
  );
  await shopper
    .getByRole("dialog")
    .getByRole("button", { name: "Close" })
    .click();
  await shopper
    .locator(".product")
    .filter({ hasText: "Retail QA Chana" })
    .getByText(/2 available/)
    .waitFor();
  await shopper.reload();
  await shopper
    .locator(".basket")
    .getByText("Add products to get started.")
    .waitFor();

  await shopper
    .getByRole("button", { name: "Add one Retail QA Chana" })
    .click();
  await shopper.getByRole("button", { name: "Get test QR" }).click();
  await shopper.getByAltText("Test checkout QR code").waitFor();
  await owner
    .getByRole("row")
    .filter({ hasText: "Retail QA Chana" })
    .getByRole("button", { name: "Edit" })
    .click();
  await owner.getByLabel("Stock count").fill("0");
  await owner.getByRole("button", { name: "Save product" }).click();
  await owner.getByText(/Stock changed while you were editing/).waitFor();
  assert.equal(await owner.getByLabel("Stock count").inputValue(), "0");
  await owner.getByRole("button", { name: "Save product" }).click();
  await owner.getByRole("dialog").waitFor({ state: "hidden" });
  await owner
    .getByRole("row")
    .filter({ hasText: "Retail QA Chana" })
    .getByRole("cell", { name: "0", exact: true })
    .waitFor();
  await shopper.getByRole("button", { name: "Confirm test payment" }).click();
  await shopper
    .getByText(/insufficient stock.*Review the refreshed list/)
    .waitFor();
  assert.equal(
    await shopper.getByRole("button", { name: "Get test QR" }).isDisabled(),
    true,
  );
  await shopper
    .locator(".product")
    .filter({ hasText: "Retail QA Chana" })
    .getByText(/Sold out/)
    .waitFor();
  await owner.getByRole("button", { name: "Sales", exact: true }).click();
  await owner.waitForFunction(() =>
    /Receipts\s+7/.test(document.querySelector(".stats")?.innerText),
  );
  await owner.getByLabel("From").fill("2000-01-01");
  await owner.getByLabel("Through").fill("2000-01-02");
  await owner.getByRole("button", { name: "Run report" }).click();
  await owner.getByText("No sales in this date range yet.").waitFor();
  await owner.evaluate(() => {
    window.testSpeech = [];
    speechSynthesis.speak = (u) => window.testSpeech.push(u.text);
  });
  await owner.getByRole("button", { name: "Listen to report" }).click();
  await owner.locator("audio[controls]").waitFor({ state: "visible" });
  assert.match(readbacks.at(-1).text, /2000-01-01/);
  await owner.getByRole("button", { name: "Market audio" }).click();
  await owner.getByLabel("Language").selectOption("en");
  if (process.env.TEST_LIVE_EXTERNAL !== "1")
    await owner.route("**/api/shop/market?*", (route) =>
      route.fulfill({
        json: {
          articles: [
            { title: "Staple prices steady", source: "Test publisher" },
          ],
          stale: false,
        },
      }),
    );
  await owner.getByRole("button", { name: "Play market briefing" }).click();
  await owner
    .getByRole("button", { name: "Stop audio" })
    .waitFor({ timeout: 20000 });
  await owner.locator(".audio audio[controls]").waitFor({ state: "visible" });
  await owner.waitForFunction(
    () => document.querySelector(".audio audio")?.currentTime > 0.05,
  );
  assert.ok(readbacks.at(-1).text.length > 20);
  await owner.getByRole("button", { name: "Stop audio" }).click();
  await owner.route("**/api/shop/market-tips?*", (route) =>
    route.fulfill({
      json: {
        text: "Recent reports show a change in wholesale rice prices. Compare local supplier quotes before restocking.",
        sources: ["Market test news"],
      },
    }),
  );
  await owner.getByRole("button", { name: "Hear shop tips" }).click();
  await owner.getByText(/AI suggestions based on Market test news/).waitFor();
  await owner.locator(".audio audio[controls]").waitFor({ state: "visible" });
  assert.match(readbacks.at(-1).text, /Compare local supplier quotes/);

  for (const page of [owner, shopper])
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
  await owner.evaluate(() =>
    localStorage.setItem("retail-tour-language", "en"),
  );
  await owner.getByRole("link", { name: "Supplier bids" }).click();
  await owner.getByRole("heading", { name: "Supplier bids" }).waitFor();
  await owner.getByRole("button", { name: "Try sample bids" }).click();
  await owner.getByText(/Market Road Traders · sample/).waitFor();
  assert.equal(
    await owner.getByRole("button", { name: "Review offer" }).count(),
    3,
  );
  await owner.getByRole("button", { name: "Switch role" }).click();
  await owner.getByRole("button", { name: "Prepare quote" }).waitFor();
  await owner.getByRole("button", { name: "Switch role" }).click();
  await owner.getByRole("button", { name: "Offers", exact: true }).click();
  await owner.getByRole("button", { name: "Review offer" }).first().click();
  await owner.getByRole("button", { name: "Accept this demo offer" }).click();
  await owner.getByRole("heading", { name: "Confirmed orders" }).waitFor();
  await owner.getByRole("link", { name: "Owner portal" }).click();
  await owner.getByRole("heading", { name: "Sales analysis" }).waitFor();
  assert.match(await owner.locator(".stats").innerText(), /Receipts\s+7/);
  await owner.getByRole("button", { name: "Inventory", exact: true }).click();
  await owner.getByRole("link", { name: "Restock by voice" }).click();
  await owner.getByRole("heading", { name: "Restock by voice" }).waitFor();
  let restockText;
  await owner.route("**/api/restock-voice", (route) => {
    const input = route.request().postDataJSON();
    restockText = input;
    return route.fulfill({
      json: {
        interpretedBy: "ai",
        lines: [
          {
            source: "2 packs of Britannia Good Day",
            itemId: "good-day",
            qty: 2,
            term: "",
          },
          { source: "3 Maggi Masala", itemId: "maggi", qty: 3, term: "" },
        ],
      },
    });
  });
  await owner.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        this.onstart?.();
        this.onresult?.({
          resultIndex: 0,
          results: [
            [
              {
                transcript: "2 packs of Britannia Good Day and 3 Maggi Masala",
              },
            ],
          ],
        });
        this.onend?.();
      }
      abort() {}
    };
  });
  await owner
    .getByRole("button", { name: "Build stock list by voice" })
    .click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Microphone" })
    .click();
  await owner.getByRole("heading", { name: "Review 2 list items" }).waitFor();
  assert.equal(
    restockText.text,
    "2 packs of Britannia Good Day and 3 Maggi Masala",
  );
  await owner
    .getByLabel(/What do you call this product/)
    .first()
    .fill("chai biscuit");
  await owner.getByRole("button", { name: "Save stock list" }).click();
  await owner.getByText(/Voice stock list saved/).waitFor();
  assert.match(
    await owner.locator(".ws .sheet").first().innerText(),
    /Britannia Good Day[\s\S]*2 × carton[\s\S]*Maggi Masala[\s\S]*3 × carton/,
  );
  await owner.getByRole("button", { name: "Shop vocabulary" }).click();
  await owner.getByText("chai biscuit", { exact: true }).waitFor();
  await owner.reload();
  await owner.getByRole("heading", { name: "Your stock list" }).waitFor();
  assert.match(
    await owner.locator(".ws .sheet").first().innerText(),
    /Britannia Good Day[\s\S]*Maggi Masala/,
  );

  await owner.getByRole("button", { name: "Build stock list by voice" }).click();
  await owner.getByLabel(/May send this transcript/).uncheck();
  await owner.getByLabel("What did you say?").fill(
    "hamein 2 kilo cheeni chahiye aur 3 Maggi Masala aur 2 Britannia Good Day aur 1 Tata Salt",
  );
  await owner.getByRole("button", { name: "Interpret", exact: true }).click();
  await owner.getByRole("heading", { name: "Review 4 list items" }).waitFor();
  const sugarLine = owner.locator(".voice-review fieldset").first();
  assert.equal(await sugarLine.getByRole("combobox").inputValue(), "sugar");
  assert.equal(await sugarLine.getByLabel("Number requested").inputValue(), "2");
  assert.equal(await sugarLine.getByText(/What does this word mean to you/).isVisible(), false);
  await owner.getByRole("button", { name: "Hear the interpreted list" }).click();
  await owner.locator("dialog audio[controls]").waitFor({ state: "visible" });
  assert.match(readbacks.at(-1).text, /2 Sugar.*3 Maggi Masala/);
  await owner.getByRole("button", { name: "Save stock list" }).click();
  await owner.getByText(/Voice stock list saved/).waitFor();
  assert.match(
    await owner.locator(".ws .sheet").first().innerText(),
    /Sugar[^\n]*\n\s*2 × 1 kg/,
  );
  await owner.getByLabel("Counter assistant").fill("hamein 4 kilo cheeni chahiye");
  await owner.getByLabel("Counter assistant").press("Enter");
  await owner.getByText("4 × 1 kg", { exact: true }).waitFor();

  // Two successive recognition results must reach AI in one request, with the complete list.
  await shopper.reload();
  await shopper.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        this.onstart?.();
        const first = Object.assign([{ transcript: "2 Sugar" }], {
          isFinal: true,
        });
        const rest = Object.assign([{ transcript: "3 rice and 1 Tea" }], {
          isFinal: true,
        });
        this.onresult?.({ resultIndex: 0, results: [first] });
        this.onresult?.({ resultIndex: 1, results: [first, rest] });
        this.onend?.();
      }
      abort() {}
    };
  });
  await shopper.getByRole("button", { name: "Speak a shopping list" }).click();
  await shopper.getByRole("button", { name: "Microphone" }).click();
  await shopper.getByRole("heading", { name: "Review 3 list items" }).waitFor();
  assert.equal(voiceRequests.at(-1).text, "2 Sugar\n3 rice and 1 Tea");
  await shopper.getByRole("button", { name: "Add to list" }).click();
  const basket = shopper.locator(".basket");
  assert.match(
    await basket.innerText(),
    /2 × Sugar[\s\S]*3 × Rice[\s\S]*1 × Tea/,
  );
  await shopper.reload();
  await basket.getByText(/1 × Tea/).waitFor();
  assert.match(
    await basket.innerText(),
    /2 × Sugar[\s\S]*3 × Rice[\s\S]*1 × Tea/,
  );
  await shopper.getByRole("searchbox", { name: "Search products" }).fill("cheeni");
  await shopper.getByRole("heading", { name: "Sugar", exact: true }).waitFor();
  await shopper.getByRole("button", { name: "Scan or paste a list" }).click();
  await shopper.getByLabel("Shopping list", { exact: true }).fill("hamein 4 kilo cheeni chahiye");
  await shopper.getByRole("button", { name: "Match products" }).click();
  await basket.getByText(/4 × Sugar/).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: onboarding, sample isolation and owner navigation, inventory/settings, shopper help, search/pick, microphone event and vocabulary, QR/import, draft persistence, list and receipt downloads, checkout, stock, date report, market playback controls, supplier bidding and acceptance, remembered product aliases, Sarvam recognition hints, ordered multi-item capture, and playable audio controls.",
  );
} finally {
  await browser?.close();
  if (proc.exitCode === null) {
    const exited = once(proc, "exit");
    proc.kill();
    await exited;
  }
  if (mongoUri) {
    const client = new MongoClient(mongoUri);
    try {
      await client.db(database).dropDatabase();
    } finally {
      await client.close();
    }
  }
  await rm(dir, { recursive: true, force: true });
}
