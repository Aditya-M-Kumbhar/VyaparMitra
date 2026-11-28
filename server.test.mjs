import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";

test("private workspaces, retailer pairing, bid revision, optimistic locking and immutable order", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "vyapar-test-"));
  let proc, base;
  async function start() {
    proc = spawn(process.execPath, ["server.mjs"], {
      env: { ...process.env, PORT: "0", DATA_DIR: dir },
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
