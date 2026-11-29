import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";

function testDatabase(t) {
  const testUri = process.env.MONGODB_TEST_URI;
  if (!testUri) return "";
  const database = "vyaparsathi_test_" + randomUUID().replaceAll("-", "");
  const uri = testUri.replace(
    /^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/[^?]*)?/,
    "$1/" + database,
  );
  if (uri === testUri) throw Error("Invalid MONGODB_TEST_URI");
  t.after(async () => {
    const client = new MongoClient(uri);
    try {
      await client.db(database).dropDatabase();
    } finally {
      await client.close();
    }
  });
  return uri;
}

test("private workspaces, retailer pairing, bid revision, optimistic locking and immutable order", async (t) => {
  const uri = testDatabase(t);
  const dir = await mkdtemp(path.join(tmpdir(), "vyapar-test-"));
  let proc, base;
  async function start() {
    proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        PORT: "0",
        DATA_DIR: dir,
        MONGODB_URI: uri,
        REQUIRE_MONGODB: "0",
        RESEND_API_KEY: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const [log] = await once(proc.stdout, "data");
    base =
      "http://127.0.0.1:" + log.toString().trim().split(" ").pop() + "/api/";
  }
  async function stop() {
    const done = once(proc, "exit");
    proc.kill();
    await done;
  }
  await start();
  t.after(async () => {
    await stop();
    await rm(dir, { recursive: true, force: true });
  });
  async function call(
    endpoint,
    data,
    token,
    role = "retailer",
    expected = 200,
  ) {
    const response = await fetch(base + endpoint, {
      method: data ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + (token || ""),
        "x-role": role,
        "Content-Type": "application/json",
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result;
  }
  const { token } = await call("demo", {}, undefined, "retailer", 201);
  const other = await call("demo", {}, undefined, "retailer", 201);
  let v = 0;
  async function action(type, data = {}, role = "retailer", expected = 200) {
    const result = await call(
      "action",
      { version: v, type, ...data },
      token,
      role,
      expected,
    );
    if (expected === 200) v = result.version;
    return result;
  }
  await action("setLine", { productId: "good-day", qty: 4 });
  await action("setLine", { productId: "good-day", qty: 3 });
  await action("remember", { productId: "good-day", nickname: "Laal packet" });
  const { invite } = await call("invite", {}, token, "retailer", 201);
  const paired = await call("join", { invite });
  assert.equal(paired.state.memory["laal packet"], "good-day");
  await call("join", { invite }, undefined, "retailer", 403);
  await call("state", null, paired.token, "supplier", 403);
  assert.deepEqual((await call("state", null, other.token)).draft, []);
  assert.deepEqual((await call("state", null, token, "supplier")).memory, {});
  await action("request", { deadline: "09:00" });
  assert.equal((await action("samples")).bids.length, 3);
  const body = {
    coverage: { "good-day": 3 },
    totalPaise: 485000,
    arrival: "08:50",
    validUntil: new Date(Date.now() + 3600000).toISOString(),
  };
  const supplier = await action("bid", body, "supplier");
  assert.equal(supplier.bids.length, 1);
  const b = supplier.bids[0];
  await action("bid", { ...body, arrival: "09:10" }, "supplier");
  await action("accept", { bidId: b.id, revision: 1 }, "retailer", 409);
  const input = {
    type: "accept",
    bidId: b.id,
    revision: 2,
    version: v,
    actionId: "first",
  };
  const order = (await call("action", input, token)).orders[0];
  assert.equal(order.lines[0].name, "Britannia Good Day");
  assert.equal(order.arrival, "09:10");
  assert.equal(order.totalPaise, 485000);
  const replay = await call("action", input, token);
  assert.deepEqual(replay.orders, [order]);
  await call(
    "action",
    { ...input, actionId: "second" },
    token,
    "retailer",
    409,
  );
  assert.deepEqual((await call("state", null, token, "supplier")).orders, [
    order,
  ]);
  await stop();
  await start();
  const restored = await call("state", null, paired.token);
  assert.deepEqual(restored.orders, [order]);
  assert.equal(restored.memory["laal packet"], "good-day");
});

test("account roles, service-zone matching, password login and private offers", async (t) => {
  const uri = testDatabase(t);
  const dir = await mkdtemp(path.join(tmpdir(), "vyapar-accounts-"));
  const proc = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: "0",
      DATA_DIR: dir,
      MONGODB_URI: uri,
      REQUIRE_MONGODB: "0",
      RESEND_API_KEY: "",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(async () => {
    const done = once(proc, "exit");
    proc.kill();
    await done;
    await rm(dir, { recursive: true, force: true });
  });
  const [log] = await once(proc.stdout, "data");
  const base =
    "http://127.0.0.1:" + log.toString().trim().split(" ").pop() + "/api/";
  async function call(endpoint, data, cookie = "", expected = 200, extra = {}) {
    const response = await fetch(base + endpoint, {
      method: data ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Cookie: cookie, ...extra },
      body: data ? JSON.stringify(data) : undefined,
    });
    const value = await response.json();
    assert.equal(response.status, expected, JSON.stringify(value));
    return {
      value,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      header: response.headers.get("set-cookie"),
    };
  }
  const register = async (email, name, role, zone = "Pune East") =>
    (
      await call("signup", {
        email,
        name,
        role,
        zone,
        password: "correct horse",
      })
    ).cookie;
  const buyer = await register("buyer@example.test", "ABC Stores", "retailer");
  const trader = await register("one@example.test", "Two Traders", "supplier");
  const rival = await register("two@example.test", "Two Traders", "supplier");
  const outside = await register(
    "outside@example.test",
    "Other Zone",
    "supplier",
    "Pune West",
  );
  const second = await call("login", {
    email: "buyer@example.test",
    password: "correct horse",
  });
  assert.match(second.header, /HttpOnly/);
  assert.match(second.header, /SameSite=Strict/);
  await call(
    "login",
    { email: "buyer@example.test", password: "incorrect" },
    "",
    401,
  );
  await call(
    "action",
    { type: "setLine", version: 0, productId: "good-day", qty: 3 },
    buyer,
  );
  await call(
    "action",
    {
      type: "remember",
      version: 1,
      productId: "good-day",
      nickname: "red pack",
    },
    buyer,
  );
  assert.equal(
    (await call("state", null, second.cookie)).value.memory["red pack"],
    "good-day",
  );
  const { value: s } = await call(
    "action",
    { type: "request", version: 2, deadline: "09:00" },
    buyer,
  );
  await call("state", null, buyer, 403, { "X-Role": "supplier" });
  await call("invite", {}, buyer, 403);
  await call("action", { type: "samples", version: 3 }, buyer, 403);
  const { value: market } = await call("state", null, trader);
  assert.equal(market.requests.length, 1);
  assert.deepEqual(market.memory, {});
  const id = s.request.id,
    quote = {
      type: "bid",
      requestId: id,
      version: 3,
      coverage: { "good-day": 3 },
      totalPaise: 50000,
      arrival: "08:00",
      validUntil: new Date(Date.now() + 3600000).toISOString(),
    };
  await call("action", quote, outside, 404);
  assert.equal((await call("state", null, outside)).value.requests.length, 0);
  const { value: first } = await call("action", quote, trader);
  assert.equal(first.bids.length, 1);
  assert.equal((await call("state", null, rival)).value.bids.length, 0);
  const { value: other } = await call(
    "action",
    { ...quote, version: 4 },
    rival,
  );
  assert.notEqual(other.bids[0].id, first.bids[0].id);
  const buyerState = (await call("state", null, buyer)).value;
  assert.equal(buyerState.bids.length, 2);
  const win = (
    await call(
      "action",
      { type: "accept", version: 5, bidId: first.bids[0].id, revision: 1 },
      buyer,
    )
  ).value.orders[0];
  assert.equal(win.demo, false);
  assert.deepEqual((await call("state", null, trader)).value.orders, [win]);
  assert.deepEqual((await call("state", null, rival)).value.orders, []);
  await call("logout", {}, buyer);
  await call("state", null, buyer, 401);
  assert.equal(
    (await call("state", null, second.cookie)).value.orders.length,
    1,
  );
});
